import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share } from 'react-native';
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
  computeCommunityScore,
  fetchCommunityLevels,
  getCommunityVoteState,
  likeCommunityLevel,
  markCommunityLevelCompleted,
  publishCommunityLevel,
  reportCommunityLevelBroken,
  sortAndFilterCommunityLevels,
} from '../services/communityService';
import { useAppPreferences } from '../i18n';

const COMMUNITY_SESSION_PREFIX = 'community:';

export interface ActiveCommunityMeta {
  readonly id: string;
  readonly rpcId: string | number;
  readonly likesCount: number;
  readonly brokenReportsCount: number;
}

/**
 * Центральный хук состояния студии Cablivery:
 * координирует активный уровень в конструкторе `EDIT`, обрезанный раунд в режиме `PLAY`,
 * отложенное автосохранение с уведомлением, сохранение копий уровней из комьюнити
 * и учёт пройденных/оценённых карт в `AsyncStorage`.
 */
export function useGameStudio() {
  const { t } = useAppPreferences();
  const tRef = useRef(t);
  tRef.current = t;

  const initialStarter = useMemo(() => createStarterLevel(), []);

  const [mode, setMode] = useState<StudioMode>('PLAY');
  const [levels, setLevels] = useState<StoredLevel[]>([]);
  const [currentLevelId, setCurrentLevelId] =
    useState<string>('starter-level-1');
  const [currentTitle, setCurrentTitle] = useState<string>('Cablivery #1');
  const [editorLevel, setEditorLevel] = useState<LevelData>(initialStarter);
  const [gameState, setGameState] = useState<GameState>(() =>
    createGameStateFromLevel(initialStarter),
  );

  // Происхождение текущего уровня: локальная библиотека или сессия из комьюнити
  const [levelSource, setLevelSource] = useState<'local' | 'community'>(
    'local',
  );
  const [isCommunitySavedLocally, setIsCommunitySavedLocally] = useState(true);
  const [activeCommunityMeta, setActiveCommunityMeta] =
    useState<ActiveCommunityMeta | null>(null);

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

  const [levelsModalOpen, setLevelsModalOpen] = useState(false);
  const [newGridSize, setNewGridSize] = useState<number>(6);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [maxCableDraft, setMaxCableDraft] = useState<string>('12');

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importCodeText, setImportCodeText] = useState('');
  const [importErrorCode, setImportErrorCode] = useState<
    LevelDecodeErrorCode | 'UNKNOWN' | null
  >(null);

  // Состояние модалки шеринга и публикации
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareTargetLevel, setShareTargetLevel] =
    useState<LevelData>(initialStarter);
  const [shareTitleDraft, setShareTitleDraft] =
    useState<string>('Cablivery #1');
  const [isPublishingCommunity, setIsPublishingCommunity] = useState(false);
  const [publishErrorCode, setPublishErrorCode] =
    useState<CommunityErrorCode | null>(null);
  const [publishSuccess, setPublishSuccess] = useState(false);

  // Состояние каталога комьюнити и локальных множеств устройства (лайки / жалобы / пройдено)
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

  // Диалог подтверждения «Непроходимо» в игровой сессии
  const [confirmBrokenModalOpen, setConfirmBrokenModalOpen] = useState(false);
  const [confirmBrokenErrorCode, setConfirmBrokenErrorCode] =
    useState<CommunityErrorCode | null>(null);
  const [isReportingBroken, setIsReportingBroken] = useState(false);

  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const savingCopyRef = useRef(false);
  const communityFetchSeqRef = useRef(0);
  const latestDraftRef = useRef<{
    id: string;
    title: string;
    data: LevelData;
  }>({
    id: 'starter-level-1',
    title: 'Cablivery #1',
    data: initialStarter,
  });

  latestDraftRef.current = {
    id: currentLevelId,
    title: currentTitle,
    data: editorLevel,
  };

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
      const [stored, voteState] = await Promise.all([
        getAllLevels(),
        getCommunityVoteState(),
      ]);
      if (!mounted) return;
      setLikedCommunityIds(voteState.likedLevelIds);
      setReportedBrokenCommunityIds(voteState.reportedBrokenLevelIds);
      setCompletedCommunityIds(voteState.completedLevelIds);
      setLevels(stored);
      if (stored.length > 0) {
        const first = stored[0];
        setCurrentLevelId(first.id);
        setCurrentTitle(first.title);
        setLevelSource('local');
        setIsCommunitySavedLocally(true);
        setActiveCommunityMeta(null);
        const cloned = cloneLevelData(first.data);
        setEditorLevel(cloned);
        const check = validateLevelForPlay(cloned);
        if (check.valid) {
          setGameState(createGameStateFromLevel(cloned));
          setMode('PLAY');
        } else {
          setMode('EDIT');
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Автоматическая фиксация «Пройдено» в AsyncStorage при победе на уровне из комьюнити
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
    const targetStorageId = snapshot.id.startsWith(COMMUNITY_SESSION_PREFIX)
      ? undefined
      : snapshot.id;
    const saved = await saveLevel({
      id: targetStorageId,
      title: snapshot.title,
      data: snapshot.data,
    });
    setCurrentLevelId(saved.id);
    const updatedList = await getAllLevels();
    setLevels(updatedList);
    setSaveIndicator('SAVED');
  }, []);

  /**
   * Планирует дебаунс-сохранение через 500 мс после реального изменения уровня в редакторе `EDIT`
   * и выводит краткое локализованное уведомление по завершении записи в библиотеку.
   */
  const scheduleAutosave = useCallback(
    (nextData: LevelData, nextTitle?: string, targetId?: string) => {
      dirtyRef.current = true;
      setSaveIndicator('SAVING');

      const rawId = targetId ?? latestDraftRef.current.id;
      const idToSave = rawId.startsWith(COMMUNITY_SESSION_PREFIX)
        ? undefined
        : rawId;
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

  /**
   * Сохраняет копию текущего уровня из комьюнити в локальную библиотеку `levelStorage`,
   * переводя сессию в сохранённое состояние (кнопка `Save` сменяется на `Edit` без сброса раунда).
   */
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

  const handleOpenAppMenu = useCallback(() => {
    setAppMenuOpen(true);
  }, []);

  const handleOpenAppSettings = useCallback(() => {
    setAppMenuOpen(false);
    setAppSettingsOpen(true);
  }, []);

  const handleBackFromAppSettingsToMenu = useCallback(() => {
    setAppSettingsOpen(false);
    setAppMenuOpen(true);
  }, []);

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
        setGameState(createGameStateFromLevel(editorLevel));
        setMode('PLAY');
      } else {
        // Редактирование уровня комьюнити разрешено только после сохранения локальной копии
        if (isCommunityUnsaved) {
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
      flushPendingSave,
      showTemporaryBanner,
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
    setGameState(createGameStateFromLevel(editorLevel));
  }, [editorLevel]);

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
  // Локальный шеринг CABLIVERY:... и публикация в комьюнити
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
  // Каталог комьюнити, запуск карт, Лайк на экране победы и диалог «Непроходимо»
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
      setGameState(createGameStateFromLevel(cloned));
      setMode('PLAY');
      setCommunityModalOpen(false);
      showTemporaryBanner(t.messages.communityLevelLoaded(item.title));
    },
    [flushPendingSave, showTemporaryBanner, t],
  );

  /** Лайк текущего уровня комьюнити из окна победы (`OutcomeCard`). */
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
  }, [activeCommunityMeta, likedCommunityIds, isVotingCommunity, showTemporaryBanner, t]);

  /** Открывает диалог подтверждения перед отправкой пометки «Непроходимо». */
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

  /** Выполняет RPC `report_level_broken` строго после подтверждения в `ConfirmBrokenModal`. */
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
      setIsCommunitySavedLocally(true);
      setActiveCommunityMeta(null);
      setEditorLevel(cloned);
      setEditOriginShift({ x: 0, y: 0 });
      setSelectedPortalColor(null);
      setSaveIndicator('SAVED');

      if (preferredMode === 'PLAY') {
        const check = validateLevelForPlay(cloned);
        if (check.valid) {
          setGameState(createGameStateFromLevel(cloned));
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
    [showTemporaryBanner, t],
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

  return {
    mode,
    levels,
    currentLevelId,
    currentTitle,
    editorLevel,
    gameState,
    levelSource,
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
    setLevelsModalOpen,
    setSettingsModalOpen,
    setImportModalOpen,
    setShareModalOpen,
    setCommunityModalOpen,
    setConfirmBrokenModalOpen,
    handleOpenAppMenu,
    handleOpenAppSettings,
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
    handlePublishToCommunity,
    handleOpenCommunityModal,
    handleChangeCommunitySortMode,
    handleToggleHideProblematic,
    loadCommunityCatalog,
    handlePlayCommunityLevel,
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
