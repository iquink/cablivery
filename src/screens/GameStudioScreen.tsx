import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Line, Path, Polygon, Rect } from 'react-native-svg';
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
  ALL_SIGNAL_CHANNELS,
  applyEditorEdgeToggle,
  applyEditorTileTapWithShift,
  canDropSpool,
  canPickUpSpool,
  cloneLevelData,
  countConnectedRepeaters,
  createGameStateFromLevel,
  createStarterLevel,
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
} from '../core/engine';
import { decodeLevel, encodeLevel } from '../core/levelCodec';
import {
  createNewBlankStoredLevel,
  deleteLevel,
  duplicateLevel,
  getAllLevels,
  saveLevel,
} from '../storage/levelStorage';
import {
  CHANNEL_COLORS,
  IsoBoard,
  MiniLevelPreview,
  SWISS_COLORS,
} from '../components/IsoBoard';

interface ToolDescriptor {
  readonly id: EditorTool;
  readonly label: string;
  readonly hint: string;
}

const EDITOR_TOOLS: readonly ToolDescriptor[] = [
  {
    id: 'TILE',
    label: 'Tile',
    hint: 'ТАП: ПЛИТКА · 2 ПАЛЬЦА: ЗУМ И ПАНОРАМА',
  },
  {
    id: 'EDGE',
    label: 'Bridge',
    hint: 'ТАП МЕЖДУ ПЛИТКАМИ: ПУСТО → МОСТИК → ЗАГРАЖДЕНИЕ A → B → C → ПУСТО',
  },
  {
    id: 'PLAYER',
    label: 'Player',
    hint: 'ТАП ПО ПЛИТКЕ: УСТАНОВИТЬ СТАРТ ИГРОКА (ЩИТОК)',
  },
  {
    id: 'EXIT',
    label: 'Exit',
    hint: 'ТАП ПО ПЛИТКЕ: УСТАНОВИТЬ ТЕРМИНАЛ ВЫХОДА',
  },
  {
    id: 'REPEATER',
    label: 'Repeater',
    hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: ПОСТАВИТЬ / УБРАТЬ УЗЕЛ-РЕПИТЕР',
  },
  {
    id: 'SPOOL_STAND',
    label: 'Spool Stand',
    hint: 'ТАП ПО ПЛИТКЕ: ПОСТАВИТЬ / УБРАТЬ МОНТАЖНУЮ СТОЙКУ КАТУШКИ',
  },
  {
    id: 'BUTTON',
    label: 'Button',
    hint: 'ТАП ПО ПЛИТКЕ: КНОПКА КАНАЛА A → B → C → УДАЛИТЬ',
  },
  {
    id: 'PORTAL_GUN',
    label: 'Portal Gun',
    hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: ПОСТАВИТЬ / ПЕРЕНЕСТИ / УБРАТЬ ПУШКУ',
  },
  {
    id: 'GREEN_BOX',
    label: 'Box',
    hint: 'ТАП: ПОСТАВИТЬ / УБРАТЬ ПОДВИЖНЫЙ ДЕРЕВЯННЫЙ ЯЩИК',
  },
  {
    id: 'RED_BOX',
    label: 'Wall',
    hint: 'ТАП: ПОСТАВИТЬ / УБРАТЬ СТЕНУ (АВТОСОЕДИНЕНИЕ)',
  },
  {
    id: 'MONSTER',
    label: 'Monster',
    hint: 'ТАП: ПОСТАВИТЬ / ПОВЕРНУТЬ НА 90° · УДЕРЖАНИЕ: УБРАТЬ',
  },
];

const ALL_AXIS_SIZES = [4, 5, 6, 7, 8, 9, 10] as const;
const NEW_LEVEL_PRESETS = [4, 6, 8, 10] as const;

function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ToolIcon: React.FC<{ tool: EditorTool; active: boolean }> = ({
  tool,
  active,
}) => {
  const stroke = active ? SWISS_COLORS.white : SWISS_COLORS.ink;
  const invFill = active ? SWISS_COLORS.ink : SWISS_COLORS.white;

  switch (tool) {
    case 'TILE':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,3 16,9 9,15 2,9"
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.8}
          />
        </Svg>
      );
    case 'EDGE':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Line
            x1={4}
            y1={13}
            x2={14}
            y2={5}
            stroke={stroke}
            strokeWidth={2.2}
          />
          <Circle cx={4} cy={13} r={2.6} fill={invFill} stroke={stroke} strokeWidth={1.6} />
          <Circle cx={14} cy={5} r={2.6} fill={invFill} stroke={stroke} strokeWidth={1.6} />
        </Svg>
      );
    case 'PLAYER':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Rect
            x={3}
            y={3}
            width={12}
            height={12}
            fill={SWISS_COLORS.white}
            stroke={stroke}
            strokeWidth={1.8}
          />
          <Circle cx={9} cy={9} r={2.4} fill={SWISS_COLORS.ink} />
        </Svg>
      );
    case 'EXIT':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,2 16,9 9,16 2,9"
            fill="none"
            stroke={stroke}
            strokeWidth={1.7}
          />
          <Polygon points="9,6 12,9 9,12 6,9" fill={stroke} />
        </Svg>
      );
    case 'REPEATER':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,2 16,9 9,16 2,9"
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.7}
            strokeDasharray="3,2"
          />
          <Circle cx={9} cy={9} r={2.6} fill={SWISS_COLORS.orangePortal} />
        </Svg>
      );
    case 'SPOOL_STAND':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,11 15,13.8 9,16.5 3,13.8"
            fill={SWISS_COLORS.white}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Rect
            x={7.5}
            y={3}
            width={3}
            height={10.5}
            fill={SWISS_COLORS.white}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.4}
          />
          <Line
            x1={5}
            y1={5}
            x2={13}
            y2={5}
            stroke={stroke}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'BUTTON':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,2.5 16,9 9,15.5 2,9"
            fill={invFill}
            stroke={CHANNEL_COLORS.A}
            strokeWidth={1.8}
          />
          <Polygon
            points="9,5.3 13,9 9,12.7 5,9"
            fill={CHANNEL_COLORS.A}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.3}
          />
        </Svg>
      );
    case 'PORTAL_GUN':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Rect
            x={2.5}
            y={5}
            width={10.5}
            height={8}
            rx={2}
            fill={SWISS_COLORS.white}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <Line
            x1={13}
            y1={9}
            x2={16.5}
            y2={9}
            stroke={stroke}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Circle cx={6} cy={9} r={2} fill={SWISS_COLORS.orangePortal} />
          <Circle cx={9.8} cy={9} r={2} fill={SWISS_COLORS.bluePortal} />
        </Svg>
      );
    case 'GREEN_BOX':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Rect
            x={2.5}
            y={2.5}
            width={13}
            height={13}
            fill={SWISS_COLORS.crateTop}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Rect
            x={5}
            y={5}
            width={8}
            height={8}
            fill={SWISS_COLORS.crateLeft}
            stroke={SWISS_COLORS.crateBrace}
            strokeWidth={1.2}
          />
          <Line
            x1={5}
            y1={13}
            x2={13}
            y2={5}
            stroke={SWISS_COLORS.crateBrace}
            strokeWidth={1.3}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'RED_BOX':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          {/* Левая грань стены */}
          <Polygon
            points="2,8.5 9,12 9,16 2,12.5"
            fill={SWISS_COLORS.wallLeft}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
          {/* Правая грань стены */}
          <Polygon
            points="9,12 16,8.5 16,12.5 9,16"
            fill={SWISS_COLORS.wallRight}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
          {/* Верхняя грань стены */}
          <Polygon
            points="9,5 16,8.5 9,12 2,8.5"
            fill={SWISS_COLORS.wallTop}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'MONSTER':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Rect
            x={3}
            y={3}
            width={12}
            height={12}
            fill={SWISS_COLORS.ink}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Polygon points="9,5 13,12 9,10.5 5,12" fill={SWISS_COLORS.monsterEye} />
        </Svg>
      );
  }
};

