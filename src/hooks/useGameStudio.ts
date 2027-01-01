import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveCommunityMeta,
  CommunityLevel,
  CrateMoveOption,
  EditorTool,
  GameState,
  GridDirection,
  GridPos,
  LevelData,
  LevelDraftSnapshot,
  LevelSource,
  LevelsHubTab,
  PortalColor,
  RepeaterNode,
  SaveIndicatorState,
  SignalChannel,
  StoredLevel,
  StudioMode,
} from '../types/game';
import {
  ALL_DIRECTIONS,
  CAMPAIGN_LEVELS,
  DEFAULT_MAX_UNDOS,
  MAX_MAX_UNDOS,
  MIN_MAX_UNDOS,
  applyEditorEdgeToggle,
  applyEditorTileTapWithShift,
  areOrthogonalNeighbors,
  cloneLevelData,
  countConnectedRepeaters,
  createGameStateFromLevel,
  createStarterLevel,
  getActiveChannels,
  getAvailableCrateMoves,
  getValidHackTargets,
  getValidPortalTargets,
  hasSpoolStandAt,
  isEdgePassable,
  isExitServerEmerged,
  isHardcoreBudgetActive,
  movePlayer,
  normalizeLevelWithExpansionMargin,
  placePortal,
  pullCrate,
  pushCrate,
  removeEntitiesAt,
  resizeLevelGridSafe,
  samePos,
  setLevelMaxUndos,
  setLevelUnlimitedUndos,
  stepInvisibilityActivation,
  toggleSpool,
  undoGame,
  useHackRemote,
  validateLevelForPlay,
} from '../core';
import { loadCampaignProgress } from '../storage/campaignStorage';
import { loadAchievementStats } from '../storage/achievementsStorage';
import {
  DEFAULT_ONBOARDING_STATE,
  OnboardingState,
  OnboardingTipKind,
  isOnboardingSeen,
  loadOnboardingState,
  markOnboardingTipsSeen,
  withOnboardingSeenMany,
} from '../storage/onboardingStorage';
import {
  createNewBlankStoredLevel,
  deleteLevel,
  duplicateLevel,
  getAllLevels,
  markLevelVerifiedForPublish,
  saveLevel,
} from '../storage/levelStorage';
import {
  formatCommunityLevelLabel,
  getCommunityVoteState,
  validateCloudLevelForOpen,
} from '../services/communityService';
import { useCommunityCatalog } from './useCommunityCatalog';
import {
  CAMPAIGN_SESSION_PREFIX,
  useStudioCampaign,
} from './useStudioCampaign';
import { useStudioImportShare } from './useStudioImportShare';
import { LegalDocKind } from '../components/studio/LegalDocumentModal';
import { ALL_LEVELS_HUB_TABS } from '../components/studio/LevelsHubModal';
import { useAppPreferences } from '../i18n';

export type { ActiveCommunityMeta };

const COMMUNITY_SESSION_PREFIX = 'community:';

export type ActiveAppScreen = 'START' | 'GAME';

/**
 * Центральный хук-оркестратор приложения Cablivery:
 * - координирует стартовый экран, переходы между `EDIT` и `PLAY`, дебаунс-автосохранение и верификацию публикации;
 * - делегирует облачный каталог (`useCommunityCatalog`), сюжетную кампанию и достижения (`useStudioCampaign`),
 *   а также шаринг/публикацию/импорт кодов (`useStudioImportShare`).
 */
