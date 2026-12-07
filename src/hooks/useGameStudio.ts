import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Share } from 'react-native';
import {
  CommunityErrorCode,
  CommunityLevel,
  CommunitySortMode,
  EditorTool,
  GameState,
  GridDirection,
  GridPos,
  LevelData,
  LevelDecodeErrorCode,
  PortalColor,
  RepeaterNode,
  SignalChannel,
  StoredLevel,
  StudioMode,
} from '../types/game';
import {
  CAMPAIGN_LEVELS,
  CampaignLevelEntry,
  LevelDecodeError,
  applyEditorEdgeToggle,
  applyEditorTileTapWithShift,
  canDropSpool,
  canPickUpSpool,
  cloneLevelData,
  countConnectedRepeaters,
  createGameStateFromLevel,
  createStarterLevel,
  decodeLevel,
  ensureEditorWorkspaceGrid,
  getActiveChannels,
  getValidPortalTargets,
  isHardcoreBudgetActive,
  movePlayer,
  placePortal,
  removeEntitiesAt,
  resizeLevelGrid,
  toggleSpool,
  undoGame,
  validateLevelForPlay,
} from '../core';
import {
  CampaignProgress,
  getNextCampaignStage,
  loadCampaignProgress,
  markCampaignStageCompleted,
  resolveTargetCampaignStage,
  saveCurrentCampaignLevel,
} from '../storage/campaignStorage';
import {
  AchievementStats,
  EMPTY_ACHIEVEMENT_STATS,
  detectStepEntityPortalTeleport,
  evaluateVictoryAchievements,
  loadAchievementStats,
  recordEntityPortalTeleport,
  recordVictoryAchievementStats,
} from '../storage/achievementsStorage';
import {
  createNewBlankStoredLevel,
  deleteLevel,
  duplicateLevel,
  getAllLevels,
  saveLevel,
} from '../storage/levelStorage';
import {
  CommunityServiceError,
  classifySupabaseError,
} from '../services/supabaseClient';
import {
  buildCommunityLevelDeepLink,
  computeCommunityScore,
  fetchCommunityLevelById,
  fetchCommunityLevels,
  getCommunityVoteState,
  likeCommunityLevel,
  markCommunityLevelCompleted,
  parseCommunityLevelDeepLink,
  publishCommunityLevel,
  reportCommunityLevelBroken,
  sortAndFilterCommunityLevels,
} from '../services/communityService';
import { LegalDocKind } from '../components/studio/LegalDocumentModal';
import { useAppPreferences } from '../i18n';

const COMMUNITY_SESSION_PREFIX = 'community:';
const CAMPAIGN_SESSION_PREFIX = 'campaign:';

export type ActiveAppScreen = 'START' | 'GAME';

export interface ActiveCommunityMeta {
  readonly id: string;
  readonly rpcId: string | number;
  readonly likesCount: number;
  readonly brokenReportsCount: number;
}

/**
 * Центральный хук состояния приложения Cablivery:
 * управляет навигацией со стартового экрана в Кампанию, Комьюнити и Редактор уровней,
 * прогрессом кампании, обработкой входящих ссылок `cablivery://community/<id>` через `Linking`,
 * автосохранением и игровым раундом `PLAY`.
 */