const FolderListIcon: React.FC = () => (
  <Svg width={15} height={15} viewBox="0 0 16 16">
    <Path
      d="M1.5 3.5 H6 L7.5 5 H14.5 V13 H1.5 Z"
      fill="none"
      stroke={SWISS_COLORS.ink}
      strokeWidth={1.7}
      strokeLinejoin="miter"
    />
    <Line x1={4.5} y1={8} x2={11.5} y2={8} stroke={SWISS_COLORS.ink} strokeWidth={1.4} />
    <Line x1={4.5} y1={10.5} x2={9.5} y2={10.5} stroke={SWISS_COLORS.ink} strokeWidth={1.4} />
  </Svg>
);

const GearIcon: React.FC = () => (
  <Svg width={15} height={15} viewBox="0 0 16 16">
    <Circle
      cx={8}
      cy={8}
      r={4.2}
      fill="none"
      stroke={SWISS_COLORS.ink}
      strokeWidth={1.8}
    />
    <Circle cx={8} cy={8} r={1.5} fill={SWISS_COLORS.ink} />
    <Line x1={8} y1={1} x2={8} y2={3.1} stroke={SWISS_COLORS.ink} strokeWidth={1.8} />
    <Line x1={8} y1={12.9} x2={8} y2={15} stroke={SWISS_COLORS.ink} strokeWidth={1.8} />
    <Line x1={1} y1={8} x2={3.1} y2={8} stroke={SWISS_COLORS.ink} strokeWidth={1.8} />
    <Line x1={12.9} y1={8} x2={15} y2={8} stroke={SWISS_COLORS.ink} strokeWidth={1.8} />
    <Line x1={3.1} y1={3.1} x2={4.6} y2={4.6} stroke={SWISS_COLORS.ink} strokeWidth={1.6} />
    <Line x1={11.4} y1={11.4} x2={12.9} y2={12.9} stroke={SWISS_COLORS.ink} strokeWidth={1.6} />
    <Line x1={12.9} y1={3.1} x2={11.4} y2={4.6} stroke={SWISS_COLORS.ink} strokeWidth={1.6} />
    <Line x1={4.6} y1={11.4} x2={3.1} y2={12.9} stroke={SWISS_COLORS.ink} strokeWidth={1.6} />
  </Svg>
);

const SpoolIcon: React.FC<{ disabled?: boolean; inverted?: boolean }> = ({
  disabled = false,
  inverted = false,
}) => {
  const stroke = disabled
    ? '#999990'
    : inverted
      ? SWISS_COLORS.white
      : SWISS_COLORS.ink;
  const fill = inverted ? SWISS_COLORS.ink : SWISS_COLORS.white;
  return (
    <Svg width={18} height={16} viewBox="0 0 18 16">
      <Ellipse
        cx={9}
        cy={11.5}
        rx={6.5}
        ry={3}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.5}
      />
      <Rect x={4.2} y={5} width={9.6} height={6.5} fill={stroke} />
      <Ellipse
        cx={9}
        cy={5}
        rx={6.5}
        ry={3}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.5}
      />
      <Ellipse
        cx={9}
        cy={5}
        rx={3}
        ry={1.5}
        fill={disabled ? '#999990' : SWISS_COLORS.orangePortal}
      />
    </Svg>
  );
};

