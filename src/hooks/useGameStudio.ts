import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share } from 'react-native';
import {
  EditorTool,
  GameState,
  GridDirection,
  GridPos,
  LevelData,
  PortalColor,
  RepeaterNode,
  SignalChannel,
  StoredLevel,
  StudioMode,
} from '../types/game';
import {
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

/**
 * Центральный хук состояния студии Cablivery:
 * координирует активный уровень в конструкторе `EDIT`, раунд в режиме `PLAY`,
 * отложенное автосохранение (500 мс) с принудительным сбросом (`flushPendingSave`) перед
 * сменой режима/уровня, а также импорт, экспорт (`Share`) и управление коллекцией уровней.
 */
export function useGameStudio() {
  const initialStarter = useMemo(() => createStarterLevel(), []);

  const [mode, setMode] = useState<StudioMode>('PLAY');
  const [levels, setLevels] = useState<StoredLevel[]>([]);
  const [currentLevelId, setCurrentLevelId] =
    useState<string>('starter-level-1');
  const [currentTitle, setCurrentTitle] = useState<string>('Level #1');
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

  const [levelsModalOpen, setLevelsModalOpen] = useState(false);
  const [newGridSize, setNewGridSize] = useState<number>(6);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [maxCableDraft, setMaxCableDraft] = useState<string>('12');

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importCodeText, setImportCodeText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef<{
    id: string;
    title: string;
    data: LevelData;
  }>({
    id: 'starter-level-1',
    title: 'Level #1',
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

  const handleSwitchMode = useCallback(
    async (targetMode: StudioMode) => {
      if (targetMode === mode) return;

      if (targetMode === 'PLAY') {
        const validation = validateLevelForPlay(editorLevel);
        if (!validation.valid) {
          showTemporaryBanner(
            validation.reason ?? 'Уровень ещё не готов к игре',
          );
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
    [mode, editorLevel, flushPendingSave, showTemporaryBanner],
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
        showTemporaryBanner(
          'Пушку можно ставить только на свободную плитку пола',
        );
      }
    },
    [
      mode,
      selectedPortalColor,
      activeEditorTool,
      scheduleAutosave,
      showTemporaryBanner,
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
      showTemporaryBanner(`Сущность убрана с клетки (${pos.x}, ${pos.y})`);
    },
    [mode, scheduleAutosave, showTemporaryBanner],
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
      showTemporaryBanner('Не удалось открыть системное меню Share');
    }
  }, [editorLevel, currentTitle, flushPendingSave, showTemporaryBanner]);

  const handleOpenImportModal = useCallback(() => {
    setImportError(null);
    setImportModalOpen(true);
  }, []);

  const handleChangeImportCodeText = useCallback(
    (txt: string) => {
      setImportCodeText(txt);
      if (importError) setImportError(null);
    },
    [importError],
  );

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
            showTemporaryBanner(check.reason ?? fallbackBanner);
          }
        }
      } else {
        setMode('EDIT');
      }
    },
    [showTemporaryBanner],
  );

  const handleConfirmImport = useCallback(async () => {
    setImportError(null);
    try {
      await flushPendingSave();
      const decoded = decodeLevel(importCodeText);
      const saved = await saveLevel({
        title: decoded.title,
        data: decoded.data,
      });
      const updatedList = await getAllLevels();
      setLevels(updatedList);

      activateLoadedLevel(saved, 'PLAY');
      setImportCodeText('');
      setImportModalOpen(false);
      showTemporaryBanner(`Импортирован и сохранён: ${saved.title}`);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Ошибка чтения кода уровня',
      );
    }
  }, [
    importCodeText,
    flushPendingSave,
    activateLoadedLevel,
    showTemporaryBanner,
  ]);

  const handleOpenLevelsModal = useCallback(async () => {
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
        'Уровень открыт в редакторе для доработки',
      );
      setLevelsModalOpen(false);
    },
    [flushPendingSave, activateLoadedLevel],
  );

  const handleCreateNewLevel = useCallback(async () => {
    await flushPendingSave();
    const created = await createNewBlankStoredLevel(newGridSize, newGridSize);
    const updatedList = await getAllLevels();
    setLevels(updatedList);

    activateLoadedLevel(created, 'EDIT');
    setActiveEditorTool('TILE');
    setLevelsModalOpen(false);
    showTemporaryBanner(
      `Создан ${created.title} (${newGridSize}×${newGridSize})`,
    );
  }, [flushPendingSave, newGridSize, activateLoadedLevel, showTemporaryBanner]);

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

  const handleDuplicateStoredLevel = useCallback(async (id: string) => {
    const copy = await duplicateLevel(id);
    if (!copy) return;
    const updatedList = await getAllLevels();
    setLevels(updatedList);
  }, []);

  const handleDeleteStoredLevel = useCallback(
    async (id: string) => {
      const remaining = await deleteLevel(id);
      if (remaining.length === 0) {
        const fresh = await createNewBlankStoredLevel(6, 6);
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
    [currentLevelId, activateLoadedLevel],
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
        ? `ВЫСТРЕЛ (${selectedPortalColor === 'ORANGE' ? 'ОРАНЖЕВЫЙ' : 'СИНИЙ'}): ТАП ПО ПУНКТИРНОЙ ПЛИТКЕ (${validPortalTargets.length})`
        : 'НЕТ СВОБОДНЫХ ЧИСТЫХ ПЛИТОК НА ЛИНИИ ПРЯМОЙ ВИДИМОСТИ';
    }
    if (gameState.lastEvent === 'PORTAL_GUN_PICKED') {
      return 'ПОРТАЛЬНАЯ ПУШКА ПОЛУЧЕНА';
    }
    if (gameState.lastEvent === 'EXIT_LOCKED_REPEATERS') {
      return `ПОДКЛЮЧИТЕ ВСЕ УЗЛЫ (${connectedRepeaters}/${totalRepeaters})`;
    }
    if (gameState.lastEvent === 'EXIT_LOCKED_CHANNEL') {
      return `УДЕРЖИВАЙТЕ КАНАЛ ${gameState.exitChannel ?? ''} АКТИВНЫМ ДЛЯ ОТКРЫТИЯ EXIT`;
    }
    if (gameState.lastEvent === 'EXIT_WITHOUT_SPOOL') {
      return 'ДЛЯ ПОБЕДЫ ВЕРНИТЕСЬ ЗА КАТУШКОЙ И ДОТЯНИТЕ КАБЕЛЬ ДО EXIT';
    }
    if (isAtCableLimit && gameState.hasSpool) {
      return 'ЛИМИТ БУХТЫ ИСЧЕРПАН — ОСТАВЬТЕ КАТУШКУ НА СТОЙКЕ ИЛИ НАЖМИТЕ UNDO';
    }
    return '1 ПАЛЕЦ: ХОД · 2 ПАЛЬЦА: ЗУМ / ОБЗОР · ДОВЕДИТЕ КАБЕЛЬ ДО EXIT';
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
    setLevelsModalOpen,
    setSettingsModalOpen,
    setImportModalOpen,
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
