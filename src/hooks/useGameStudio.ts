import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share } from 'react-native';
import {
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
  encodeLevel,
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
import { useAppPreferences } from '../i18n';

/**
 * Центральный хук состояния студии Cablivery:
 * координирует активный уровень в конструкторе `EDIT`, раунд в режиме `PLAY`,
 * отложенное автосохранение (500 мс) с принудительным сбросом (`flushPendingSave`) перед
 * сменой режима/уровня, а также меню, настройки, импорт, экспорт и управление коллекцией уровней.
 */
export function useGameStudio() {
  const { t } = useAppPreferences();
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

  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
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

  const showTemporaryBanner = useCallback((msg: string) => {
    setBannerMessage(msg);
  }, []);

  useEffect(() => {
    if (!bannerMessage) return;
    const timer = setTimeout(() => {
      setBannerMessage(null);
    }, 3200);
    return () => clearTimeout(timer);
  }, [bannerMessage]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const stored = await getAllLevels();
      if (!mounted) return;
      setLevels(stored);
      if (stored.length > 0) {
        const first = stored[0];
        setCurrentLevelId(first.id);
        setCurrentTitle(first.title);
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
    const saved = await saveLevel({
      id: snapshot.id,
      title: snapshot.title,
      data: snapshot.data,
    });
    setCurrentLevelId(saved.id);
    const updatedList = await getAllLevels();
    setLevels(updatedList);
    setSaveIndicator('SAVED');
  }, []);

  /** Планирует дебаунс-сохранение через 500 мс после последнего действия в редакторе. */
  const scheduleAutosave = useCallback(
    (nextData: LevelData, nextTitle?: string, targetId?: string) => {
      dirtyRef.current = true;
      setSaveIndicator('SAVING');

      const idToSave = targetId ?? latestDraftRef.current.id;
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
      }, 500);
    },
    [],
  );

  useEffect(
    () => () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    },
    [],
  );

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
        setSelectedPortalColor(null);
        setMode('EDIT');
      }
    },
    [mode, editorLevel, flushPendingSave, showTemporaryBanner, t],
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
      setEditorLevel((prev) => {
        const updated = removeEntitiesAt(prev, pos);
        scheduleAutosave(updated);
        return updated;
      });
      showTemporaryBanner(t.messages.entityClearedAt(pos.x, pos.y));
    },
    [mode, scheduleAutosave, showTemporaryBanner, t],
  );

  const handleToggleEdge = useCallback(
    (a: GridPos, b: GridPos) => {
      if (mode !== 'EDIT') return;
      setEditorLevel((prev) => {
        const updated = applyEditorEdgeToggle(prev, a, b);
        if (updated !== prev) {
          scheduleAutosave(updated);
        }
        return updated;
      });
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
      setManualResizeSeq((n) => n + 1);
      setEditorLevel((prev) => {
        const updated = resizeLevelGrid(prev, nextCols, nextRows);
        scheduleAutosave(updated);
        return updated;
      });
    },
    [scheduleAutosave],
  );

  const handleChangeExitChannel = useCallback(
    (nextChannel: SignalChannel | null) => {
      setEditorLevel((prev) => {
        const updated: LevelData = { ...prev, exitChannel: nextChannel };
        scheduleAutosave(updated);
        return updated;
      });
    },
    [scheduleAutosave],
  );

  const handleToggleHardcoreMode = useCallback(
    (enabled: boolean) => {
      setEditorLevel((prev) => {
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
        scheduleAutosave(updated);
        return updated;
      });
    },
    [scheduleAutosave],
  );

  const handleUpdateMaxCableDraft = useCallback(
    (rawText: string) => {
      const digits = rawText.replace(/[^0-9]/g, '');
      setMaxCableDraft(digits);
      const parsed = Number(digits);
      setEditorLevel((prev) => {
        const updated: LevelData = {
          ...prev,
          maxCableLength:
            digits.length > 0 && Number.isFinite(parsed) && parsed > 0
              ? Math.min(999, parsed)
              : null,
        };
        scheduleAutosave(updated);
        return updated;
      });
    },
    [scheduleAutosave],
  );

  const handleStepMaxCable = useCallback(
    (delta: number) => {
      const currentVal =
        editorLevel.maxCableLength && editorLevel.maxCableLength > 0
          ? editorLevel.maxCableLength
          : 10;
      const nextVal = Math.max(1, Math.min(999, currentVal + delta));
      setMaxCableDraft(String(nextVal));
      setEditorLevel((prev) => {
        const updated: LevelData = { ...prev, maxCableLength: nextVal };
        scheduleAutosave(updated);
        return updated;
      });
    },
    [editorLevel.maxCableLength, scheduleAutosave],
  );

  const handleShareLevel = useCallback(async () => {
    await flushPendingSave();
    const code = encodeLevel(editorLevel, currentTitle);
    try {
      await Share.share({
        title: `Cablivery — ${currentTitle}`,
        message: code,
      });
    } catch {
      showTemporaryBanner(t.messages.shareOpenFailed);
    }
  }, [editorLevel, currentTitle, flushPendingSave, showTemporaryBanner, t]);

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
      const saved = await saveLevel({
        title: decoded.title,
        defaultTitleBuilder: t.levelsModal.defaultLevelTitle,
        data: decoded.data,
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

  return {
    mode,
    levels,
    currentLevelId,
    currentTitle,
    editorLevel,
    gameState,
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
    handleOpenAppMenu,
    handleOpenAppSettings,
    handleBackFromAppSettingsToMenu,
    handleSwitchMode,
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