export const GameStudioScreen: React.FC = () => {
  const initialStarter = useMemo(() => createStarterLevel(), []);

  const [mode, setMode] = useState<StudioMode>('PLAY');
  const [levels, setLevels] = useState<StoredLevel[]>([]);
  const [currentLevelId, setCurrentLevelId] = useState<string>('starter-level-1');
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
  const [saveIndicator, setSaveIndicator] = useState<'IDLE' | 'SAVING' | 'SAVED'>(
    'SAVED',
  );
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [levelsModalOpen, setLevelsModalOpen] = useState(false);
  const [newGridSize, setNewGridSize] = useState<number>(6);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');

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

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  const handleSwitchMode = useCallback(
    async (targetMode: StudioMode) => {
      if (targetMode === mode) return;

      if (targetMode === 'PLAY') {
        const validation = validateLevelForPlay(editorLevel);
        if (!validation.valid) {
          showTemporaryBanner(validation.reason ?? 'Уровень ещё не готов к игре');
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
        const updated: LevelData = {
          ...prev,
          exitChannel: nextChannel,
        };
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
              : undefined,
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
        const updated: LevelData = {
          ...prev,
          maxCableLength: nextVal,
        };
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

      const cloned = cloneLevelData(saved.data);
      setCurrentLevelId(saved.id);
      setCurrentTitle(saved.title);
      setEditorLevel(cloned);
      setSelectedPortalColor(null);

      const validation = validateLevelForPlay(cloned);
      if (validation.valid) {
        setGameState(createGameStateFromLevel(cloned));
        setMode('PLAY');
      } else {
        setMode('EDIT');
      }

      setImportCodeText('');
      setImportModalOpen(false);
      showTemporaryBanner(`Импортирован и сохранён: ${saved.title}`);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Ошибка чтения кода уровня',
      );
    }
  }, [importCodeText, flushPendingSave, showTemporaryBanner]);

  const handleOpenLevelsModal = useCallback(async () => {
    await flushPendingSave();
    const fresh = await getAllLevels();
    setLevels(fresh);
    setRenamingId(null);
    setLevelsModalOpen(true);
  }, [flushPendingSave]);

  const handleSelectStoredLevel = useCallback(
    async (item: StoredLevel, targetMode: StudioMode) => {
      await flushPendingSave();
      const cloned = cloneLevelData(item.data);
      setCurrentLevelId(item.id);
      setCurrentTitle(item.title);
      setEditorLevel(cloned);
      setSelectedPortalColor(null);
      setSaveIndicator('SAVED');

      if (targetMode === 'PLAY') {
        const check = validateLevelForPlay(cloned);
        if (check.valid) {
          setGameState(createGameStateFromLevel(cloned));
          setMode('PLAY');
        } else {
          setMode('EDIT');
          showTemporaryBanner(
            check.reason ?? 'Уровень открыт в редакторе для доработки',
          );
        }
      } else {
        setMode('EDIT');
      }

      setLevelsModalOpen(false);
    },
    [flushPendingSave, showTemporaryBanner],
  );

  const handleCreateNewLevel = useCallback(async () => {
    await flushPendingSave();
    const created = await createNewBlankStoredLevel(newGridSize, newGridSize);
    const updatedList = await getAllLevels();
    setLevels(updatedList);

    const cloned = cloneLevelData(created.data);
    setCurrentLevelId(created.id);
    setCurrentTitle(created.title);
    setEditorLevel(cloned);
    setActiveEditorTool('TILE');
    setSelectedPortalColor(null);
    setMode('EDIT');
    setLevelsModalOpen(false);
    showTemporaryBanner(`Создан ${created.title} (${newGridSize}×${newGridSize})`);
  }, [flushPendingSave, newGridSize, showTemporaryBanner]);

  const handleCreateStarterDemo = useCallback(async () => {
    await flushPendingSave();
    const saved = await saveLevel({
      title: 'Cablivery #1',
      data: createStarterLevel(),
    });
    const updatedList = await getAllLevels();
    setLevels(updatedList);

    const cloned = cloneLevelData(saved.data);
    setCurrentLevelId(saved.id);
    setCurrentTitle(saved.title);
    setEditorLevel(cloned);
    setGameState(createGameStateFromLevel(cloned));
    setSelectedPortalColor(null);
    setMode('PLAY');
    setLevelsModalOpen(false);
  }, [flushPendingSave]);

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
        const cloned = cloneLevelData(fresh.data);
        setCurrentLevelId(fresh.id);
        setCurrentTitle(fresh.title);
        setEditorLevel(cloned);
        setMode('EDIT');
        return;
      }

      setLevels(remaining);
      if (id === currentLevelId) {
        const nextActive = remaining[0];
        const cloned = cloneLevelData(nextActive.data);
        setCurrentLevelId(nextActive.id);
        setCurrentTitle(nextActive.title);
        setEditorLevel(cloned);
        const check = validateLevelForPlay(cloned);
        if (check.valid) {
          setGameState(createGameStateFromLevel(cloned));
          setMode('PLAY');
        } else {
          setMode('EDIT');
        }
      }
    },
    [currentLevelId],
  );

  const handleCommitRename = useCallback(
    async (item: StoredLevel) => {
      const clean = renameDraft.trim();
      setRenamingId(null);
      if (!clean || clean === item.title) return;

      const updated = await saveLevel({
        id: item.id,
        title: clean,
        data: item.id === currentLevelId ? editorLevel : item.data,
      });
      if (item.id === currentLevelId) {
        setCurrentTitle(updated.title);
      }
      const updatedList = await getAllLevels();
      setLevels(updatedList);
    },
    [renameDraft, currentLevelId, editorLevel],
  );

  const activeToolMeta = useMemo(
    () =>
      EDITOR_TOOLS.find((t) => t.id === activeEditorTool) ?? EDITOR_TOOLS[0],
    [activeEditorTool],
  );

  const boardData = mode === 'PLAY' ? gameState : editorLevel;

  const editorRepeaterNodes = useMemo<RepeaterNode[]>(
    () =>
      (editorLevel.repeaters ?? []).map((pos, idx) => ({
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
  const spoolButtonEnabled = dropSpoolReady || pickupSpoolReady;

  const activePlayChannels = useMemo(
    () =>
      getActiveChannels(
        gameState.pressurePlates,
        gameState.playerPos,
        gameState.boxes,
        gameState.monsters,
      ),
    [
      gameState.pressurePlates,
      gameState.playerPos,
      gameState.boxes,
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Верхняя панель управления Cablivery */}
      <View style={styles.topBar}>
        <View style={styles.brandAndModeRow}>
          <View style={styles.brandBadge}>
            <Text style={styles.brandBadgeText}>CABLIVERY</Text>
          </View>

          <View style={styles.modeSwitch}>
            <Pressable
              onPress={() => handleSwitchMode('EDIT')}
              style={[
                styles.modeBtn,
                mode === 'EDIT' && styles.modeBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  mode === 'EDIT' && styles.modeBtnTextActive,
                ]}
              >
                EDIT
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleSwitchMode('PLAY')}
              style={[
                styles.modeBtn,
                mode === 'PLAY' && styles.modeBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  mode === 'PLAY' && styles.modeBtnTextActive,
                ]}
              >
                PLAY
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={handleOpenLevelsModal}
            style={({ pressed }) => [
              styles.headerBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <FolderListIcon />
            <Text style={styles.headerBtnText}>Levels</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setImportError(null);
              setImportModalOpen(true);
            }}
            style={({ pressed }) => [
              styles.headerBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.headerBtnText}>Import</Text>
          </Pressable>

          <Pressable
            onPress={handleShareLevel}
            style={({ pressed }) => [
              styles.headerBtn,
              styles.headerBtnAccent,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.headerBtnAccentText}>Share</Text>
          </Pressable>
        </View>
      </View>

      {/* Информационная строка: ХОД, КАБЕЛЬ, УЗЛЫ, Undo/Restart либо Настройки */}
      <View style={styles.subHeader}>
        <View style={styles.levelMetaBlock}>
          <Text numberOfLines={1} style={styles.levelTitleText}>
            {currentTitle}
          </Text>

          {mode === 'PLAY' ? (
            <View style={styles.metricsRow}>
              <Text style={styles.levelSubMetaText}>
                {boardData.width}×{boardData.height} · ХОД {gameState.turnCount}
              </Text>
              <Text
                style={[
                  styles.cableMeterText,
                  isAtCableLimit && styles.cableMeterLimitReached,
                ]}
              >
                {' · '}КАБЕЛЬ: {gameState.cableLength}
                {hardcoreLimitActive ? ` / ${gameState.maxCableLength}` : ''} М
              </Text>
              {totalRepeaters > 0 && (
                <Text
                  style={[
                    styles.repeaterMeterText,
                    connectedRepeaters === totalRepeaters &&
                      styles.repeaterMeterComplete,
                  ]}
                >
                  {' · '}УЗЛЫ: {connectedRepeaters}/{totalRepeaters}
                </Text>
              )}
              {gameState.exitChannel && (
                <Text
                  style={[
                    styles.repeaterMeterText,
                    {
                      color: activePlayChannels[gameState.exitChannel]
                        ? SWISS_COLORS.greenTop
                        : CHANNEL_COLORS[gameState.exitChannel],
                    },
                  ]}
                >
                  {' · '}EXIT [{gameState.exitChannel}]:{' '}
                  {activePlayChannels[gameState.exitChannel] ? 'ОТКРЫТ' : 'ЗАКР.'}
                </Text>
              )}
            </View>
          ) : (
            <Text style={styles.levelSubMetaText}>
              {boardData.width}×{boardData.height}
              {(editorLevel.repeaters?.length ?? 0) > 0
                ? ` · УЗЛЫ: ${editorLevel.repeaters?.length}`
                : ''}
              {(editorLevel.spoolStands?.length ?? 0) > 0
                ? ` · СТОЙКИ: ${editorLevel.spoolStands?.length}`
                : ''}
              {(editorLevel.pressurePlates?.length ?? 0) > 0
                ? ` · КНОПКИ: ${editorLevel.pressurePlates?.length}`
                : ''}
              {editorLevel.exitChannel
                ? ` · EXIT:${editorLevel.exitChannel}`
                : ''}
              {editorLevel.portalGunPos ? ' · ПУШКА' : ''}
              {editorLevel.hardcoreMode && editorLevel.maxCableLength
                ? ` · СМЕТА ${editorLevel.maxCableLength} М`
                : ''}
              {saveIndicator === 'SAVING' ? ' · СОХРАНЕНИЕ...' : ' · АВТОСОХР.'}
            </Text>
          )}
        </View>

        {mode === 'PLAY' ? (
          <View style={styles.playQuickRow}>
            <Pressable
              disabled={gameState.history.length === 0}
              onPress={handleUndo}
              style={({ pressed }) => [
                styles.smallActionBtn,
                gameState.history.length === 0 && styles.smallActionBtnDisabled,
                pressed && gameState.history.length > 0 && styles.btnPressed,
              ]}
            >
              <Text
                style={[
                  styles.smallActionText,
                  gameState.history.length === 0 &&
                    styles.smallActionTextDisabled,
                ]}
              >
                ↶ UNDO ({gameState.history.length})
              </Text>
            </Pressable>

            <Pressable
              onPress={handleRestart}
              style={({ pressed }) => [
                styles.smallActionBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.smallActionText}>↻</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.editSubActions}>
            <Pressable
              onPress={handleOpenSettingsModal}
              style={({ pressed }) => [
                styles.gearBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <GearIcon />
              <Text style={styles.smallActionText}>НАСТР.</Text>
            </Pressable>
          </View>
        )}
      </View>

      {bannerMessage && (
        <View style={styles.toastBanner}>
          <Text style={styles.toastBannerText}>{bannerMessage}</Text>
        </View>
      )}

      {/* Центральная изометрическая сцена */}
      <View style={styles.boardWrapper}>
        <IsoBoard
          mode={mode}
          levelKey={`${currentLevelId}:${manualResizeSeq}`}
          editOriginShift={editOriginShift}
          width={boardData.width}
          height={boardData.height}
          tiles={boardData.tiles}
          edges={boardData.edges}
          barriers={boardData.barriers ?? []}
          spoolStands={boardData.spoolStands ?? []}
          pressurePlates={boardData.pressurePlates ?? []}
          playerStart={editorLevel.playerStart}
          playerPos={
            mode === 'PLAY' ? gameState.playerPos : editorLevel.playerStart
          }
          exitPos={boardData.exitPos}
          exitChannel={boardData.exitChannel ?? null}
          boxes={boardData.boxes}
          monsters={boardData.monsters}
          repeaters={
            mode === 'PLAY' ? gameState.repeaters : editorRepeaterNodes
          }
          portals={
            mode === 'PLAY'
              ? gameState.portals
              : { orange: null, blue: null }
          }
          hasPortalGun={mode === 'PLAY' ? gameState.hasPortalGun : false}
          portalGunPos={
            mode === 'PLAY'
              ? gameState.portalGunPos
              : (editorLevel.portalGunPos ?? null)
          }
          hasSpool={mode === 'PLAY' ? gameState.hasSpool : true}
          spoolPos={mode === 'PLAY' ? gameState.spoolPos : null}
          cablePath={mode === 'PLAY' ? gameState.cablePath : []}
          cableJacks={mode === 'PLAY' ? gameState.cableJacks : []}
          selectedPortalColor={mode === 'PLAY' ? selectedPortalColor : null}
          validPortalTargets={validPortalTargets}
          activeEditorTool={activeEditorTool}
          onSwipeDirection={handleSwipeDirection}
          onTapCell={handleTapCell}
          onLongPressCell={handleLongPressCell}
          onToggleEdge={handleToggleEdge}
        />

        {mode === 'PLAY' && gameState.status !== 'PLAYING' && (
          <View
            style={[
              styles.outcomeCard,
              gameState.status === 'VICTORY'
                ? styles.outcomeVictoryBorder
                : styles.outcomeDefeatBorder,
            ]}
          >
            <View style={styles.outcomeHeaderRow}>
              <View
                style={[
                  styles.outcomeTag,
                  {
                    backgroundColor:
                      gameState.status === 'VICTORY'
                        ? SWISS_COLORS.greenTop
                        : SWISS_COLORS.redTop,
                  },
                ]}
              >
                <Text style={styles.outcomeTagText}>
                  {gameState.status === 'VICTORY' ? 'VICTORY' : 'DEFEAT'}
                </Text>
              </View>
              <Text style={styles.outcomeTitle}>
                {gameState.status === 'VICTORY'
                  ? `Линия подключена (${gameState.cableLength} м · ${gameState.turnCount} ход.)`
                  : gameState.defeatReason === 'CABLE_CUT'
                    ? 'КАБЕЛЬ ПОВРЕЖДЁН'
                    : 'Монстр перехватил игрока'}
              </Text>
            </View>

            <View style={styles.outcomeButtonsRow}>
              {gameState.status === 'DEFEAT' && gameState.history.length > 0 && (
                <Pressable
                  onPress={handleUndo}
                  style={({ pressed }) => [
                    styles.outcomeBtn,
                    styles.outcomeBtnPrimary,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.outcomeBtnPrimaryText}>↶ UNDO</Text>
                </Pressable>
              )}

              <Pressable
                onPress={handleRestart}
                style={({ pressed }) => [
                  styles.outcomeBtn,
                  gameState.status === 'VICTORY' && styles.outcomeBtnPrimary,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text
                  style={
                    gameState.status === 'VICTORY'
                      ? styles.outcomeBtnPrimaryText
                      : styles.outcomeBtnText
                  }
                >
                  ↻ RESTART
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleSwitchMode('EDIT')}
                style={({ pressed }) => [
                  styles.outcomeBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.outcomeBtnText}>EDIT</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {/* Нижняя панель управления */}
      {mode === 'PLAY' ? (
        <View style={styles.bottomPlayDeck}>
          <Text
            numberOfLines={1}
            style={[
              styles.deckHintText,
              (gameState.lastEvent === 'EXIT_LOCKED_REPEATERS' ||
                gameState.lastEvent === 'EXIT_LOCKED_CHANNEL') &&
                styles.deckHintWarning,
              gameState.lastEvent === 'PORTAL_GUN_PICKED' &&
                styles.deckHintSuccess,
            ]}
          >
            {playHintText}
          </Text>

          <Pressable
            disabled={!spoolButtonEnabled}
            onPress={handleToggleSpool}
            style={({ pressed }) => [
              styles.spoolControlBtn,
              !gameState.hasSpool &&
                pickupSpoolReady &&
                styles.spoolPickupReadyBtn,
              !spoolButtonEnabled && styles.spoolControlBtnDisabled,
              pressed && spoolButtonEnabled && styles.btnPressed,
            ]}
          >
            <SpoolIcon
              disabled={!spoolButtonEnabled}
              inverted={!gameState.hasSpool && pickupSpoolReady}
            />
            <Text
              style={[
                styles.spoolControlText,
                !gameState.hasSpool &&
                  pickupSpoolReady &&
                  styles.spoolControlTextInverted,
                !spoolButtonEnabled && styles.spoolControlTextDisabled,
              ]}
            >
              {gameState.hasSpool
                ? dropSpoolReady
                  ? 'ПОЛОЖИТЬ КАТУШКУ'
                  : 'ПОЛОЖИТЬ КАТУШКУ · НУЖНА СТОЙКА'
                : pickupSpoolReady
                  ? 'ВЗЯТЬ КАТУШКУ'
                  : gameState.spoolPos
                    ? `ВЗЯТЬ КАТУШКУ · НА СТОЙКЕ (${gameState.spoolPos.x}, ${gameState.spoolPos.y})`
                    : 'ВЗЯТЬ КАТУШКУ'}
            </Text>
          </Pressable>

          {gameState.hasPortalGun && (
            <View style={styles.portalButtonsRow}>
              <Pressable
                onPress={() => handleTogglePortalButton('ORANGE')}
                style={[
                  styles.portalBtn,
                  selectedPortalColor === 'ORANGE' && {
                    backgroundColor: SWISS_COLORS.orangePortal,
                    borderColor: SWISS_COLORS.ink,
                  },
                ]}
              >
                <View style={styles.portalBtnTopRow}>
                  <Svg width={22} height={16} viewBox="0 0 22 16">
                    <Ellipse
                      cx={11}
                      cy={8}
                      rx={8.5}
                      ry={5}
                      fill={
                        gameState.portals.orange
                          ? SWISS_COLORS.orangePortal
                          : 'none'
                      }
                      fillOpacity={gameState.portals.orange ? 0.25 : 0}
                      stroke={
                        selectedPortalColor === 'ORANGE'
                          ? SWISS_COLORS.white
                          : SWISS_COLORS.orangePortal
                      }
                      strokeWidth={2.8}
                    />
                  </Svg>
                  <Text
                    style={[
                      styles.portalBtnTitle,
                      selectedPortalColor === 'ORANGE' &&
                        styles.portalBtnTitleSelected,
                    ]}
                  >
                    ОРАНЖЕВЫЙ ПОРТАЛ
                  </Text>
                </View>
                <Text
                  style={[
                    styles.portalBtnStatus,
                    selectedPortalColor === 'ORANGE' &&
                      styles.portalBtnTitleSelected,
                  ]}
                >
                  {selectedPortalColor === 'ORANGE'
                    ? '● ВЫБРАН ДЛЯ ВЫСТРЕЛА'
                    : gameState.portals.orange
                      ? `УСТАНОВЛЕН (${gameState.portals.orange.x}, ${gameState.portals.orange.y})`
                      : 'НЕ УСТАНОВЛЕН'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleTogglePortalButton('BLUE')}
                style={[
                  styles.portalBtn,
                  selectedPortalColor === 'BLUE' && {
                    backgroundColor: SWISS_COLORS.bluePortal,
                    borderColor: SWISS_COLORS.ink,
                  },
                ]}
              >
                <View style={styles.portalBtnTopRow}>
                  <Svg width={22} height={16} viewBox="0 0 22 16">
                    <Ellipse
                      cx={11}
                      cy={8}
                      rx={8.5}
                      ry={5}
                      fill={
                        gameState.portals.blue
                          ? SWISS_COLORS.bluePortal
                          : 'none'
                      }
                      fillOpacity={gameState.portals.blue ? 0.25 : 0}
                      stroke={
                        selectedPortalColor === 'BLUE'
                          ? SWISS_COLORS.white
                          : SWISS_COLORS.bluePortal
                      }
                      strokeWidth={2.8}
                    />
                  </Svg>
                  <Text
                    style={[
                      styles.portalBtnTitle,
                      selectedPortalColor === 'BLUE' &&
                        styles.portalBtnTitleSelected,
                    ]}
                  >
                    СИНИЙ ПОРТАЛ
                  </Text>
                </View>
                <Text
                  style={[
                    styles.portalBtnStatus,
                    selectedPortalColor === 'BLUE' &&
                      styles.portalBtnTitleSelected,
                  ]}
                >
                  {selectedPortalColor === 'BLUE'
                    ? '● ВЫБРАН ДЛЯ ВЫСТРЕЛА'
                    : gameState.portals.blue
                      ? `УСТАНОВЛЕН (${gameState.portals.blue.x}, ${gameState.portals.blue.y})`
                      : 'НЕ УСТАНОВЛЕН'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      ) : (
        <View style={styles.bottomEditDeck}>
          <Text numberOfLines={1} style={styles.deckHintText}>
            {activeToolMeta.hint}
          </Text>

          <View style={styles.paletteGrid}>
            {EDITOR_TOOLS.map((tool) => {
              const isActive = activeEditorTool === tool.id;
              return (
                <Pressable
                  key={tool.id}
                  onPress={() => setActiveEditorTool(tool.id)}
                  style={[
                    styles.paletteBtn,
                    isActive && styles.paletteBtnActive,
                  ]}
                >
                  <ToolIcon tool={tool.id} active={isActive} />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.paletteBtnLabel,
                      isActive && styles.paletteBtnLabelActive,
                    ]}
                  >
                    {tool.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* Модальное окно настроек уровня */}
      <Modal
        visible={settingsModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setSettingsModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.settingsDialog}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>CABLIVERY · НАСТРОЙКИ</Text>
              <Pressable
                onPress={() => setSettingsModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.settingsBody}>
              <View style={styles.settingSection}>
                <Text style={styles.settingLabel}>
                  ШИРИНА СЕТКИ (COLS): {editorLevel.width}
                </Text>
                <View style={styles.axisChipRow}>
                  {ALL_AXIS_SIZES.map((col) => (
                    <Pressable
                      key={`col-${col}`}
                      onPress={() =>
                        handleChangeGridDimension(col, editorLevel.height)
                      }
                      style={[
                        styles.axisChip,
                        editorLevel.width === col && styles.axisChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.axisChipText,
                          editorLevel.width === col && styles.axisChipTextActive,
                        ]}
                      >
                        {col}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.settingSection}>
                <Text style={styles.settingLabel}>
                  ВЫСОТА СЕТКИ (ROWS): {editorLevel.height}
                </Text>
                <View style={styles.axisChipRow}>
                  {ALL_AXIS_SIZES.map((row) => (
                    <Pressable
                      key={`row-${row}`}
                      onPress={() =>
                        handleChangeGridDimension(editorLevel.width, row)
                      }
                      style={[
                        styles.axisChip,
                        editorLevel.height === row && styles.axisChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.axisChipText,
                          editorLevel.height === row &&
                            styles.axisChipTextActive,
                        ]}
                      >
                        {row}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.settingSection}>
                <Text style={styles.settingLabel}>
                  ПРИВЯЗКА ВЫХОДА К КАНАЛУ (EXIT CHANNEL):
                </Text>
                <Text style={styles.settingHint}>
                  Если выбран канал, EXIT откроется только при активном канале кнопки
                </Text>
                <View style={styles.axisChipRow}>
                  <Pressable
                    onPress={() => handleChangeExitChannel(null)}
                    style={[
                      styles.channelChip,
                      !editorLevel.exitChannel && styles.axisChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.axisChipText,
                        !editorLevel.exitChannel && styles.axisChipTextActive,
                      ]}
                    >
                      НЕТ
                    </Text>
                  </Pressable>

                  {ALL_SIGNAL_CHANNELS.map((ch) => {
                    const selected = editorLevel.exitChannel === ch;
                    return (
                      <Pressable
                        key={`exit-ch-${ch}`}
                        onPress={() => handleChangeExitChannel(ch)}
                        style={[
                          styles.channelChip,
                          selected && styles.axisChipActive,
                        ]}
                      >
                        <View
                          style={[
                            styles.channelColorDot,
                            { backgroundColor: CHANNEL_COLORS[ch] },
                          ]}
                        />
                        <Text
                          style={[
                            styles.axisChipText,
                            selected && styles.axisChipTextActive,
                          ]}
                        >
                          КАНАЛ {ch}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.settingSection}>
                <View style={styles.hardcoreRow}>
                  <View style={styles.hardcoreLabelCol}>
                    <Text style={styles.settingLabel}>
                      РЕЖИМ СМЕТЫ (HARDCORE)
                    </Text>
                    <Text style={styles.settingHint}>
                      Ограничивает метраж бухты оптоволокна в игре
                    </Text>
                  </View>

                  <View style={styles.modeSwitch}>
                    <Pressable
                      onPress={() => handleToggleHardcoreMode(false)}
                      style={[
                        styles.modeBtn,
                        !editorLevel.hardcoreMode && styles.modeBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modeBtnText,
                          !editorLevel.hardcoreMode && styles.modeBtnTextActive,
                        ]}
                      >
                        ВЫКЛ
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleToggleHardcoreMode(true)}
                      style={[
                        styles.modeBtn,
                        Boolean(editorLevel.hardcoreMode) &&
                          styles.modeBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modeBtnText,
                          Boolean(editorLevel.hardcoreMode) &&
                            styles.modeBtnTextActive,
                        ]}
                      >
                        ВКЛ
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>

              <View style={styles.settingSection}>
                <Text style={styles.settingLabel}>
                  ЛИМИТ МЕТРОВ БУХТЫ (MAX CABLE LENGTH):
                </Text>
                <View style={styles.cableInputRow}>
                  <Pressable
                    onPress={() => handleStepMaxCable(-1)}
                    style={styles.stepBtn}
                  >
                    <Text style={styles.stepBtnText}>−1</Text>
                  </Pressable>

                  <TextInput
                    value={maxCableDraft}
                    onChangeText={handleUpdateMaxCableDraft}
                    keyboardType="number-pad"
                    placeholder="Без лимита"
                    placeholderTextColor="#8C8C84"
                    style={styles.cableTextInput}
                  />

                  <Text style={styles.meterUnitText}>М</Text>

                  <Pressable
                    onPress={() => handleStepMaxCable(1)}
                    style={styles.stepBtn}
                  >
                    <Text style={styles.stepBtnText}>+1</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => handleStepMaxCable(5)}
                    style={styles.stepBtn}
                  >
                    <Text style={styles.stepBtnText}>+5</Text>
                  </Pressable>
                </View>
              </View>

              <Pressable
                onPress={() => setSettingsModalOpen(false)}
                style={styles.settingsDoneBtn}
              >
                <Text style={styles.settingsDoneText}>ГОТОВО</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Модальное окно «Cablivery · Мои уровни» */}
      <Modal
        visible={levelsModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setLevelsModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                CABLIVERY · МОИ УРОВНИ ({levels.length})
              </Text>
              <Pressable
                onPress={() => setLevelsModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            <View style={styles.newLevelBox}>
              <View style={styles.gridSizeRow}>
                <Text style={styles.gridSizeLabel}>СЕТКА:</Text>
                {NEW_LEVEL_PRESETS.map((sz) => (
                  <Pressable
                    key={sz}
                    onPress={() => setNewGridSize(sz)}
                    style={[
                      styles.sizeChip,
                      newGridSize === sz && styles.sizeChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.sizeChipText,
                        newGridSize === sz && styles.sizeChipTextActive,
                      ]}
                    >
                      {sz}×{sz}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.newButtonsRow}>
                <Pressable
                  onPress={handleCreateNewLevel}
                  style={({ pressed }) => [
                    styles.newLevelPrimaryBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.newLevelPrimaryText}>+ НОВЫЙ УРОВЕНЬ</Text>
                </Pressable>

                <Pressable
                  onPress={handleCreateStarterDemo}
                  style={({ pressed }) => [
                    styles.demoRestoreBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.demoRestoreText}>+ ДЕМО</Text>
                </Pressable>
              </View>
            </View>

            <FlatList
              data={levels}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.levelsListContent}
              renderItem={({ item }) => {
                const isCurrent = item.id === currentLevelId;
                const isRenaming = renamingId === item.id;

                return (
                  <View
                    style={[
                      styles.levelCard,
                      isCurrent && styles.levelCardCurrent,
                    ]}
                  >
                    <View style={styles.levelCardTop}>
                      <MiniLevelPreview level={item.data} size={54} />

                      <View style={styles.levelCardInfo}>
                        {isRenaming ? (
                          <View style={styles.renameRow}>
                            <TextInput
                              value={renameDraft}
                              onChangeText={setRenameDraft}
                              autoFocus
                              selectTextOnFocus
                              placeholder="Название уровня"
                              style={styles.renameInput}
                              onSubmitEditing={() => handleCommitRename(item)}
                            />
                            <Pressable
                              onPress={() => handleCommitRename(item)}
                              style={styles.renameSaveBtn}
                            >
                              <Text style={styles.renameSaveText}>OK</Text>
                            </Pressable>
                          </View>
                        ) : (
                          <View style={styles.levelCardTitleRow}>
                            <Text
                              numberOfLines={1}
                              style={styles.levelCardTitle}
                            >
                              {item.title}
                            </Text>
                            {isCurrent && (
                              <View style={styles.currentBadge}>
                                <Text style={styles.currentBadgeText}>
                                  ТЕКУЩИЙ
                                </Text>
                              </View>
                            )}
                          </View>
                        )}

                        <Text style={styles.levelCardMeta}>
                          {item.data.width}×{item.data.height} ·{' '}
                          {item.data.tiles.length} пл.
                          {(item.data.repeaters?.length ?? 0) > 0
                            ? ` · ${item.data.repeaters?.length} узл.`
                            : ''}
                          {item.data.hardcoreMode && item.data.maxCableLength
                            ? ` · ≤${item.data.maxCableLength}м`
                            : ''}{' '}
                          · изм. {formatShortDate(item.updatedAt)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.levelCardActions}>
                      <Pressable
                        onPress={() => handleSelectStoredLevel(item, 'PLAY')}
                        style={[styles.cardBtn, styles.cardBtnDark]}
                      >
                        <Text style={styles.cardBtnDarkText}>PLAY</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => handleSelectStoredLevel(item, 'EDIT')}
                        style={styles.cardBtn}
                      >
                        <Text style={styles.cardBtnText}>EDIT</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          setRenamingId(item.id);
                          setRenameDraft(item.title);
                        }}
                        style={styles.cardBtn}
                      >
                        <Text style={styles.cardBtnText}>ИМЯ</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => handleDuplicateStoredLevel(item.id)}
                        style={styles.cardBtn}
                      >
                        <Text style={styles.cardBtnText}>КОПИЯ</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => handleDeleteStoredLevel(item.id)}
                        style={[styles.cardBtn, styles.cardBtnDanger]}
                      >
                        <Text style={styles.cardBtnDangerText}>УДАЛ.</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Модальное окно импорта кода уровня CABLIVERY:... */}
      <Modal
        visible={importModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setImportModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.importDialog}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>CABLIVERY · ИМПОРТ</Text>
              <Pressable
                onPress={() => setImportModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.importLabel}>
              Вставьте код уровня (формат CABLIVERY:...):
            </Text>

            <TextInput
              value={importCodeText}
              onChangeText={(txt) => {
                setImportCodeText(txt);
                if (importError) setImportError(null);
              }}
              placeholder="CABLIVERY:eyJ2IjoxLC..."
              placeholderTextColor="#8C8C84"
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.importInput}
            />

            {importError && (
              <Text style={styles.importErrorText}>{importError}</Text>
            )}

            <View style={styles.importActionsRow}>
              <Pressable
                onPress={() => setImportModalOpen(false)}
                style={styles.importCancelBtn}
              >
                <Text style={styles.importCancelText}>ОТМЕНА</Text>
              </Pressable>

              <Pressable
                onPress={handleConfirmImport}
                style={styles.importSubmitBtn}
              >
                <Text style={styles.importSubmitText}>ЗАГРУЗИТЬ</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: SWISS_COLORS.paper,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    gap: 6,
  },
  brandAndModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandBadge: {
    paddingVertical: 6,
    paddingHorizontal: 7,
    backgroundColor: SWISS_COLORS.orangePortal,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
  },
  brandBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
    color: SWISS_COLORS.white,
  },
  modeSwitch: {
    flexDirection: 'row',
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  modeBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: SWISS_COLORS.white,
  },
  modeBtnActive: {
    backgroundColor: SWISS_COLORS.ink,
  },
  modeBtnText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: SWISS_COLORS.ink,
  },
  modeBtnTextActive: {
    color: SWISS_COLORS.white,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 7,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  headerBtnAccent: {
    backgroundColor: SWISS_COLORS.ink,
  },
  headerBtnText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: SWISS_COLORS.ink,
    textTransform: 'uppercase',
  },
  headerBtnAccentText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: SWISS_COLORS.white,
    textTransform: 'uppercase',
  },
  btnPressed: {
    opacity: 0.72,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    gap: 8,
  },
  levelMetaBlock: {
    flex: 1,
  },
  levelTitleText: {
    fontSize: 14,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.3,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 1,
  },
  levelSubMetaText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#575752',
    letterSpacing: 0.5,
  },
  cableMeterText: {
    fontSize: 10,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.5,
  },
  cableMeterLimitReached: {
    color: SWISS_COLORS.redTop,
  },
  repeaterMeterText: {
    fontSize: 10,
    fontWeight: '900',
    color: SWISS_COLORS.orangePortal,
    letterSpacing: 0.5,
  },
  repeaterMeterComplete: {
    color: SWISS_COLORS.greenTop,
  },
  playQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editSubActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderWidth: 1.8,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  smallActionBtn: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderWidth: 1.5,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  smallActionBtnDisabled: {
    borderColor: '#A8A8A0',
    backgroundColor: '#ECECE6',
  },
  smallActionText: {
    fontSize: 10,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.5,
  },
  smallActionTextDisabled: {
    color: '#999990',
  },
  toastBanner: {
    marginHorizontal: 14,
    marginTop: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: SWISS_COLORS.ink,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
  },
  toastBannerText: {
    color: SWISS_COLORS.white,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  boardWrapper: {
    flex: 1,
    position: 'relative',
  },
  outcomeCard: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
    backgroundColor: SWISS_COLORS.white,
    borderWidth: 2.5,
    borderColor: SWISS_COLORS.ink,
    padding: 12,
    gap: 10,
  },
  outcomeVictoryBorder: {
    borderLeftWidth: 8,
    borderLeftColor: SWISS_COLORS.greenTop,
  },
  outcomeDefeatBorder: {
    borderLeftWidth: 8,
    borderLeftColor: SWISS_COLORS.redTop,
  },
  outcomeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  outcomeTag: {
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  outcomeTagText: {
    color: SWISS_COLORS.white,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  outcomeTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
  },
  outcomeButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  outcomeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    alignItems: 'center',
  },
  outcomeBtnPrimary: {
    backgroundColor: SWISS_COLORS.ink,
  },
  outcomeBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
  },
  outcomeBtnPrimaryText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.white,
    letterSpacing: 0.6,
  },
  bottomPlayDeck: {
    paddingHorizontal: 14,
    paddingTop: 7,
    paddingBottom: 10,
    borderTopWidth: 2,
    borderTopColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    gap: 7,
  },
  deckHintText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#444440',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  deckHintWarning: {
    color: SWISS_COLORS.redTop,
    fontWeight: '900',
  },
  deckHintSuccess: {
    color: SWISS_COLORS.greenTop,
    fontWeight: '900',
  },
  spoolControlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  spoolPickupReadyBtn: {
    backgroundColor: SWISS_COLORS.ink,
  },
  spoolControlBtnDisabled: {
    borderColor: '#A8A8A0',
    backgroundColor: '#EAEAE4',
  },
  spoolControlText: {
    fontSize: 11,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
  },
  spoolControlTextInverted: {
    color: SWISS_COLORS.white,
  },
  spoolControlTextDisabled: {
    color: '#8E8E86',
  },
  portalButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  portalBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    gap: 3,
  },
  portalBtnTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  portalBtnTitle: {
    flex: 1,
    fontSize: 11,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.5,
  },
  portalBtnTitleSelected: {
    color: SWISS_COLORS.white,
  },
  portalBtnStatus: {
    fontSize: 10,
    fontWeight: '700',
    color: '#555550',
    letterSpacing: 0.3,
  },
  bottomEditDeck: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: 2,
    borderTopColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    gap: 8,
  },
  paletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    justifyContent: 'center',
  },
  paletteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    width: '23.8%',
    justifyContent: 'center',
  },
  paletteBtnActive: {
    backgroundColor: SWISS_COLORS.ink,
  },
  paletteBtnLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.1,
    flexShrink: 1,
  },
  paletteBtnLabelActive: {
    color: SWISS_COLORS.white,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 17, 17, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  modalSheet: {
    maxHeight: '86%',
    backgroundColor: SWISS_COLORS.paper,
    borderWidth: 2.5,
    borderColor: SWISS_COLORS.ink,
  },
  settingsDialog: {
    maxHeight: '84%',
    backgroundColor: SWISS_COLORS.paper,
    borderWidth: 2.5,
    borderColor: SWISS_COLORS.ink,
  },
  settingsBody: {
    padding: 14,
    gap: 14,
  },
  settingSection: {
    gap: 7,
  },
  settingLabel: {
    fontSize: 11,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
  },
  settingHint: {
    fontSize: 10,
    fontWeight: '600',
    color: '#5B5B55',
  },
  axisChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  axisChip: {
    minWidth: 36,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderWidth: 1.8,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    alignItems: 'center',
  },
  axisChipActive: {
    backgroundColor: SWISS_COLORS.ink,
  },
  channelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1.8,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  channelColorDot: {
    width: 10,
    height: 10,
    borderWidth: 1.4,
    borderColor: SWISS_COLORS.ink,
  },
  axisChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
  },
  axisChipTextActive: {
    color: SWISS_COLORS.white,
  },
  hardcoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  hardcoreLabelCol: {
    flex: 1,
    gap: 2,
  },
  cableInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1.8,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  stepBtnText: {
    fontSize: 12,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
  },
  cableTextInput: {
    flex: 1,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    paddingVertical: 6,
    paddingHorizontal: 10,
    fontSize: 14,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    textAlign: 'center',
  },
  meterUnitText: {
    fontSize: 12,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    marginHorizontal: 2,
  },
  settingsDoneBtn: {
    paddingVertical: 11,
    backgroundColor: SWISS_COLORS.ink,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
    marginTop: 4,
  },
  settingsDoneText: {
    color: SWISS_COLORS.white,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  modalTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.8,
  },
  modalCloseBtn: {
    width: 28,
    height: 28,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SWISS_COLORS.paper,
  },
  modalCloseText: {
    fontSize: 13,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
  },
  newLevelBox: {
    padding: 12,
    borderBottomWidth: 2,
    borderBottomColor: SWISS_COLORS.ink,
    gap: 8,
    backgroundColor: SWISS_COLORS.paper,
  },
  gridSizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gridSizeLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
    marginRight: 4,
  },
  sizeChip: {
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderWidth: 1.5,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  sizeChipActive: {
    backgroundColor: SWISS_COLORS.ink,
  },
  sizeChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
  },
  sizeChipTextActive: {
    color: SWISS_COLORS.white,
  },
  newButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  newLevelPrimaryBtn: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: SWISS_COLORS.ink,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
  },
  newLevelPrimaryText: {
    color: SWISS_COLORS.white,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  demoRestoreBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: SWISS_COLORS.white,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
  },
  demoRestoreText: {
    color: SWISS_COLORS.ink,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  levelsListContent: {
    padding: 12,
    gap: 10,
  },
  levelCard: {
    backgroundColor: SWISS_COLORS.white,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    padding: 10,
    gap: 9,
  },
  levelCardCurrent: {
    borderLeftWidth: 6,
    borderLeftColor: SWISS_COLORS.orangePortal,
  },
  levelCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  levelCardInfo: {
    flex: 1,
    gap: 4,
  },
  levelCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  levelCardTitle: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
  },
  currentBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    backgroundColor: SWISS_COLORS.ink,
  },
  currentBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: SWISS_COLORS.white,
    letterSpacing: 0.5,
  },
  levelCardMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5C5C56',
  },
  renameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  renameInput: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '700',
    color: SWISS_COLORS.ink,
  },
  renameSaveBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    backgroundColor: SWISS_COLORS.ink,
  },
  renameSaveText: {
    color: SWISS_COLORS.white,
    fontSize: 11,
    fontWeight: '800',
  },
  levelCardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  cardBtn: {
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderWidth: 1.5,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
  },
  cardBtnDark: {
    backgroundColor: SWISS_COLORS.ink,
  },
  cardBtnDanger: {
    borderColor: SWISS_COLORS.redTop,
    backgroundColor: SWISS_COLORS.white,
  },
  cardBtnText: {
    fontSize: 10,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.4,
  },
  cardBtnDarkText: {
    fontSize: 10,
    fontWeight: '800',
    color: SWISS_COLORS.white,
    letterSpacing: 0.4,
  },
  cardBtnDangerText: {
    fontSize: 10,
    fontWeight: '800',
    color: SWISS_COLORS.redTop,
    letterSpacing: 0.4,
  },
  importDialog: {
    backgroundColor: SWISS_COLORS.paper,
    borderWidth: 2.5,
    borderColor: SWISS_COLORS.ink,
  },
  importLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: SWISS_COLORS.ink,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
  },
  importInput: {
    marginHorizontal: 14,
    minHeight: 92,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    padding: 10,
    fontSize: 12,
    fontWeight: '600',
    color: SWISS_COLORS.ink,
    textAlignVertical: 'top',
  },
  importErrorText: {
    marginHorizontal: 14,
    marginTop: 8,
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.redTop,
  },
  importActionsRow: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
  },
  importCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    alignItems: 'center',
  },
  importCancelText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
  },
  importSubmitBtn: {
    flex: 1,
    paddingVertical: 10,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.ink,
    alignItems: 'center',
  },
  importSubmitText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.white,
    letterSpacing: 0.6,
  },
});