export function useGameStudio() {
  const { language, t } = useAppPreferences();
  const tRef = useRef(t);
  tRef.current = t;

  const initialStarter = useMemo(() => createStarterLevel(), []);

  const [activeScreen, setActiveScreen] = useState<ActiveAppScreen>('START');
  const [mode, setMode] = useState<StudioMode>('PLAY');
  const [levels, setLevels] = useState<StoredLevel[]>([]);
  const [currentLevelId, setCurrentLevelId] =
    useState<string>('starter-level-1');
  const [currentTitle, setCurrentTitle] = useState<string>('Cablivery #1');
  const [editorLevel, setEditorLevel] = useState<LevelData>(initialStarter);
  const [gameState, setGameState] = useState<GameState>(() =>
    createGameStateFromLevel(initialStarter),
  );

  // Источник активной сессии: локальная мастерская, комьюнити или сюжетная кампания
  const [levelSource, setLevelSource] = useState<
    'local' | 'community' | 'campaign'
  >('local');
  const [isCommunitySavedLocally, setIsCommunitySavedLocally] = useState(true);
  const [activeCommunityMeta, setActiveCommunityMeta] =
    useState<ActiveCommunityMeta | null>(null);

  // Прогресс сюжетной кампании
  const [campaignProgress, setCampaignProgress] = useState<CampaignProgress>({
    completedLevelIds: [],
    currentLevelId: CAMPAIGN_LEVELS[0]?.id ?? null,
  });
  const [activeCampaignStageId, setActiveCampaignStageId] = useState<
    string | null
  >(null);
  const [campaignReplayActive, setCampaignReplayActive] = useState(false);
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [achievementStats, setAchievementStats] = useState<AchievementStats>(
    EMPTY_ACHIEVEMENT_STATS,
  );

  const [activeEditorTool, setActiveEditorTool] = useState<EditorTool>('TILE');
  const [editOriginShift, setEditOriginShift] = useState<GridPos>({
    x: 0,
    y: 0,
  });
  const [manualResizeSeq, setManualResizeSeq] = useState<number>(0);
  const [selectedPortalColor, setSelectedPortalColor] =
    useState<PortalColor | null>(null);
  const [saveIndicator, setSaveIndicator] = useState<
    'IDLE' | 'SAVING' | 'SAVED'
  >('SAVED');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerDurationMs, setBannerDurationMs] = useState<number>(3200);

  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [appSettingsOpen, setAppSettingsOpen] = useState(false);
  const [settingsOpenedFromMenu, setSettingsOpenedFromMenu] = useState(false);
  const [achievementsModalOpen, setAchievementsModalOpen] = useState(false);
  const [legalDocKind, setLegalDocKind] = useState<LegalDocKind | null>(null);

  const [levelsModalOpen, setLevelsModalOpen] = useState(false);
  const [newGridSize, setNewGridSize] = useState<number>(6);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [maxCableDraft, setMaxCableDraft] = useState<string>('12');

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importCodeText, setImportCodeText] = useState('');
  const [importErrorCode, setImportErrorCode] = useState<
    LevelDecodeErrorCode | 'UNKNOWN' | null
  >(null);

  // Модалка шеринга и публикации
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareTargetLevel, setShareTargetLevel] =
    useState<LevelData>(initialStarter);
  const [shareTitleDraft, setShareTitleDraft] =
    useState<string>('Cablivery #1');
  const [isPublishingCommunity, setIsPublishingCommunity] = useState(false);
  const [publishErrorCode, setPublishErrorCode] =
    useState<CommunityErrorCode | null>(null);
  const [publishSuccess, setPublishSuccess] = useState(false);

  // Облачный каталог комьюнити и локальные голоса устройства
  const [communityModalOpen, setCommunityModalOpen] = useState(false);
  const [rawCommunityLevels, setRawCommunityLevels] = useState<
    CommunityLevel[]
  >([]);
  const [communitySortMode, setCommunitySortMode] =
    useState<CommunitySortMode>('NEW');
  const [hideProblematicLevels, setHideProblematicLevels] = useState(false);
  const [isCommunityLoading, setIsCommunityLoading] = useState(false);
  const [communityErrorCode, setCommunityErrorCode] =
    useState<CommunityErrorCode | null>(null);
  const [likedCommunityIds, setLikedCommunityIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [reportedBrokenCommunityIds, setReportedBrokenCommunityIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [completedCommunityIds, setCompletedCommunityIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [isVotingCommunity, setIsVotingCommunity] = useState(false);

  // Загрузка уровня комьюнити по входящему deep-link cablivery://community/<id>
  const [deepLinkTargetId, setDeepLinkTargetId] = useState<string | null>(null);
  const [isDeepLinkLoading, setIsDeepLinkLoading] = useState(false);
  const [deepLinkErrorCode, setDeepLinkErrorCode] =
    useState<CommunityErrorCode | null>(null);

  // Диалог подтверждения «Непроходимо» в игровой сессии
  const [confirmBrokenModalOpen, setConfirmBrokenModalOpen] = useState(false);
  const [confirmBrokenErrorCode, setConfirmBrokenErrorCode] =
    useState<CommunityErrorCode | null>(null);
  const [isReportingBroken, setIsReportingBroken] = useState(false);

  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const savingCopyRef = useRef(false);
  const communityFetchSeqRef = useRef(0);
  const deepLinkFetchSeqRef = useRef(0);
  const playRoundSeqRef = useRef(1);
  const roundVictoryRecordedRef = useRef(false);
  const recordedTeleportStepsRef = useRef<Set<string>>(new Set());
  const latestDraftRef = useRef<{
    id: string;
    title: string;
    data: LevelData;
  }>({
    id: 'starter-level-1',
    title: 'Cablivery #1',
    data: initialStarter,
  });

  const activeCampaignStage = useMemo(
    () =>
      levelSource === 'campaign' && activeCampaignStageId
        ? CAMPAIGN_LEVELS.find((item) => item.id === activeCampaignStageId) ??
          null
        : null,
    [levelSource, activeCampaignStageId],
  );

  const displayTitle = useMemo(() => {
    if (activeCampaignStage) {
      return language === 'ru'
        ? activeCampaignStage.titleRu
        : activeCampaignStage.titleEn;
    }
    return currentTitle;
  }, [activeCampaignStage, language, currentTitle]);

  latestDraftRef.current = {
    id: currentLevelId,
    title: displayTitle,
    data: editorLevel,
  };

  const startFreshPlayRound = useCallback((level: LevelData) => {
    playRoundSeqRef.current += 1;
    roundVictoryRecordedRef.current = false;
    recordedTeleportStepsRef.current.clear();
    setGameState(createGameStateFromLevel(level));
  }, []);

  const showTemporaryBanner = useCallback((msg: string, durationMs = 3200) => {
    setBannerDurationMs(durationMs);
    setBannerMessage(msg);
  }, []);

  useEffect(() => {
    if (!bannerMessage) return;
    const timer = setTimeout(() => {
      setBannerMessage(null);
    }, bannerDurationMs);
    return () => clearTimeout(timer);
  }, [bannerMessage, bannerDurationMs]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [stored, voteState, storedCampaign, storedAchievements] =
        await Promise.all([
          getAllLevels(),
          getCommunityVoteState(),
          loadCampaignProgress(),
          loadAchievementStats(),
        ]);
      if (!mounted) return;
      setLikedCommunityIds(voteState.likedLevelIds);
      setReportedBrokenCommunityIds(voteState.reportedBrokenLevelIds);
      setCompletedCommunityIds(voteState.completedLevelIds);
      setCampaignProgress(storedCampaign);
      setAchievementStats(storedAchievements);
      setLevels(stored);
      if (stored.length > 0) {
        const first = stored[0];
        setCurrentLevelId(first.id);
        setCurrentTitle(first.title);
        const cloned = cloneLevelData(first.data);
        setEditorLevel(cloned);
        const check = validateLevelForPlay(cloned);
        if (check.valid) {
          startFreshPlayRound(cloned);
          setMode('PLAY');
        } else {
          setMode('EDIT');
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [startFreshPlayRound]);

  // Автоматическая фиксация «Пройдено» для уровней комьюнити
  useEffect(() => {
    if (
      mode !== 'PLAY' ||
      gameState.status !== 'VICTORY' ||
      !activeCommunityMeta
    ) {
      return;
    }
    const completedId = activeCommunityMeta.id;
    if (completedCommunityIds.has(completedId)) {
      return;
    }
    setCompletedCommunityIds((prev) => {
      const next = new Set(prev);
      next.add(completedId);
      return next;
    });
    void markCommunityLevelCompleted(completedId);
  }, [mode, gameState.status, activeCommunityMeta, completedCommunityIds]);

  // Автоматическое сохранение прогресса кампании при победе на этапе
  const completedCampaignIds = useMemo(
    () => new Set(campaignProgress.completedLevelIds),
    [campaignProgress.completedLevelIds],
  );

  const nextCampaignStage = useMemo(
    () =>
      levelSource === 'campaign'
        ? getNextCampaignStage(CAMPAIGN_LEVELS, activeCampaignStageId)
        : null,
    [levelSource, activeCampaignStageId],
  );

  useEffect(() => {
    if (
      mode !== 'PLAY' ||
      gameState.status !== 'VICTORY' ||
      levelSource !== 'campaign' ||
      !activeCampaignStageId
    ) {
      return;
    }

    const stageId = activeCampaignStageId;
    const nextId =
      getNextCampaignStage(CAMPAIGN_LEVELS, stageId)?.id ?? null;

    if (nextId === null) {
      setCampaignReplayActive(false);
    }

    if (
      completedCampaignIds.has(stageId) &&
      campaignProgress.currentLevelId === (nextId ?? stageId)
    ) {
      return;
    }

    setCampaignProgress((prev) => {
      const merged = new Set(prev.completedLevelIds);
      merged.add(stageId);
      return {
        completedLevelIds: Array.from(merged),
        currentLevelId: nextId ?? stageId,
      };
    });
    void markCampaignStageCompleted(stageId, nextId);
  }, [
    mode,
    gameState.status,
    levelSource,
    activeCampaignStageId,
    completedCampaignIds,
    campaignProgress.currentLevelId,
  ]);

  // Фиксация локальных тактических счётчиков достижений (телепортации ящиков/багов и победные условия)
  useEffect(() => {
    if (mode !== 'PLAY') {
      return;
    }

    const roundId = playRoundSeqRef.current;
    for (let i = 0; i < gameState.history.length; i += 1) {
      const prevSnap = gameState.history[i];
      const nextSnap =
        i + 1 < gameState.history.length ? gameState.history[i + 1] : gameState;
      if (nextSnap.turnCount <= prevSnap.turnCount) {
        continue;
      }
      const stepKey = `${roundId}:${nextSnap.turnCount}`;
      if (recordedTeleportStepsRef.current.has(stepKey)) {
        continue;
      }
      const teleportedKind = detectStepEntityPortalTeleport(prevSnap, nextSnap);
      if (teleportedKind) {
        recordedTeleportStepsRef.current.add(stepKey);
        setAchievementStats((cur) => ({
          ...cur,
          portalCrateTeleports:
            cur.portalCrateTeleports + (teleportedKind === 'CRATE' ? 1 : 0),
          portalMonsterTeleports:
            cur.portalMonsterTeleports + (teleportedKind === 'MONSTER' ? 1 : 0),
          portalEntityTeleports: cur.portalEntityTeleports + 1,
        }));
        void recordEntityPortalTeleport(teleportedKind);
      }
    }

    if (gameState.status === 'VICTORY' && !roundVictoryRecordedRef.current) {
      roundVictoryRecordedRef.current = true;
      const evalResult = evaluateVictoryAchievements(gameState);
      if (evalResult.wonWithoutTunnelGun || evalResult.wonWithinCableLimit) {
        setAchievementStats((cur) => ({
          ...cur,
          noTunnelGunWins:
            cur.noTunnelGunWins + (evalResult.wonWithoutTunnelGun ? 1 : 0),
          withinCableLimitWins:
            cur.withinCableLimitWins + (evalResult.wonWithinCableLimit ? 1 : 0),
        }));
        void recordVictoryAchievementStats(evalResult);
      }
    }
  }, [mode, gameState]);

  /** Немедленно записывает отложенный черновик в `AsyncStorage` перед переходами и шарингом. */
  const flushPendingSave = useCallback(async () => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (!dirtyRef.current) {
      return;
    }
    dirtyRef.current = false;
    const snapshot = latestDraftRef.current;
    const isTransientSession =
      snapshot.id.startsWith(COMMUNITY_SESSION_PREFIX) ||
      snapshot.id.startsWith(CAMPAIGN_SESSION_PREFIX);
    const saved = await saveLevel({
      id: isTransientSession ? undefined : snapshot.id,
      title: snapshot.title,
      data: snapshot.data,
    });
    setCurrentLevelId(saved.id);
    const updatedList = await getAllLevels();
    setLevels(updatedList);
    setSaveIndicator('SAVED');
  }, []);

  /** Планирует дебаунс-сохранение через 500 мс после реального изменения уровня в редакторе `EDIT`. */
  const scheduleAutosave = useCallback(
    (nextData: LevelData, nextTitle?: string, targetId?: string) => {
      dirtyRef.current = true;
      setSaveIndicator('SAVING');

      const rawId = targetId ?? latestDraftRef.current.id;
      const isTransientSession =
        rawId.startsWith(COMMUNITY_SESSION_PREFIX) ||
        rawId.startsWith(CAMPAIGN_SESSION_PREFIX);
      const idToSave = isTransientSession ? undefined : rawId;
      const titleToSave = nextTitle ?? latestDraftRef.current.title;

      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }

      autosaveTimerRef.current = setTimeout(async () => {
        autosaveTimerRef.current = null;
        dirtyRef.current = false;
        const saved = await saveLevel({
          id: idToSave,
          title: titleToSave,
          data: nextData,
        });
        setCurrentLevelId(saved.id);
        const updatedList = await getAllLevels();
        setLevels(updatedList);
        setSaveIndicator('SAVED');
        showTemporaryBanner(tRef.current.messages.autosavedToLibrary, 1900);
      }, 500);
    },
    [showTemporaryBanner],
  );

  useEffect(
    () => () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    },
    [],
  );

  const isCommunityUnsaved =
    levelSource === 'community' && !isCommunitySavedLocally;
  const isCampaignLevel = levelSource === 'campaign';

  // ==========================================================================
  // Навигация со стартового экрана, Кампания и Редактор уровней
  // ==========================================================================

  const launchCampaignStage = useCallback(
    async (stage: CampaignLevelEntry) => {
      await flushPendingSave();
      const cloned = cloneLevelData(stage.data);
      const stageTitle = language === 'ru' ? stage.titleRu : stage.titleEn;

      setCurrentLevelId(`${CAMPAIGN_SESSION_PREFIX}${stage.id}`);
      setCurrentTitle(stageTitle);
      setLevelSource('campaign');
      setActiveCampaignStageId(stage.id);
      setIsCommunitySavedLocally(true);
      setActiveCommunityMeta(null);
      setEditorLevel(cloned);
      setEditOriginShift({ x: 0, y: 0 });
      setSelectedPortalColor(null);
      setSaveIndicator('SAVED');
      // startFreshPlayRound полностью сбрасывает ход, кабель, порталы, стек Undo и маркеры раунда
      startFreshPlayRound(cloned);
      setMode('PLAY');
      setCampaignModalOpen(false);
      setAppMenuOpen(false);
      setActiveScreen('GAME');

      setCampaignProgress((prev) => ({
        ...prev,
        currentLevelId: stage.id,
      }));
      void saveCurrentCampaignLevel(stage.id);
    },
    [flushPendingSave, language, startFreshPlayRound],
  );

  const handleContinueCampaign = useCallback(() => {
    const target = resolveTargetCampaignStage(
      CAMPAIGN_LEVELS,
      campaignProgress,
    );
    if (!target) {
      setCampaignModalOpen(true);
      return;
    }
    void launchCampaignStage(target);
  }, [campaignProgress, launchCampaignStage]);

  /**
   * Запускает первый этап кампании с чистого листа («Пройти сначала»),
   * сохраняя в `completedLevelIds` факт полного прохождения кампании и цепочку переходов `Next Level`.
   */
  const handleReplayCampaignFromStart = useCallback(() => {
    const firstStage = CAMPAIGN_LEVELS[0] ?? null;
    if (!firstStage) {
      setCampaignModalOpen(true);
      return;
    }
    setCampaignReplayActive(true);
    void launchCampaignStage(firstStage);
  }, [launchCampaignStage]);

  const handleOpenCampaignModal = useCallback(() => {
    setAppMenuOpen(false);
    setCampaignModalOpen(true);
  }, []);

  const handleNextCampaignStage = useCallback(() => {
    if (!nextCampaignStage) return;
    void launchCampaignStage(nextCampaignStage);
  }, [nextCampaignStage, launchCampaignStage]);

  const handleOpenWorkshop = useCallback(async () => {
    await flushPendingSave();
    const fresh = await getAllLevels();
    setLevels(fresh);

    if (levelSource !== 'local' && fresh.length > 0) {
      const target = fresh[0];
      const cloned = cloneLevelData(target.data);
      setCurrentLevelId(target.id);
      setCurrentTitle(target.title);
      setLevelSource('local');
      setActiveCampaignStageId(null);
      setIsCommunitySavedLocally(true);
      setActiveCommunityMeta(null);
      setEditorLevel(cloned);
      setEditOriginShift({ x: 0, y: 0 });
      setSelectedPortalColor(null);
      setSaveIndicator('SAVED');
      const check = validateLevelForPlay(cloned);
      if (check.valid) {
        startFreshPlayRound(cloned);
        setMode('PLAY');
      } else {
        setMode('EDIT');
      }
    }

    setActiveScreen('GAME');
  }, [flushPendingSave, levelSource, startFreshPlayRound]);

  const handleReturnToStartScreen = useCallback(async () => {
    await flushPendingSave();
    setAppMenuOpen(false);
    setActiveScreen('START');
  }, [flushPendingSave]);

  const handleOpenAppMenu = useCallback(() => {
    setAppMenuOpen(true);
  }, []);

  const handleOpenAppSettingsFromMenu = useCallback(() => {
    setAppMenuOpen(false);
    setSettingsOpenedFromMenu(true);
    setAppSettingsOpen(true);
  }, []);

  const handleOpenAppSettingsFromStart = useCallback(() => {
    setSettingsOpenedFromMenu(false);
    setAppSettingsOpen(true);
  }, []);

  const handleBackFromAppSettingsToMenu = useCallback(() => {
    setAppSettingsOpen(false);
    if (settingsOpenedFromMenu) {
      setAppMenuOpen(true);
    }
  }, [settingsOpenedFromMenu]);

  // ==========================================================================
  // Игровые действия и редактор
  // ==========================================================================

  const handleSaveCommunityCopy = useCallback(async () => {
    if (!isCommunityUnsaved || savingCopyRef.current) {
      return;
    }
    savingCopyRef.current = true;
    try {
      const workspaceData = ensureEditorWorkspaceGrid(
        cloneLevelData(latestDraftRef.current.data),
      );
      const saved = await saveLevel({
        title: latestDraftRef.current.title,
        data: workspaceData,
      });
      const updatedList = await getAllLevels();
      setLevels(updatedList);
      setCurrentLevelId(saved.id);
      setEditorLevel(workspaceData);
      setIsCommunitySavedLocally(true);
      setSaveIndicator('SAVED');
      showTemporaryBanner(t.messages.communityCopySaved(saved.title));
    } finally {
      savingCopyRef.current = false;
    }
  }, [isCommunityUnsaved, showTemporaryBanner, t]);

  const handleSwitchMode = useCallback(
    async (targetMode: StudioMode) => {
      if (targetMode === mode) return;

      if (targetMode === 'PLAY') {
        const validation = validateLevelForPlay(editorLevel);
        if (!validation.valid) {
          const localizedReason = validation.reasonCode
            ? t.messages.validation[validation.reasonCode]
            : t.messages.levelNotReadyFallback;
          showTemporaryBanner(localizedReason);
          return;
        }
        await flushPendingSave();
        setSelectedPortalColor(null);
        startFreshPlayRound(editorLevel);
        setMode('PLAY');
      } else {
        if (isCommunityUnsaved || isCampaignLevel) {
          return;
        }
        setSelectedPortalColor(null);
        setMode('EDIT');
      }
    },
    [
      mode,
      editorLevel,
      isCommunityUnsaved,
      isCampaignLevel,
      flushPendingSave,
      showTemporaryBanner,
      startFreshPlayRound,
      t,
    ],
  );

  const validPortalTargets = useMemo<GridPos[]>(() => {
    if (mode !== 'PLAY' || !selectedPortalColor) {
      return [];
    }
    return getValidPortalTargets(gameState, selectedPortalColor);
  }, [mode, selectedPortalColor, gameState]);

  const handleSwipeDirection = useCallback((direction: GridDirection) => {
    setSelectedPortalColor(null);
    setGameState((prev) => movePlayer(prev, direction));
  }, []);

  const handleTapCell = useCallback(
    (pos: GridPos) => {
      if (mode === 'PLAY') {
        if (!selectedPortalColor) return;
        setGameState((prev) => {
          const next = placePortal(prev, selectedPortalColor, pos);
          if (next !== prev) {
            setSelectedPortalColor(null);
          }
          return next;
        });
        return;
      }

      const prev = latestDraftRef.current.data;
      const result = applyEditorTileTapWithShift(prev, activeEditorTool, pos);
      if (result.level !== prev) {
        setEditorLevel(result.level);
        if (result.shiftX !== 0 || result.shiftY !== 0) {
          setEditOriginShift((cur) => ({
            x: cur.x + result.shiftX,
            y: cur.y + result.shiftY,
          }));
        }
        scheduleAutosave(result.level);
      } else if (activeEditorTool === 'PORTAL_GUN') {
        showTemporaryBanner(t.messages.portalGunNeedsFreeTile);
      }
    },
    [
      mode,
      selectedPortalColor,
      activeEditorTool,
      scheduleAutosave,
      showTemporaryBanner,
      t,
    ],
  );

  const handleLongPressCell = useCallback(
    (pos: GridPos) => {
      if (mode !== 'EDIT') return;
      const prev = latestDraftRef.current.data;
      const updated = removeEntitiesAt(prev, pos);
      if (updated === prev) {
        return;
      }
      setEditorLevel(updated);
      scheduleAutosave(updated);
      showTemporaryBanner(t.messages.entityClearedAt(pos.x, pos.y), 2000);
    },
    [mode, scheduleAutosave, showTemporaryBanner, t],
  );

  const handleToggleEdge = useCallback(
    (a: GridPos, b: GridPos) => {
      if (mode !== 'EDIT') return;
      const prev = latestDraftRef.current.data;
      const updated = applyEditorEdgeToggle(prev, a, b);
      if (updated === prev) {
        return;
      }
      setEditorLevel(updated);
      scheduleAutosave(updated);
    },
    [mode, scheduleAutosave],
  );

  const handleUndo = useCallback(() => {
    setSelectedPortalColor(null);
    setGameState((prev) => undoGame(prev));
  }, []);

  const handleRestart = useCallback(() => {
    setSelectedPortalColor(null);
    startFreshPlayRound(editorLevel);
  }, [editorLevel, startFreshPlayRound]);

  const handleTogglePortalButton = useCallback(
    (color: PortalColor) => {
      if (gameState.status !== 'PLAYING' || !gameState.hasPortalGun) return;
      setSelectedPortalColor((prev) => (prev === color ? null : color));
    },
    [gameState.status, gameState.hasPortalGun],
  );

  const handleToggleSpool = useCallback(() => {
    if (gameState.status !== 'PLAYING') return;
    setSelectedPortalColor(null);
    setGameState((prev) => toggleSpool(prev));
  }, [gameState.status]);

  const handleOpenSettingsModal = useCallback(() => {
    setAppMenuOpen(false);
    setMaxCableDraft(
      editorLevel.maxCableLength && editorLevel.maxCableLength > 0
        ? String(editorLevel.maxCableLength)
        : '',
    );
    setSettingsModalOpen(true);
  }, [editorLevel.maxCableLength]);

  const handleChangeGridDimension = useCallback(
    (nextCols: number, nextRows: number) => {
      const prev = latestDraftRef.current.data;
      const updated = resizeLevelGrid(prev, nextCols, nextRows);
      if (updated.width === prev.width && updated.height === prev.height) {
        return;
      }
      setManualResizeSeq((n) => n + 1);
      setEditorLevel(updated);
      scheduleAutosave(updated);
    },
    [scheduleAutosave],
  );

  const handleChangeExitChannel = useCallback(
    (nextChannel: SignalChannel | null) => {
      const prev = latestDraftRef.current.data;
      if (prev.exitChannel === nextChannel) return;
      const updated: LevelData = { ...prev, exitChannel: nextChannel };
      setEditorLevel(updated);
      scheduleAutosave(updated);
    },
    [scheduleAutosave],
  );

  const handleToggleHardcoreMode = useCallback(
    (enabled: boolean) => {
      const prev = latestDraftRef.current.data;
      if (prev.hardcoreMode === enabled) return;
      const fallbackMax =
        prev.maxCableLength && prev.maxCableLength > 0
          ? prev.maxCableLength
          : 12;
      if (enabled && (!prev.maxCableLength || prev.maxCableLength <= 0)) {
        setMaxCableDraft(String(fallbackMax));
      }
      const updated: LevelData = {
        ...prev,
        hardcoreMode: enabled,
        maxCableLength: enabled ? fallbackMax : prev.maxCableLength,
      };
      setEditorLevel(updated);
      scheduleAutosave(updated);
    },
    [scheduleAutosave],
  );

  const handleUpdateMaxCableDraft = useCallback(
    (rawText: string) => {
      const digits = rawText.replace(/[^0-9]/g, '');
      setMaxCableDraft(digits);
      const parsed = Number(digits);
      const nextMax =
        digits.length > 0 && Number.isFinite(parsed) && parsed > 0
          ? Math.min(999, parsed)
          : null;
      const prev = latestDraftRef.current.data;
      if (prev.maxCableLength === nextMax) return;
      const updated: LevelData = {
        ...prev,
        maxCableLength: nextMax,
      };
      setEditorLevel(updated);
      scheduleAutosave(updated);
    },
    [scheduleAutosave],
  );

  const handleStepMaxCable = useCallback(
    (delta: number) => {
      const prev = latestDraftRef.current.data;
      const currentVal =
        prev.maxCableLength && prev.maxCableLength > 0
          ? prev.maxCableLength
          : 10;
      const nextVal = Math.max(1, Math.min(999, currentVal + delta));
      setMaxCableDraft(String(nextVal));
      if (prev.maxCableLength === nextVal) return;
      const updated: LevelData = { ...prev, maxCableLength: nextVal };
      setEditorLevel(updated);
      scheduleAutosave(updated);
    },
    [scheduleAutosave],
  );

  // ==========================================================================
  // Локальный шеринг CABLIVERY:..., публикация и deep-link ссылки комьюнити
  // ==========================================================================

  const handleShareLevel = useCallback(async () => {
    setAppMenuOpen(false);
    setCommunityModalOpen(false);
    setLevelsModalOpen(false);
    await flushPendingSave();

    const snapshot = latestDraftRef.current;
    setShareTargetLevel(cloneLevelData(snapshot.data));
    setShareTitleDraft(snapshot.title);
    setPublishErrorCode(null);
    setPublishSuccess(false);
    setShareModalOpen(true);
  }, [flushPendingSave]);

  const handlePublishStoredLevel = useCallback(
    async (item: StoredLevel) => {
      await flushPendingSave();
      setLevelsModalOpen(false);
      const sourceData =
        item.id === latestDraftRef.current.id
          ? latestDraftRef.current.data
          : item.data;
      const sourceTitle =
        item.id === latestDraftRef.current.id
          ? latestDraftRef.current.title
          : item.title;

      setShareTargetLevel(cloneLevelData(sourceData));
      setShareTitleDraft(sourceTitle);
      setPublishErrorCode(null);
      setPublishSuccess(false);
      setShareModalOpen(true);
    },
    [flushPendingSave],
  );

  const handleChangeShareTitleDraft = useCallback(
    (nextText: string) => {
      setShareTitleDraft(nextText);
      if (publishErrorCode) setPublishErrorCode(null);
      if (publishSuccess) setPublishSuccess(false);
    },
    [publishErrorCode, publishSuccess],
  );

  const handleSystemShareCode = useCallback(
    async (code: string, cleanTitle: string) => {
      try {
        await Share.share({
          title: `Cablivery — ${cleanTitle}`,
          message: code,
        });
      } catch {
        showTemporaryBanner(t.messages.shareOpenFailed);
      }
    },
    [showTemporaryBanner, t],
  );

  const handleShareCommunityLevelLink = useCallback(
    async (item: CommunityLevel) => {
      const deepLink = buildCommunityLevelDeepLink(item.id);
      try {
        await Share.share({
          title: `Cablivery — ${item.title}`,
          message: deepLink,
        });
      } catch {
        showTemporaryBanner(t.messages.shareOpenFailed);
      }
    },
    [showTemporaryBanner, t],
  );

  const handlePublishToCommunity = useCallback(async () => {
    setIsPublishingCommunity(true);
    setPublishErrorCode(null);
    try {
      const published = await publishCommunityLevel({
        title: shareTitleDraft,
        level: shareTargetLevel,
      });
      setRawCommunityLevels((prev) => [
        published,
        ...prev.filter((item) => item.id !== published.id),
      ]);
      setPublishSuccess(true);
    } catch (err) {
      const classified =
        err instanceof CommunityServiceError
          ? err
          : classifySupabaseError(err);
      setPublishErrorCode(classified.code);
    } finally {
      setIsPublishingCommunity(false);
    }
  }, [shareTitleDraft, shareTargetLevel]);

  // ==========================================================================
  // Каталог комьюнити, запуск карт, обработка входящих ссылок Linking и голосование
  // ==========================================================================

  const loadCommunityCatalog = useCallback(
    async (sortOverride?: CommunitySortMode) => {
      const activeSort = sortOverride ?? communitySortMode;
      const reqSeq = communityFetchSeqRef.current + 1;
      communityFetchSeqRef.current = reqSeq;

      setIsCommunityLoading(true);
      setCommunityErrorCode(null);

      try {
        const [items, voteState] = await Promise.all([
          fetchCommunityLevels({
            sortMode: activeSort,
            hideProblematic: false,
            limit: 200,
          }),
          getCommunityVoteState(),
        ]);

        if (communityFetchSeqRef.current !== reqSeq) return;
        setRawCommunityLevels(items);
        setLikedCommunityIds(voteState.likedLevelIds);
        setReportedBrokenCommunityIds(voteState.reportedBrokenLevelIds);
        setCompletedCommunityIds(voteState.completedLevelIds);
      } catch (err) {
        if (communityFetchSeqRef.current !== reqSeq) return;
        const classified =
          err instanceof CommunityServiceError
            ? err
            : classifySupabaseError(err);
        setCommunityErrorCode(classified.code);
      } finally {
        if (communityFetchSeqRef.current === reqSeq) {
          setIsCommunityLoading(false);
        }
      }
    },
    [communitySortMode],
  );

  const handleOpenCommunityModal = useCallback(() => {
    setAppMenuOpen(false);
    setLevelsModalOpen(false);
    setShareModalOpen(false);
    setCommunityModalOpen(true);
    void loadCommunityCatalog();
  }, [loadCommunityCatalog]);

  const handleChangeCommunitySortMode = useCallback(
    (nextMode: CommunitySortMode) => {
      if (nextMode === communitySortMode) return;
      setCommunitySortMode(nextMode);
      void loadCommunityCatalog(nextMode);
    },
    [communitySortMode, loadCommunityCatalog],
  );

  const handleToggleHideProblematic = useCallback(() => {
    setHideProblematicLevels((prev) => !prev);
  }, []);

  const displayedCommunityLevels = useMemo(
    () =>
      sortAndFilterCommunityLevels(
        rawCommunityLevels,
        communitySortMode,
        hideProblematicLevels,
      ),
    [rawCommunityLevels, communitySortMode, hideProblematicLevels],
  );

  const handlePlayCommunityLevel = useCallback(
    async (item: CommunityLevel) => {
      await flushPendingSave();
      const cloned = cloneLevelData(item.levelData);
      setCurrentLevelId(`${COMMUNITY_SESSION_PREFIX}${item.id}`);
      setCurrentTitle(item.title);
      setLevelSource('community');
      setActiveCampaignStageId(null);
      setIsCommunitySavedLocally(false);
      setActiveCommunityMeta({
        id: item.id,
        rpcId: item.rpcId,
        likesCount: item.likesCount,
        brokenReportsCount: item.brokenReportsCount,
      });
      setEditorLevel(cloned);
      setEditOriginShift({ x: 0, y: 0 });
      setSelectedPortalColor(null);
      setSaveIndicator('SAVED');
      startFreshPlayRound(cloned);
      setMode('PLAY');
      setCommunityModalOpen(false);
      setAppMenuOpen(false);
      setActiveScreen('GAME');
      showTemporaryBanner(
        tRef.current.messages.communityLevelLoaded(item.title),
      );
    },
    [flushPendingSave, showTemporaryBanner, startFreshPlayRound],
  );

  const loadAndOpenDeepLinkedCommunityLevel = useCallback(
    async (targetId: string) => {
      const reqSeq = deepLinkFetchSeqRef.current + 1;
      deepLinkFetchSeqRef.current = reqSeq;

      setDeepLinkTargetId(targetId);
      setIsDeepLinkLoading(true);
      setDeepLinkErrorCode(null);

      try {
        const [fetchedLevel, voteState] = await Promise.all([
          fetchCommunityLevelById(targetId),
          getCommunityVoteState(),
        ]);

        if (deepLinkFetchSeqRef.current !== reqSeq) return;
        setLikedCommunityIds(voteState.likedLevelIds);
        setReportedBrokenCommunityIds(voteState.reportedBrokenLevelIds);
        setCompletedCommunityIds(voteState.completedLevelIds);
        setDeepLinkTargetId(null);
        setIsDeepLinkLoading(false);
        await handlePlayCommunityLevel(fetchedLevel);
      } catch (err) {
        if (deepLinkFetchSeqRef.current !== reqSeq) return;
        const classified =
          err instanceof CommunityServiceError
            ? err
            : classifySupabaseError(err);
        setDeepLinkErrorCode(classified.code);
        setIsDeepLinkLoading(false);
      }
    },
    [handlePlayCommunityLevel],
  );

  const handleRetryDeepLink = useCallback(() => {
    if (!deepLinkTargetId) return;
    void loadAndOpenDeepLinkedCommunityLevel(deepLinkTargetId);
  }, [deepLinkTargetId, loadAndOpenDeepLinkedCommunityLevel]);

  const handleCloseDeepLinkModal = useCallback(() => {
    deepLinkFetchSeqRef.current += 1;
    setDeepLinkTargetId(null);
    setIsDeepLinkLoading(false);
    setDeepLinkErrorCode(null);
  }, []);

  // Подписка на холодный старт и фоновые переходы по cablivery://community/<id>
  useEffect(() => {
    let active = true;

    Linking.getInitialURL()
      .then((initialUrl) => {
        if (!active || !initialUrl) return;
        const parsedId = parseCommunityLevelDeepLink(initialUrl);
        if (parsedId) {
          void loadAndOpenDeepLinkedCommunityLevel(parsedId);
        }
      })
      .catch(() => undefined);

    const subscription = Linking.addEventListener('url', ({ url }) => {
      const parsedId = parseCommunityLevelDeepLink(url);
      if (parsedId) {
        void loadAndOpenDeepLinkedCommunityLevel(parsedId);
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [loadAndOpenDeepLinkedCommunityLevel]);

  const handleLikeActiveCommunityLevel = useCallback(async () => {
    if (
      !activeCommunityMeta ||
      likedCommunityIds.has(activeCommunityMeta.id) ||
      isVotingCommunity
    ) {
      return;
    }

    const target = activeCommunityMeta;
    setIsVotingCommunity(true);
    try {
      const result = await likeCommunityLevel({
        id: target.id,
        rpcId: target.rpcId,
      });
      setLikedCommunityIds((prev) => {
        const next = new Set(prev);
        next.add(target.id);
        return next;
      });

      if (!result.alreadyLiked) {
        setActiveCommunityMeta((prev) =>
          prev && prev.id === target.id
            ? { ...prev, likesCount: prev.likesCount + 1 }
            : prev,
        );
        setRawCommunityLevels((prev) =>
          prev.map((lvl) => {
            if (lvl.id !== target.id) return lvl;
            const nextLikes = lvl.likesCount + 1;
            return {
              ...lvl,
              likesCount: nextLikes,
              score: computeCommunityScore(nextLikes, lvl.brokenReportsCount),
            };
          }),
        );
      }
    } catch (err) {
      const classified =
        err instanceof CommunityServiceError
          ? err
          : classifySupabaseError(err);
      showTemporaryBanner(t.messages.communityErrors[classified.code]);
    } finally {
      setIsVotingCommunity(false);
    }
  }, [
    activeCommunityMeta,
    likedCommunityIds,
    isVotingCommunity,
    showTemporaryBanner,
    t,
  ]);

  const handleRequestReportBroken = useCallback(() => {
    if (
      !activeCommunityMeta ||
      reportedBrokenCommunityIds.has(activeCommunityMeta.id)
    ) {
      return;
    }
    setConfirmBrokenErrorCode(null);
    setConfirmBrokenModalOpen(true);
  }, [activeCommunityMeta, reportedBrokenCommunityIds]);

  const handleConfirmReportBroken = useCallback(async () => {
    if (!activeCommunityMeta || isReportingBroken) {
      return;
    }
    if (reportedBrokenCommunityIds.has(activeCommunityMeta.id)) {
      setConfirmBrokenModalOpen(false);
      return;
    }

    const target = activeCommunityMeta;
    setIsReportingBroken(true);
    setConfirmBrokenErrorCode(null);

    try {
      const result = await reportCommunityLevelBroken({
        id: target.id,
        rpcId: target.rpcId,
      });
      setReportedBrokenCommunityIds((prev) => {
        const next = new Set(prev);
        next.add(target.id);
        return next;
      });

      if (!result.alreadyReported) {
        setActiveCommunityMeta((prev) =>
          prev && prev.id === target.id
            ? { ...prev, brokenReportsCount: prev.brokenReportsCount + 1 }
            : prev,
        );
        setRawCommunityLevels((prev) =>
          prev.map((lvl) => {
            if (lvl.id !== target.id) return lvl;
            const nextBroken = lvl.brokenReportsCount + 1;
            return {
              ...lvl,
              brokenReportsCount: nextBroken,
              score: computeCommunityScore(lvl.likesCount, nextBroken),
            };
          }),
        );
      }
      setConfirmBrokenModalOpen(false);
      showTemporaryBanner(t.messages.thankYouForReport);
    } catch (err) {
      const classified =
        err instanceof CommunityServiceError
          ? err
          : classifySupabaseError(err);
      setConfirmBrokenErrorCode(classified.code);
    } finally {
      setIsReportingBroken(false);
    }
  }, [
    activeCommunityMeta,
    isReportingBroken,
    reportedBrokenCommunityIds,
    showTemporaryBanner,
    t,
  ]);

  // ==========================================================================
  // Локальный импорт и коллекция «Мои уровни»
  // ==========================================================================

  const handleOpenImportModal = useCallback(() => {
    setAppMenuOpen(false);
    setImportErrorCode(null);
    setImportModalOpen(true);
  }, []);

  const handleChangeImportCodeText = useCallback(
    (txt: string) => {
      setImportCodeText(txt);
      if (importErrorCode) setImportErrorCode(null);
    },
    [importErrorCode],
  );

  const importError = useMemo<string | null>(() => {
    if (!importErrorCode) return null;
    if (importErrorCode === 'UNKNOWN') {
      return t.messages.decodeErrorFallback;
    }
    return t.messages.decodeErrors[importErrorCode];
  }, [importErrorCode, t]);

  const activateLoadedLevel = useCallback(
    (item: StoredLevel, preferredMode: StudioMode, fallbackBanner?: string) => {
      const cloned = cloneLevelData(item.data);
      setCurrentLevelId(item.id);
      setCurrentTitle(item.title);
      setLevelSource('local');
      setActiveCampaignStageId(null);
      setIsCommunitySavedLocally(true);
      setActiveCommunityMeta(null);
      setEditorLevel(cloned);
      setEditOriginShift({ x: 0, y: 0 });
      setSelectedPortalColor(null);
      setSaveIndicator('SAVED');
      setActiveScreen('GAME');

      if (preferredMode === 'PLAY') {
        const check = validateLevelForPlay(cloned);
        if (check.valid) {
          startFreshPlayRound(cloned);
          setMode('PLAY');
        } else {
          setMode('EDIT');
          if (fallbackBanner) {
            const localizedReason = check.reasonCode
              ? t.messages.validation[check.reasonCode]
              : fallbackBanner;
            showTemporaryBanner(localizedReason);
          }
        }
      } else {
        setMode('EDIT');
      }
    },
    [showTemporaryBanner, startFreshPlayRound, t],
  );

  const handleConfirmImport = useCallback(async () => {
    setImportErrorCode(null);
    try {
      await flushPendingSave();
      const decoded = decodeLevel(importCodeText);
      const workspaceData = ensureEditorWorkspaceGrid(decoded.data);
      const saved = await saveLevel({
        title: decoded.title,
        defaultTitleBuilder: t.levelsModal.defaultLevelTitle,
        data: workspaceData,
      });
      const updatedList = await getAllLevels();
      setLevels(updatedList);

      activateLoadedLevel(saved, 'PLAY');
      setImportCodeText('');
      setImportModalOpen(false);
      showTemporaryBanner(t.messages.importedAndSaved(saved.title));
    } catch (err) {
      if (err instanceof LevelDecodeError) {
        setImportErrorCode(err.code);
      } else {
        setImportErrorCode('UNKNOWN');
      }
    }
  }, [
    importCodeText,
    flushPendingSave,
    activateLoadedLevel,
    showTemporaryBanner,
    t,
  ]);

  const handleOpenLevelsModal = useCallback(async () => {
    setAppMenuOpen(false);
    await flushPendingSave();
    const fresh = await getAllLevels();
    setLevels(fresh);
    setLevelsModalOpen(true);
  }, [flushPendingSave]);

  const handleSelectStoredLevel = useCallback(
    async (item: StoredLevel, targetMode: StudioMode) => {
      await flushPendingSave();
      activateLoadedLevel(
        item,
        targetMode,
        t.messages.openedInEditorForSetup,
      );
      setLevelsModalOpen(false);
    },
    [flushPendingSave, activateLoadedLevel, t],
  );

  const handleCreateNewLevel = useCallback(async () => {
    await flushPendingSave();
    const created = await createNewBlankStoredLevel(
      newGridSize,
      newGridSize,
      t.levelsModal.defaultLevelTitle,
    );
    const updatedList = await getAllLevels();
    setLevels(updatedList);

    activateLoadedLevel(created, 'EDIT');
    setActiveEditorTool('TILE');
    setLevelsModalOpen(false);
    showTemporaryBanner(
      t.messages.createdNewLevel(created.title, newGridSize),
    );
  }, [
    flushPendingSave,
    newGridSize,
    activateLoadedLevel,
    showTemporaryBanner,
    t,
  ]);

  const handleCreateStarterDemo = useCallback(async () => {
    await flushPendingSave();
    const saved = await saveLevel({
      title: 'Cablivery #1',
      data: createStarterLevel(),
    });
    const updatedList = await getAllLevels();
    setLevels(updatedList);

    activateLoadedLevel(saved, 'PLAY');
    setLevelsModalOpen(false);
  }, [flushPendingSave, activateLoadedLevel]);

  const handleDuplicateStoredLevel = useCallback(
    async (id: string) => {
      const copy = await duplicateLevel(id, t.levelsModal.copyTitle);
      if (!copy) return;
      const updatedList = await getAllLevels();
      setLevels(updatedList);
    },
    [t],
  );

  const handleDeleteStoredLevel = useCallback(
    async (id: string) => {
      const remaining = await deleteLevel(id);
      if (remaining.length === 0) {
        const fresh = await createNewBlankStoredLevel(
          6,
          6,
          t.levelsModal.defaultLevelTitle,
        );
        const nextList = await getAllLevels();
        setLevels(nextList);
        activateLoadedLevel(fresh, 'EDIT');
        return;
      }

      setLevels(remaining);
      if (id === currentLevelId) {
        activateLoadedLevel(remaining[0], 'PLAY');
      }
    },
    [currentLevelId, activateLoadedLevel, t],
  );

  const handleRenameStoredLevel = useCallback(
    async (item: StoredLevel, newTitle: string) => {
      const updated = await saveLevel({
        id: item.id,
        title: newTitle,
        data: item.id === currentLevelId ? editorLevel : item.data,
      });
      if (item.id === currentLevelId) {
        setCurrentTitle(updated.title);
      }
      const updatedList = await getAllLevels();
      setLevels(updatedList);
    },
    [currentLevelId, editorLevel],
  );

  const editorRepeaterNodes = useMemo<RepeaterNode[]>(
    () =>
      editorLevel.repeaters.map((pos, idx) => ({
        id: `edit-rep-${idx}-${pos.x}-${pos.y}`,
        pos,
        isConnected: false,
      })),
    [editorLevel.repeaters],
  );

  const totalRepeaters = gameState.repeaters.length;
  const connectedRepeaters = useMemo(
    () => countConnectedRepeaters(gameState.repeaters),
    [gameState.repeaters],
  );

  const hardcoreLimitActive = isHardcoreBudgetActive(gameState);
  const isAtCableLimit =
    hardcoreLimitActive &&
    gameState.cableLength >= (gameState.maxCableLength ?? Infinity);

  const dropSpoolReady = canDropSpool(gameState);
  const pickupSpoolReady = canPickUpSpool(gameState);

  const activePlayChannels = useMemo(
    () =>
      getActiveChannels(
        gameState.pressurePlates,
        gameState.playerPos,
        gameState.crates,
        gameState.monsters,
      ),
    [
      gameState.pressurePlates,
      gameState.playerPos,
      gameState.crates,
      gameState.monsters,
    ],
  );

  const playHintText = useMemo(() => {
    if (selectedPortalColor && gameState.hasPortalGun) {
      return validPortalTargets.length > 0
        ? t.playHints.aimWithTargets(
            selectedPortalColor,
            validPortalTargets.length,
          )
        : t.playHints.aimNoTargets;
    }
    if (gameState.lastEvent === 'PORTAL_GUN_PICKED') {
      return t.playHints.portalGunPicked;
    }
    if (gameState.lastEvent === 'EXIT_LOCKED_REPEATERS') {
      return t.playHints.exitLockedRepeaters(
        connectedRepeaters,
        totalRepeaters,
      );
    }
    if (gameState.lastEvent === 'EXIT_LOCKED_CHANNEL' && gameState.exitChannel) {
      return t.playHints.exitLockedChannel(gameState.exitChannel);
    }
    if (gameState.lastEvent === 'EXIT_WITHOUT_SPOOL') {
      return t.playHints.exitWithoutSpool;
    }
    if (isAtCableLimit && gameState.hasSpool) {
      return t.playHints.cableLimitReached;
    }
    return t.playHints.defaultControls;
  }, [
    selectedPortalColor,
    gameState.hasPortalGun,
    validPortalTargets.length,
    gameState.lastEvent,
    gameState.exitChannel,
    connectedRepeaters,
    totalRepeaters,
    isAtCableLimit,
    gameState.hasSpool,
    t,
  ]);

  const isActiveCommunityLevel = activeCommunityMeta !== null;
  const activeCommunityLikesCount = activeCommunityMeta?.likesCount ?? 0;
  const isActiveCommunityLiked = activeCommunityMeta
    ? likedCommunityIds.has(activeCommunityMeta.id)
    : false;
  const isActiveCommunityBrokenReported = activeCommunityMeta
    ? reportedBrokenCommunityIds.has(activeCommunityMeta.id)
    : false;

  const campaignStagesCount = CAMPAIGN_LEVELS.length;
  const campaignCompletedCount = useMemo(
    () =>
      CAMPAIGN_LEVELS.filter((stage) => completedCampaignIds.has(stage.id))
        .length,
    [completedCampaignIds],
  );
  const isCampaignAllCompleted =
    campaignStagesCount > 0 && campaignCompletedCount >= campaignStagesCount;

  const resolvedCampaignPointerId = useMemo(
    () => resolveTargetCampaignStage(CAMPAIGN_LEVELS, campaignProgress)?.id ?? null,
    [campaignProgress],
  );

  const isCampaignReplayInProgress = useMemo(() => {
    if (!isCampaignAllCompleted || !resolvedCampaignPointerId) {
      return false;
    }
    const firstStageId = CAMPAIGN_LEVELS[0]?.id ?? null;
    const lastStageId =
      CAMPAIGN_LEVELS.length > 0
        ? CAMPAIGN_LEVELS[CAMPAIGN_LEVELS.length - 1].id
        : null;
    if (resolvedCampaignPointerId === firstStageId) {
      return false;
    }
    return resolvedCampaignPointerId !== lastStageId || campaignReplayActive;
  }, [isCampaignAllCompleted, resolvedCampaignPointerId, campaignReplayActive]);

  return {
    activeScreen,
    mode,
    levels,
    currentLevelId,
    currentTitle: displayTitle,
    editorLevel,
    gameState,
    levelSource,
    isCampaignLevel,
    hasNextCampaignStage: nextCampaignStage !== null,
    campaignStages: CAMPAIGN_LEVELS,
    campaignModalOpen,
    completedCampaignIds,
    campaignCompletedCount,
    campaignStagesCount,
    isCampaignAllCompleted,
    isCampaignReplayInProgress,
    resolvedCampaignPointerId,
    achievementStats,
    isCommunityUnsaved,
    isActiveCommunityLevel,
    activeCommunityLikesCount,
    isActiveCommunityLiked,
    isActiveCommunityBrokenReported,
    isVotingCommunity,
    activeEditorTool,
    editOriginShift,
    manualResizeSeq,
    selectedPortalColor,
    saveIndicator,
    bannerMessage,
    appMenuOpen,
    appSettingsOpen,
    settingsOpenedFromMenu,
    achievementsModalOpen,
    legalDocKind,
    levelsModalOpen,
    newGridSize,
    settingsModalOpen,
    maxCableDraft,
    importModalOpen,
    importCodeText,
    importError,
    shareModalOpen,
    shareTargetLevel,
    shareTitleDraft,
    isPublishingCommunity,
    publishErrorCode,
    publishSuccess,
    communityModalOpen,
    displayedCommunityLevels,
    communitySortMode,
    hideProblematicLevels,
    isCommunityLoading,
    communityErrorCode,
    likedCommunityIds,
    completedCommunityIds,
    deepLinkModalVisible: deepLinkTargetId !== null,
    isDeepLinkLoading,
    deepLinkErrorCode,
    confirmBrokenModalOpen,
    confirmBrokenErrorCode,
    isReportingBroken,
    validPortalTargets,
    editorRepeaterNodes,
    totalRepeaters,
    connectedRepeaters,
    hardcoreLimitActive,
    isAtCableLimit,
    dropSpoolReady,
    pickupSpoolReady,
    activePlayChannels,
    playHintText,
    setActiveEditorTool,
    setNewGridSize,
    setAppMenuOpen,
    setAppSettingsOpen,
    setAchievementsModalOpen,
    setLegalDocKind,
    setCampaignModalOpen,
    setLevelsModalOpen,
    setSettingsModalOpen,
    setImportModalOpen,
    setShareModalOpen,
    setCommunityModalOpen,
    setConfirmBrokenModalOpen,
    handleContinueCampaign,
    handleReplayCampaignFromStart,
    handleOpenCampaignModal,
    launchCampaignStage,
    handleNextCampaignStage,
    handleOpenWorkshop,
    handleReturnToStartScreen,
    handleOpenAppMenu,
    handleOpenAppSettingsFromMenu,
    handleOpenAppSettingsFromStart,
    handleBackFromAppSettingsToMenu,
    handleSwitchMode,
    handleSaveCommunityCopy,
    handleSwipeDirection,
    handleTapCell,
    handleLongPressCell,
    handleToggleEdge,
    handleUndo,
    handleRestart,
    handleTogglePortalButton,
    handleToggleSpool,
    handleOpenSettingsModal,
    handleChangeGridDimension,
    handleChangeExitChannel,
    handleToggleHardcoreMode,
    handleUpdateMaxCableDraft,
    handleStepMaxCable,
    handleShareLevel,
    handlePublishStoredLevel,
    handleChangeShareTitleDraft,
    handleSystemShareCode,
    handleShareCommunityLevelLink,
    handlePublishToCommunity,
    handleOpenCommunityModal,
    handleChangeCommunitySortMode,
    handleToggleHideProblematic,
    loadCommunityCatalog,
    handlePlayCommunityLevel,
    handleRetryDeepLink,
    handleCloseDeepLinkModal,
    handleLikeActiveCommunityLevel,
    handleRequestReportBroken,
    handleConfirmReportBroken,
    handleOpenImportModal,
    handleChangeImportCodeText,
    handleConfirmImport,
    handleOpenLevelsModal,
    handleSelectStoredLevel,
    handleCreateNewLevel,
    handleCreateStarterDemo,
    handleDuplicateStoredLevel,
    handleDeleteStoredLevel,
    handleRenameStoredLevel,
  };
}