export function useGameStudio() {
  const { t } = useAppPreferences();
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
  const [levelSource, setLevelSource] = useState<LevelSource>('local');
  const [isCommunitySavedLocally, setIsCommunitySavedLocally] = useState(true);
  const [activeCommunityMeta, setActiveCommunityMeta] =
    useState<ActiveCommunityMeta | null>(null);
  const [isCurrentLevelVerified, setIsCurrentLevelVerified] = useState(false);

  const [activeEditorTool, setActiveEditorTool] = useState<EditorTool>('TILE');
  const [editOriginShift, setEditOriginShift] = useState<GridPos>({
    x: 0,
    y: 0,
  });
  const [manualResizeSeq, setManualResizeSeq] = useState<number>(0);
  const [selectedPortalColor, setSelectedPortalColor] =
    useState<PortalColor | null>(null);
  const [playRoundSeq, setPlayRoundSeq] = useState<number>(1);
  const [saveIndicator, setSaveIndicator] =
    useState<SaveIndicatorState>('SAVED');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerDurationMs, setBannerDurationMs] = useState<number>(3200);

  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [appSettingsOpen, setAppSettingsOpen] = useState(false);
  const [settingsOpenedFromMenu, setSettingsOpenedFromMenu] = useState(false);
  const [achievementsModalOpen, setAchievementsModalOpen] = useState(false);
  const [achievementsOpenedFromMenu, setAchievementsOpenedFromMenu] =
    useState(false);
  const [legalDocKind, setLegalDocKind] = useState<LegalDocKind | null>(null);
  const [legalOpenedFromSettings, setLegalOpenedFromSettings] = useState(false);

  // Единая модалка уровней (Кампания / Моя библиотека / Уровни сообщества) с поддержкой точечного вызова
  const [levelsHubOpen, setLevelsHubOpen] = useState(false);
  const [levelsHubTab, setLevelsHubTab] = useState<LevelsHubTab>('CAMPAIGN');
  const [levelsHubVisibleTabs, setLevelsHubVisibleTabs] =
    useState<readonly LevelsHubTab[]>(ALL_LEVELS_HUB_TABS);
  const [levelsHubOpenedFromMenu, setLevelsHubOpenedFromMenu] = useState(false);
  const [newGridSize, setNewGridSize] = useState<number>(6);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [levelStatsModalOpen, setLevelStatsModalOpen] = useState(false);
  const [maxCableDraft, setMaxCableDraft] = useState<string>('12');
  const [maxUndosDraft, setMaxUndosDraft] = useState<string>(
    String(DEFAULT_MAX_UNDOS),
  );
  const [onboardingState, setOnboardingState] = useState<OnboardingState>(
    DEFAULT_ONBOARDING_STATE,
  );
  const [onboardingLoaded, setOnboardingLoaded] = useState(false);
  const [onboardingQueue, setOnboardingQueue] = useState<
    readonly OnboardingTipKind[]
  >([]);
  const [onboardingCarouselMode, setOnboardingCarouselMode] = useState(false);

  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const savingCopyRef = useRef(false);
  const playRoundSeqRef = useRef(1);
  const roundVictoryRecordedRef = useRef(false);
  const recordedTeleportStepsRef = useRef<Set<string>>(new Set());
  const latestDraftRef = useRef<LevelDraftSnapshot>({
    id: 'starter-level-1',
    title: 'Cablivery #1',
    data: initialStarter,
  });

  // Мосты-ссылки разрывают циклическую зависимость между `closeAllModals` и дочерними хуками
  const closeImportShareModalsRef = useRef<() => void>(() => {});
  const clearCampaignStageRef = useRef<() => void>(() => {});

  const startFreshPlayRound = useCallback((level: LevelData) => {
    playRoundSeqRef.current += 1;
    roundVictoryRecordedRef.current = false;
    recordedTeleportStepsRef.current.clear();
    setPlayRoundSeq(playRoundSeqRef.current);
    setGameState(createGameStateFromLevel(level));
  }, []);

  const showTemporaryBanner = useCallback((msg: string, durationMs = 3200) => {
    setBannerDurationMs(durationMs);
    setBannerMessage(msg);
  }, []);

  const isCommunityUnsaved =
    levelSource === 'community' && !isCommunitySavedLocally;
  const isCampaignLevel = levelSource === 'campaign';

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
    setIsCurrentLevelVerified(false);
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

  /** Единый сброс всех модальных окон студии — гарантирует, что на экране не бывает двух модалок одновременно. */
  const closeAllModals = useCallback(() => {
    setAppMenuOpen(false);
    setAppSettingsOpen(false);
    setAchievementsModalOpen(false);
    setLegalDocKind(null);
    setLevelsHubOpen(false);
    setSettingsModalOpen(false);
    setLevelStatsModalOpen(false);
    setOnboardingQueue([]);
    setOnboardingCarouselMode(false);
    closeImportShareModalsRef.current();
  }, []);

  /** Единая точка активации локального уровня из библиотеки с переходом в `PLAY` или `EDIT`. */
  const activateLoadedLevel = useCallback(
    (item: StoredLevel, preferredMode: StudioMode, fallbackBanner?: string) => {
      const cloned = cloneLevelData(item.data);
      setCurrentLevelId(item.id);
      setCurrentTitle(item.title);
      setIsCurrentLevelVerified(Boolean(item.verifiedForPublish));
      setLevelSource('local');
      clearCampaignStageRef.current();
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

  const handlePlayCommunityLevel = useCallback(
    async (item: CommunityLevel) => {
      // Строгая повторная проверка облачного уровня перед входом в `PLAY` (без падения на битых данных)
      const safeCheck = validateCloudLevelForOpen(item);
      if (!safeCheck.ok) {
        showTemporaryBanner(
          tRef.current.messages.communityErrors.CORRUPTED_LEVEL,
        );
        return;
      }

      try {
        await flushPendingSave();
        const cloned = cloneLevelData(safeCheck.data);
        const initialRoundState = createGameStateFromLevel(cloned);
        const displayLabel = formatCommunityLevelLabel(item);

        setCurrentLevelId(`${COMMUNITY_SESSION_PREFIX}${item.id}`);
        setCurrentTitle(displayLabel);
        setIsCurrentLevelVerified(false);
        setLevelSource('community');
        clearCampaignStageRef.current();
        setIsCommunitySavedLocally(false);
        setActiveCommunityMeta({
          id: item.id,
          rpcId: item.rpcId,
          likesCount: item.likesCount,
          completionsCount: item.completionsCount,
        });
        setEditorLevel(cloned);
        setEditOriginShift({ x: 0, y: 0 });
        setSelectedPortalColor(null);
        setSaveIndicator('SAVED');
        playRoundSeqRef.current += 1;
        roundVictoryRecordedRef.current = false;
        recordedTeleportStepsRef.current.clear();
        setPlayRoundSeq(playRoundSeqRef.current);
        setGameState(initialRoundState);
        setMode('PLAY');
        closeAllModals();
        setLevelsHubOpenedFromMenu(false);
        setActiveScreen('GAME');
      } catch {
        showTemporaryBanner(
          tRef.current.messages.communityErrors.CORRUPTED_LEVEL,
        );
      }
    },
    [flushPendingSave, closeAllModals, showTemporaryBanner],
  );

  const community = useCommunityCatalog({
    mode,
    gameStatus: gameState.status,
    activeCommunityMeta,
    setActiveCommunityMeta,
    onPlayCommunityLevel: handlePlayCommunityLevel,
    showTemporaryBanner,
    t,
  });

  const { hydrateVoteState, loadCommunityCatalog, prependPublishedLevel } =
    community;

  const handleOpenCampaignModal = useCallback(() => {
    closeAllModals();
    setLevelsHubTab('CAMPAIGN');
    setLevelsHubVisibleTabs(['CAMPAIGN']);
    setLevelsHubOpenedFromMenu(false);
    setLevelsHubOpen(true);
  }, [closeAllModals]);

  const handleActivateCampaignStage = useCallback(
    (sessionId: string, stageTitle: string, cloned: LevelData) => {
      setCurrentLevelId(sessionId);
      setCurrentTitle(stageTitle);
      setIsCurrentLevelVerified(false);
      setLevelSource('campaign');
      setIsCommunitySavedLocally(true);
      setActiveCommunityMeta(null);
      setEditorLevel(cloned);
      setEditOriginShift({ x: 0, y: 0 });
      setSelectedPortalColor(null);
      setSaveIndicator('SAVED');
      // startFreshPlayRound полностью сбрасывает ход, кабель, порталы, стек Undo и маркеры раунда
      startFreshPlayRound(cloned);
      setMode('PLAY');
      closeAllModals();
      setLevelsHubOpenedFromMenu(false);
      setActiveScreen('GAME');
    },
    [startFreshPlayRound, closeAllModals],
  );

  const campaign = useStudioCampaign({
    mode,
    gameState,
    levelSource,
    playRoundSeqRef,
    roundVictoryRecordedRef,
    recordedTeleportStepsRef,
    tRef,
    flushPendingSave,
    onActivateCampaignStage: handleActivateCampaignStage,
    onOpenCampaignModal: handleOpenCampaignModal,
  });

  const {
    setCampaignProgress,
    setActiveCampaignStageId,
    setAchievementStats,
    activeCampaignStage,
    nextCampaignStage,
  } = campaign;

  clearCampaignStageRef.current = () => {
    setActiveCampaignStageId(null);
  };

  const displayTitle = useMemo(() => {
    if (activeCampaignStage) {
      return t.campaignModal.stageTitles[activeCampaignStage.id];
    }
    return currentTitle;
  }, [activeCampaignStage, t, currentTitle]);

  latestDraftRef.current = {
    id: currentLevelId,
    title: displayTitle,
    data: editorLevel,
  };

  const reopenLevelsHub = useCallback(() => {
    setLevelsHubOpen(true);
  }, []);

  const importShare = useStudioImportShare({
    initialStarter,
    dirtyRef,
    latestDraftRef,
    isCurrentLevelVerified,
    flushPendingSave,
    closeAllModals,
    openLevelsHub: reopenLevelsHub,
    onUpdateStoredLevels: setLevels,
    onActivateLoadedLevel: activateLoadedLevel,
    prependPublishedLevel,
    showTemporaryBanner,
    t,
  });

  closeImportShareModalsRef.current = importShare.closeImportShareModals;

  // Если открывается загрузка по входящему deep-link, закрываем любые ранее открытые модалки
  useEffect(() => {
    if (community.deepLinkModalVisible) {
      closeAllModals();
    }
  }, [community.deepLinkModalVisible, closeAllModals]);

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
      const [
        stored,
        voteState,
        storedCampaign,
        storedAchievements,
        storedOnboarding,
      ] = await Promise.all([
        getAllLevels(),
        getCommunityVoteState(),
        loadCampaignProgress(),
        loadAchievementStats(),
        loadOnboardingState(),
      ]);
      if (!mounted) return;
      hydrateVoteState(voteState);
      setCampaignProgress(storedCampaign);
      setAchievementStats(storedAchievements);
      setOnboardingState(storedOnboarding);
      setOnboardingLoaded(true);
      setLevels(stored);
      if (stored.length > 0) {
        const first = stored[0];
        setCurrentLevelId(first.id);
        setCurrentTitle(first.title);
        setIsCurrentLevelVerified(Boolean(first.verifiedForPublish));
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
  }, [
    hydrateVoteState,
    setCampaignProgress,
    setAchievementStats,
    startFreshPlayRound,
  ]);

  // Фиксация победы в PLAY после последнего сохранения для допуска к публикации в комьюнити
  useEffect(() => {
    if (mode !== 'PLAY' || gameState.status !== 'VICTORY' || dirtyRef.current) {
      return;
    }

    setIsCurrentLevelVerified(true);

    const isTransientSession =
      currentLevelId.startsWith(COMMUNITY_SESSION_PREFIX) ||
      currentLevelId.startsWith(CAMPAIGN_SESSION_PREFIX);
    if (isTransientSession) {
      return;
    }

    const storedEntry = levels.find((item) => item.id === currentLevelId);
    if (storedEntry?.verifiedForPublish) {
      return;
    }

    setLevels((prev) =>
      prev.map((item) =>
        item.id === currentLevelId
          ? { ...item, verifiedForPublish: true }
          : item,
      ),
    );
    void markLevelVerifiedForPublish(currentLevelId);
  }, [mode, gameState.status, currentLevelId, levels]);

  /** Планирует дебаунс-сохранение через 500 мс после реального изменения уровня в редакторе `EDIT`. */
  const scheduleAutosave = useCallback(
    (nextData: LevelData, nextTitle?: string, targetId?: string) => {
      dirtyRef.current = true;
      // Любое изменение уровня в редакторе сразу сбрасывает флаг верификации до новой победы в PLAY
      setIsCurrentLevelVerified(false);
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

  // ==========================================================================
  // Навигация со стартового экрана, меню и модальные окна настроек/достижений
  // ==========================================================================

  const handleOpenWorkshop = useCallback(async () => {
    await flushPendingSave();
    const fresh = await getAllLevels();
    setLevels(fresh);

    if (levelSource !== 'local' && fresh.length > 0) {
      activateLoadedLevel(fresh[0], 'PLAY');
      return;
    }

    setActiveScreen('GAME');
  }, [flushPendingSave, levelSource, activateLoadedLevel]);

  const handleOpenLevelEditorFromMenu = useCallback(async () => {
    closeAllModals();
    // Если уже открыт локальный уровень (или сохранённая локальная копия) — просто переключаемся в EDIT.
    if (levelSource === 'local' || !isCommunityUnsaved) {
      if (levelSource !== 'campaign') {
        setSelectedPortalColor(null);
        setMode('EDIT');
        setActiveScreen('GAME');
        return;
      }
    }

    await flushPendingSave();
    let fresh = await getAllLevels();
    if (fresh.length === 0) {
      const blank = await createNewBlankStoredLevel(
        6,
        6,
        tRef.current.levelsModal.defaultLevelTitle,
      );
      fresh = await getAllLevels();
      const target = fresh.find((lvl) => lvl.id === blank.id) ?? blank;
      setLevels(fresh);
      activateLoadedLevel(target, 'EDIT');
      return;
    }

    setLevels(fresh);
    activateLoadedLevel(fresh[0], 'EDIT');
  }, [
    closeAllModals,
    flushPendingSave,
    levelSource,
    isCommunityUnsaved,
    activateLoadedLevel,
  ]);

  const handleOpenAppMenu = useCallback(() => {
    closeAllModals();
    setAppMenuOpen(true);
  }, [closeAllModals]);

  /** Закрывает меню, сохраняет несохранённый черновик и возвращает на стартовый экран с трассой кампании. */
  const handleReturnHomeFromMenu = useCallback(async () => {
    closeAllModals();
    await flushPendingSave();
    setSelectedPortalColor(null);
    setActiveScreen('START');
  }, [closeAllModals, flushPendingSave]);

  const handleOpenAppSettingsFromMenu = useCallback(() => {
    closeAllModals();
    setSettingsOpenedFromMenu(true);
    setAppSettingsOpen(true);
  }, [closeAllModals]);

  const handleOpenAppSettingsFromStart = useCallback(() => {
    closeAllModals();
    setSettingsOpenedFromMenu(false);
    setAppSettingsOpen(true);
  }, [closeAllModals]);

  const handleCloseAppSettings = useCallback(() => {
    setAppSettingsOpen(false);
    setSettingsOpenedFromMenu(false);
  }, []);

  const handleBackFromAppSettingsToMenu = useCallback(() => {
    closeAllModals();
    if (settingsOpenedFromMenu) {
      setAppMenuOpen(true);
    }
  }, [closeAllModals, settingsOpenedFromMenu]);

  const handleOpenAchievementsFromMenu = useCallback(() => {
    closeAllModals();
    setAchievementsOpenedFromMenu(true);
    setAchievementsModalOpen(true);
  }, [closeAllModals]);

  const handleOpenAchievementsFromStart = useCallback(() => {
    closeAllModals();
    setAchievementsOpenedFromMenu(false);
    setAchievementsModalOpen(true);
  }, [closeAllModals]);

  const handleCloseAchievements = useCallback(() => {
    setAchievementsModalOpen(false);
    setAchievementsOpenedFromMenu(false);
  }, []);

  const handleBackFromAchievementsToMenu = useCallback(() => {
    closeAllModals();
    if (achievementsOpenedFromMenu) {
      setAppMenuOpen(true);
    }
  }, [closeAllModals, achievementsOpenedFromMenu]);

  const handleOpenLegalFromSettings = useCallback(
    (kind: LegalDocKind) => {
      closeAllModals();
      setLegalOpenedFromSettings(true);
      setLegalDocKind(kind);
    },
    [closeAllModals],
  );

  const handleBackFromLegalToSettings = useCallback(() => {
    closeAllModals();
    if (legalOpenedFromSettings) {
      setAppSettingsOpen(true);
    }
  }, [closeAllModals, legalOpenedFromSettings]);

  const handleCloseLegalModal = useCallback(() => {
    setLegalDocKind(null);
    setLegalOpenedFromSettings(false);
  }, []);

  // ==========================================================================
  // Игровые действия и редактор
  // ==========================================================================

  const handleSaveCommunityCopy = useCallback(async () => {
    if (!isCommunityUnsaved || savingCopyRef.current) {
      return;
    }
    savingCopyRef.current = true;
    try {
      const workspaceData = normalizeLevelWithExpansionMargin(
        cloneLevelData(latestDraftRef.current.data),
      );
      const localCopyTitle = t.communityModal.savedLocalTitle(
        latestDraftRef.current.title,
      );
      const saved = await saveLevel({
        title: localCopyTitle,
        data: workspaceData,
      });
      const updatedList = await getAllLevels();
      setLevels(updatedList);
      setCurrentLevelId(saved.id);
      setCurrentTitle(saved.title);
      setIsCurrentLevelVerified(false);
      setEditorLevel(workspaceData);
      setEditOriginShift({ x: 0, y: 0 });
      setManualResizeSeq((n) => n + 1);
      setSelectedPortalColor(null);
      // После сохранения копия принадлежит «Моей библиотеке»: снимаем привязку к облачному
      // оригиналу и сразу переводим пользователя в редактор `EDIT`.
      setLevelSource('local');
      setActiveCommunityMeta(null);
      setIsCommunitySavedLocally(true);
      setMode('EDIT');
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

  // После подбора радиопульт сразу переводит в режим выбора цели (ярко-красный контур на монстрах)
  // для немедленного применения до хода без отдельной нижней кнопки активации.
  const isHackTargeting =
    mode === 'PLAY' &&
    gameState.status === 'PLAYING' &&
    gameState.hasHackRemote &&
    gameState.monsters.length > 0 &&
    selectedPortalColor === null;

  const validHackTargets = useMemo(() => {
    if (!isHackTargeting) {
      return [];
    }
    return getValidHackTargets(gameState);
  }, [isHackTargeting, gameState]);

  const hackTargetIds = useMemo(
    () => validHackTargets.map((m) => m.id),
    [validHackTargets],
  );

  const hackTargetPositions = useMemo(
    () => validHackTargets.map((m) => m.pos),
    [validHackTargets],
  );

  const crateMoveOptions = useMemo<CrateMoveOption[]>(() => {
    if (mode !== 'PLAY' || selectedPortalColor !== null) {
      return [];
    }
    return getAvailableCrateMoves(gameState);
  }, [mode, selectedPortalColor, gameState]);

  const handleSwipeDirection = useCallback((direction: GridDirection) => {
    setSelectedPortalColor(null);
    // Обычный свайп выполняет только `movePlayer` (сдвиг ящиков свайпом полностью отключён)
    setGameState((prev) => movePlayer(prev, direction));
  }, []);

  const handleTapCell = useCallback(
    (pos: GridPos) => {
      if (mode === 'PLAY') {
        if (!selectedPortalColor) {
          // Если радиопульт подобран, тап по доступному монстру сразу применяет взлом
          if (gameState.hasHackRemote) {
            const hacked = useHackRemote(gameState, pos);
            if (hacked !== gameState) {
              setGameState(hacked);
              return;
            }
          }
          // Если активна 1-я стадия невидимости (`ARMED`, чёрный контур), тап по игроку переводит в режим «ниндзя»
          if (
            gameState.invisibilityState === 'ARMED' &&
            samePos(pos, gameState.playerPos)
          ) {
            setGameState((prev) => stepInvisibilityActivation(prev));
            return;
          }
          // Клик по мигающей чёрной стрелке соседнего ящика толкает его вперёд (`pushCrate`) или тянет назад (`pullCrate`)
          const matchedCrateMove = crateMoveOptions.find((opt) =>
            samePos(opt.arrowPos, pos),
          );
          if (matchedCrateMove) {
            setGameState((prev) =>
              matchedCrateMove.kind === 'PUSH'
                ? pushCrate(prev, matchedCrateMove.direction)
                : pullCrate(prev, matchedCrateMove.direction),
            );
            return;
          }
          // Тап по полю без активного прицела портала свободно кладёт или подбирает катушку под игроком
          setGameState((prev) => toggleSpool(prev));
          return;
        }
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
      } else if (activeEditorTool === 'HACK_REMOTE') {
        showTemporaryBanner(t.messages.hackRemoteNeedsFreeTile);
      } else if (activeEditorTool === 'INVISIBILITY') {
        showTemporaryBanner(t.messages.invisibilityNeedsFreeTile);
      }
    },
    [
      mode,
      selectedPortalColor,
      gameState,
      crateMoveOptions,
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

  const handleTapOutsideCellInPlay = useCallback(() => {
    if (mode !== 'PLAY' || selectedPortalColor) return;
    setGameState((prev) => toggleSpool(prev));
  }, [mode, selectedPortalColor]);

  const handleTogglePortalButton = useCallback(
    (color: PortalColor) => {
      if (gameState.status !== 'PLAYING' || !gameState.hasPortalGun) return;
      setSelectedPortalColor((prev) => (prev === color ? null : color));
    },
    [gameState.status, gameState.hasPortalGun],
  );

  const handlePressInvisibility = useCallback(() => {
    if (gameState.status !== 'PLAYING' || !gameState.hasInvisibility) return;
    setSelectedPortalColor(null);
    setGameState((prev) => stepInvisibilityActivation(prev));
  }, [gameState.status, gameState.hasInvisibility]);

  const handleOpenLevelStats = useCallback(() => {
    closeAllModals();
    setLevelStatsModalOpen(true);
  }, [closeAllModals]);

  const handleOpenSettingsModal = useCallback(() => {
    closeAllModals();
    setMaxCableDraft(
      editorLevel.maxCableLength && editorLevel.maxCableLength > 0
        ? String(editorLevel.maxCableLength)
        : '',
    );
    setMaxUndosDraft(String(editorLevel.maxUndos));
    setSettingsModalOpen(true);
  }, [closeAllModals, editorLevel.maxCableLength, editorLevel.maxUndos]);

  const handleChangeGridDimension = useCallback(
    (nextCols: number, nextRows: number, allowCrop = false) => {
      const prev = latestDraftRef.current.data;
      const updated = resizeLevelGridSafe(prev, nextCols, nextRows, {
        allowCrop,
      });
      if (updated === prev) {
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

  const handleToggleUnlimitedUndos = useCallback(
    (enabled: boolean) => {
      const prev = latestDraftRef.current.data;
      const updated = setLevelUnlimitedUndos(prev, enabled);
      if (updated === prev) return;
      setMaxUndosDraft(String(updated.maxUndos));
      setEditorLevel(updated);
      scheduleAutosave(updated);
    },
    [scheduleAutosave],
  );

  const handleUpdateMaxUndosDraft = useCallback(
    (rawText: string) => {
      const digits = rawText.replace(/[^0-9]/g, '');
      setMaxUndosDraft(digits);
      if (digits.length === 0) return;
      const parsed = Math.max(
        MIN_MAX_UNDOS,
        Math.min(MAX_MAX_UNDOS, Math.floor(Number(digits))),
      );
      if (!Number.isFinite(parsed)) return;
      const prev = latestDraftRef.current.data;
      const updated = setLevelMaxUndos(prev, parsed);
      if (updated === prev) return;
      setEditorLevel(updated);
      scheduleAutosave(updated);
    },
    [scheduleAutosave],
  );

  const handleStepMaxUndos = useCallback(
    (delta: number) => {
      const prev = latestDraftRef.current.data;
      const nextVal = Math.max(
        MIN_MAX_UNDOS,
        Math.min(MAX_MAX_UNDOS, prev.maxUndos + delta),
      );
      setMaxUndosDraft(String(nextVal));
      const updated = setLevelMaxUndos(prev, nextVal);
      if (updated === prev) return;
      setEditorLevel(updated);
      scheduleAutosave(updated);
    },
    [scheduleAutosave],
  );

  // ==========================================================================
  // Единый хаб уровней (Кампания / Моя библиотека / Сообщество)
  // ==========================================================================

  const { setShareOpenedFromLevelsHub } = importShare;

  const handleOpenCommunityModal = useCallback(() => {
    closeAllModals();
    setShareOpenedFromLevelsHub(false);
    setLevelsHubTab('COMMUNITY');
    setLevelsHubVisibleTabs(['COMMUNITY']);
    setLevelsHubOpenedFromMenu(false);
    setLevelsHubOpen(true);
    void loadCommunityCatalog();
  }, [closeAllModals, setShareOpenedFromLevelsHub, loadCommunityCatalog]);

  const resolveContextLevelsTab = useCallback((): LevelsHubTab => {
    if (activeScreen === 'START') return 'CAMPAIGN';
    if (mode === 'EDIT' || levelSource === 'local') return 'MY_LEVELS';
    if (levelSource === 'community') return 'COMMUNITY';
    return 'CAMPAIGN';
  }, [activeScreen, mode, levelSource]);

  const openLevelsHubWithTab = useCallback(
    async (tab: LevelsHubTab, fromMenu: boolean) => {
      closeAllModals();
      setLevelsHubTab(tab);
      setLevelsHubVisibleTabs(ALL_LEVELS_HUB_TABS);
      setLevelsHubOpenedFromMenu(fromMenu);
      setLevelsHubOpen(true);
      await flushPendingSave();
      const fresh = await getAllLevels();
      setLevels(fresh);
      if (tab === 'COMMUNITY') {
        void loadCommunityCatalog();
      }
    },
    [closeAllModals, flushPendingSave, loadCommunityCatalog],
  );

  const handleOpenLevelsHubFromMenu = useCallback(() => {
    void openLevelsHubWithTab(resolveContextLevelsTab(), true);
  }, [openLevelsHubWithTab, resolveContextLevelsTab]);

  const handleOpenLevelsModal = useCallback(async () => {
    await openLevelsHubWithTab(resolveContextLevelsTab(), false);
  }, [openLevelsHubWithTab, resolveContextLevelsTab]);

  const handleChangeLevelsHubTab = useCallback(
    (nextTab: LevelsHubTab) => {
      setLevelsHubTab(nextTab);
      if (nextTab === 'MY_LEVELS') {
        void (async () => {
          await flushPendingSave();
          const fresh = await getAllLevels();
          setLevels(fresh);
        })();
      } else if (nextTab === 'COMMUNITY') {
        void loadCommunityCatalog();
      }
    },
    [flushPendingSave, loadCommunityCatalog],
  );

  const handleCloseLevelsHub = useCallback(() => {
    setLevelsHubOpen(false);
    setLevelsHubOpenedFromMenu(false);
  }, []);

  const handleBackFromLevelsHubToMenu = useCallback(() => {
    closeAllModals();
    if (levelsHubOpenedFromMenu) {
      setAppMenuOpen(true);
    }
  }, [closeAllModals, levelsHubOpenedFromMenu]);

  const handleSelectStoredLevel = useCallback(
    async (item: StoredLevel, targetMode: StudioMode) => {
      await flushPendingSave();
      activateLoadedLevel(
        item,
        targetMode,
        t.messages.openedInEditorForSetup,
      );
      setLevelsHubOpen(false);
      setLevelsHubOpenedFromMenu(false);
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
    setLevelsHubOpen(false);
    setLevelsHubOpenedFromMenu(false);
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
    setLevelsHubOpen(false);
    setLevelsHubOpenedFromMenu(false);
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
        preserveVerification: item.id !== currentLevelId || !dirtyRef.current,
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

  const hasAnyOtherModalOpen =
    appMenuOpen ||
    appSettingsOpen ||
    achievementsModalOpen ||
    legalDocKind !== null ||
    levelsHubOpen ||
    settingsModalOpen ||
    levelStatsModalOpen ||
    importShare.importModalOpen ||
    importShare.shareModalOpen ||
    community.deepLinkModalVisible;

  // Контекстные мини-плееры онбординга в единой очереди («Далее» -> «Понятно»):
  // 1) старт 1-й карты кампании: связка `SWIPE -> CAMERA` (движение + зум/панорама в одной модалке);
  // 2) резервный показ `CAMERA` на 2-й карте, только если связка ещё не была просмотрена;
  // 3) 4-я карта кампании (и одновременные триггеры): связка `SPOOL -> CRATE` в одной модалке;
  // 4) первый подбор `Tunnel Gun` (`PORTAL_GUN`), `INVISIBILITY` (`NINJA`) и первый подход к открытому `EXIT` (`EXIT_SERVER`).
  useEffect(() => {
    if (
      !onboardingLoaded ||
      activeScreen !== 'GAME' ||
      mode !== 'PLAY' ||
      gameState.status !== 'PLAYING' ||
      hasAnyOtherModalOpen ||
      onboardingQueue.length > 0
    ) {
      return;
    }

    const nextQueue: OnboardingTipKind[] = [];
    const pushUniqueUnseen = (kind: OnboardingTipKind) => {
      if (
        !isOnboardingSeen(onboardingState, kind) &&
        !nextQueue.includes(kind)
      ) {
        nextQueue.push(kind);
      }
    };

    const triggerSwipe =
      !isOnboardingSeen(onboardingState, 'SWIPE') &&
      activeCampaignStage?.id === 'campaign-01' &&
      gameState.turnCount === 0;
    if (triggerSwipe) {
      pushUniqueUnseen('SWIPE');
      // Объединяем движение и работу с камерой в одну последовательную очередь без второго всплывающего окна
      pushUniqueUnseen('CAMERA');
    } else if (
      !isOnboardingSeen(onboardingState, 'CAMERA') &&
      activeCampaignStage?.id === 'campaign-02' &&
      gameState.turnCount === 0
    ) {
      // Резервный автопоказ на 2-й карте только для игроков, которые ранее не видели связку SWIPE -> CAMERA
      pushUniqueUnseen('CAMERA');
    }

    const isAdjacentToCrate = gameState.crates.some((crate) =>
      areOrthogonalNeighbors(gameState.playerPos, crate.pos),
    );
    const triggerSpool =
      !isOnboardingSeen(onboardingState, 'SPOOL') &&
      ((activeCampaignStage?.id === 'campaign-04' &&
        gameState.turnCount === 0) ||
        (!gameState.hasSpool &&
          gameState.spoolPos !== null &&
          samePos(gameState.playerPos, gameState.spoolPos) &&
          gameState.lastEvent !== 'SPOOL_DROPPED' &&
          gameState.lastEvent !== 'UNDO' &&
          gameState.lastEvent !== 'INIT') ||
        hasSpoolStandAt(gameState.spoolStands, gameState.playerPos));
    if (triggerSpool) {
      pushUniqueUnseen('SPOOL');
      if (
        activeCampaignStage?.id === 'campaign-04' ||
        (activeCampaignStage !== null && isAdjacentToCrate)
      ) {
        pushUniqueUnseen('CRATE');
      }
    }

    if (
      !isOnboardingSeen(onboardingState, 'CRATE') &&
      activeCampaignStage !== null &&
      isAdjacentToCrate
    ) {
      pushUniqueUnseen('CRATE');
    }

    if (
      !isOnboardingSeen(onboardingState, 'PORTAL_GUN') &&
      gameState.hasPortalGun &&
      gameState.lastEvent === 'PORTAL_GUN_PICKED'
    ) {
      pushUniqueUnseen('PORTAL_GUN');
    }

    if (
      !isOnboardingSeen(onboardingState, 'NINJA') &&
      gameState.hasInvisibility &&
      gameState.lastEvent === 'INVISIBILITY_PICKED'
    ) {
      pushUniqueUnseen('NINJA');
    }

    if (
      !isOnboardingSeen(onboardingState, 'EXIT_SERVER') &&
      gameState.exitPos !== null &&
      areOrthogonalNeighbors(gameState.playerPos, gameState.exitPos) &&
      isEdgePassable(
        gameState.edges,
        gameState.barriers,
        gameState.playerPos,
        gameState.exitPos,
        gameState.pressurePlates,
        gameState.playerPos,
        gameState.crates,
        gameState.monsters,
        gameState.cablePath,
      ) &&
      isExitServerEmerged(
        gameState.exitPos,
        gameState.repeaters,
        gameState.exitChannel,
        gameState.pressurePlates,
        gameState.playerPos,
        gameState.crates,
        gameState.monsters,
      )
    ) {
      pushUniqueUnseen('EXIT_SERVER');
    }

    if (nextQueue.length === 0) {
      return;
    }

    setOnboardingCarouselMode(false);
    setOnboardingQueue(nextQueue);
    setOnboardingState((prev) => withOnboardingSeenMany(prev, nextQueue));
    void markOnboardingTipsSeen(nextQueue);
  }, [
    onboardingLoaded,
    activeScreen,
    mode,
    gameState,
    hasAnyOtherModalOpen,
    onboardingQueue.length,
    onboardingState,
    activeCampaignStage,
  ]);

  const handleOpenHowToPlay = useCallback(() => {
    closeAllModals();
    setOnboardingCarouselMode(true);
    setOnboardingQueue(['SWIPE']);
  }, [closeAllModals]);

  const handleCloseOnboardingTip = useCallback(() => {
    setOnboardingQueue([]);
    setOnboardingCarouselMode(false);
  }, []);

  // Мигающие стрелки на соседних доступных клетках — строго на первом ходе первого уровня кампании
  const firstMoveHintDirections = useMemo<GridDirection[]>(() => {
    if (
      mode !== 'PLAY' ||
      activeCampaignStage?.id !== 'campaign-01' ||
      gameState.turnCount !== 0 ||
      gameState.status !== 'PLAYING'
    ) {
      return [];
    }
    return ALL_DIRECTIONS.filter(
      (dir) => movePlayer(gameState, dir) !== gameState,
    );
  }, [mode, activeCampaignStage, gameState]);

  const isActiveCommunityLevel = activeCommunityMeta !== null;
  const activeCommunityLikesCount = activeCommunityMeta?.likesCount ?? 0;
  const isActiveCommunityLiked = activeCommunityMeta
    ? community.likedCommunityIds.has(activeCommunityMeta.id)
    : false;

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
    completedCampaignIds: campaign.completedCampaignIds,
    campaignCompletedCount: campaign.campaignCompletedCount,
    campaignStagesCount: campaign.campaignStagesCount,
    isCampaignAllCompleted: campaign.isCampaignAllCompleted,
    isCampaignReplayInProgress: campaign.isCampaignReplayInProgress,
    resolvedCampaignPointerId: campaign.resolvedCampaignPointerId,
    achievementStats: campaign.achievementStats,
    isCommunityUnsaved,
    isActiveCommunityLevel,
    activeCommunityLikesCount,
    isActiveCommunityLiked,
    isVotingCommunity: community.isVotingCommunity,
    activeEditorTool,
    editOriginShift,
    manualResizeSeq,
    selectedPortalColor,
    isHackTargeting,
    playRoundSeq,
    saveIndicator,
    bannerMessage,
    appMenuOpen,
    appSettingsOpen,
    settingsOpenedFromMenu,
    achievementsModalOpen,
    achievementsOpenedFromMenu,
    legalDocKind,
    legalOpenedFromSettings,
    levelsHubOpen,
    levelsHubTab,
    levelsHubVisibleTabs,
    levelsHubOpenedFromMenu,
    newGridSize,
    settingsModalOpen,
    levelStatsModalOpen,
    maxCableDraft,
    maxUndosDraft,
    importModalOpen: importShare.importModalOpen,
    importCodeText: importShare.importCodeText,
    importError: importShare.importError,
    shareModalOpen: importShare.shareModalOpen,
    shareOpenedFromLevelsHub: importShare.shareOpenedFromLevelsHub,
    shareTargetLevel: importShare.shareTargetLevel,
    shareTargetTitle: importShare.shareTargetTitle,
    shareTargetVerified: importShare.shareTargetVerified,
    isPublishingCommunity: importShare.isPublishingCommunity,
    publishErrorCode: importShare.publishErrorCode,
    publishSuccess: importShare.publishSuccess,
    publishedLevelNumber: importShare.publishedLevelNumber,
    displayedCommunityLevels: community.displayedCommunityLevels,
    communitySortMode: community.communitySortMode,
    isCommunityLoading: community.isCommunityLoading,
    communityErrorCode: community.communityErrorCode,
    likedCommunityIds: community.likedCommunityIds,
    completedCommunityIds: community.completedCommunityIds,
    deepLinkModalVisible: community.deepLinkModalVisible,
    isDeepLinkLoading: community.isDeepLinkLoading,
    deepLinkErrorCode: community.deepLinkErrorCode,
    validPortalTargets,
    hackTargetIds,
    hackTargetPositions,
    crateMoveOptions,
    firstMoveHintDirections,
    onboardingQueue,
    onboardingCarouselMode,
    handleOpenHowToPlay,
    handleCloseOnboardingTip,
    editorRepeaterNodes,
    totalRepeaters,
    connectedRepeaters,
    hardcoreLimitActive,
    isAtCableLimit,
    activePlayChannels,
    setActiveEditorTool,
    setNewGridSize,
    setAppMenuOpen,
    setSettingsModalOpen,
    setLevelStatsModalOpen,
    setImportModalOpen: importShare.setImportModalOpen,
    handleContinueCampaign: campaign.handleContinueCampaign,
    handleReplayCampaignFromStart: campaign.handleReplayCampaignFromStart,
    handleOpenCampaignModal,
    launchCampaignStage: campaign.launchCampaignStage,
    handleNextCampaignStage: campaign.handleNextCampaignStage,
    handleOpenWorkshop,
    handleOpenLevelEditorFromMenu,
    handleOpenAppMenu,
    handleReturnHomeFromMenu,
    handleOpenAppSettingsFromMenu,
    handleOpenAppSettingsFromStart,
    handleCloseAppSettings,
    handleBackFromAppSettingsToMenu,
    handleOpenAchievementsFromMenu,
    handleOpenAchievementsFromStart,
    handleCloseAchievements,
    handleBackFromAchievementsToMenu,
    handleOpenLegalFromSettings,
    handleBackFromLegalToSettings,
    handleCloseLegalModal,
    handleSwitchMode,
    handleSaveCommunityCopy,
    handleSwipeDirection,
    handleTapCell,
    handleLongPressCell,
    handleToggleEdge,
    handleUndo,
    handleRestart,
    handleTapOutsideCellInPlay,
    handleTogglePortalButton,
    handlePressInvisibility,
    handleOpenLevelStats,
    handleOpenSettingsModal,
    handleChangeGridDimension,
    handleChangeExitChannel,
    handleToggleHardcoreMode,
    handleUpdateMaxCableDraft,
    handleStepMaxCable,
    handleToggleUnlimitedUndos,
    handleUpdateMaxUndosDraft,
    handleStepMaxUndos,
    handleShareLevel: importShare.handleShareLevel,
    handlePublishStoredLevel: importShare.handlePublishStoredLevel,
    handleCloseShareModal: importShare.handleCloseShareModal,
    handleBackFromShareToLevelsHub: importShare.handleBackFromShareToLevelsHub,
    handleSystemShareCode: importShare.handleSystemShareCode,
    handleShareCommunityLevelLink: importShare.handleShareCommunityLevelLink,
    handlePublishToCommunity: importShare.handlePublishToCommunity,
    handleOpenCommunityModal,
    handleChangeCommunitySortMode: community.handleChangeCommunitySortMode,
    loadCommunityCatalog,
    handlePlayCommunityLevel,
    handleRetryDeepLink: community.handleRetryDeepLink,
    handleCloseDeepLinkModal: community.handleCloseDeepLinkModal,
    handleLikeActiveCommunityLevel: community.handleLikeActiveCommunityLevel,
    handleOpenImportModal: importShare.handleOpenImportModal,
    handleChangeImportCodeText: importShare.handleChangeImportCodeText,
    handleConfirmImport: importShare.handleConfirmImport,
    handleOpenLevelsHubFromMenu,
    handleOpenLevelsModal,
    handleChangeLevelsHubTab,
    handleCloseLevelsHub,
    handleBackFromLevelsHubToMenu,
    handleSelectStoredLevel,
    handleCreateNewLevel,
    handleCreateStarterDemo,
    handleDuplicateStoredLevel,
    handleDeleteStoredLevel,
    handleRenameStoredLevel,
  };
}
