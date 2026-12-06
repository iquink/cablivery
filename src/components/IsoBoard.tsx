import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Polyline,
  Rect,
} from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  BarrierEdge,
  BoxEntity,
  CableSegment,
  EdgeKey,
  EdgeState,
  EditorTool,
  GridDirection,
  GridPos,
  LevelData,
  MonsterEntity,
  PortalColor,
  PortalPair,
  PressurePlate,
  RepeaterNode,
  SignalChannel,
  StudioMode,
} from '../types/game';
import {
  areOrthogonalNeighbors,
  getActiveChannels,
  getEdgeState,
  getPressurePlateAt,
  hasCableJackAt,
  hasSpoolStandAt,
  hasTile,
  isBarrierOpen,
  isInBounds,
  isPressurePlatePressed,
  makeEdgeKey,
  parseEdgeKey,
  posKey,
  samePos,
} from '../core/engine';

export const SWISS_COLORS = {
  paper: '#F4F4F0',
  white: '#FFFFFF',
  ink: '#111111',
  subtleSide: '#E7E7E0',
  greenTop: '#2E8B57',
  greenLeft: '#27774A',
  greenRight: '#1E5E3A',
  redTop: '#D9381E',
  redLeft: '#BD2F18',
  redRight: '#982411',
  wallTop: '#B8BFC7',
  wallLeft: '#959DA6',
  wallRight: '#7A828C',
  crateTop: '#E0A458',
  crateLeft: '#C4863D',
  crateRight: '#A66D2B',
  crateBrace: '#5C3A14',
  orangePortal: '#FF5500',
  bluePortal: '#0066FF',
  monsterEye: '#FF331F',
  ghostStroke: '#9E9E96',
  lockedStroke: '#8A8A82',
  lockedFill: '#EAEAE2',
} as const;

export const CHANNEL_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#FFB800',
  B: '#00A3FF',
  C: '#B833FF',
};

const CHANNEL_SIDE_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#C99000',
  B: '#007CC4',
  C: '#8B20C9',
};

const CHANNEL_LEFT_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#E5A400',
  B: '#008CE0',
  C: '#9D28DF',
};

const CHANNEL_RIGHT_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#C48B00',
  B: '#0073B8',
  C: '#801BB8',
};

const TILE_RATIO = 0.72;
const BRIDGE_HALF_WIDTH = 0.23;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 1.25;
const CAMERA_FOLLOW_DURATION_MS = 250;
const MECHANISM_ANIM_DURATION_MS = 165;
const CAMERA_SAFE_PAD_X = 18;
const CAMERA_SAFE_PAD_Y = 22;

export interface IsoBoardProps {
  readonly mode: StudioMode;
  readonly levelKey?: string;
  readonly editOriginShift?: GridPos;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly GridPos[];
  readonly edges: readonly EdgeKey[];
  readonly barriers?: readonly BarrierEdge[];
  readonly spoolStands?: readonly GridPos[];
  readonly pressurePlates?: readonly PressurePlate[];
  readonly playerStart?: GridPos | null;
  readonly playerPos: GridPos | null;
  readonly exitPos: GridPos | null;
  readonly exitChannel?: SignalChannel | null;
  readonly boxes: readonly BoxEntity[];
  readonly monsters: readonly MonsterEntity[];
  readonly repeaters?: readonly RepeaterNode[];
  readonly portals: PortalPair;
  readonly hasPortalGun?: boolean;
  readonly portalGunPos?: GridPos | null;
  readonly hasSpool?: boolean;
  readonly spoolPos?: GridPos | null;
  readonly cablePath?: readonly CableSegment[];
  readonly cableJacks?: readonly GridPos[];
  readonly selectedPortalColor: PortalColor | null;
  readonly validPortalTargets: readonly GridPos[];
  readonly activeEditorTool: EditorTool;
  readonly onSwipeDirection?: (direction: GridDirection) => void;
  readonly onTapCell?: (pos: GridPos) => void;
  readonly onLongPressCell?: (pos: GridPos) => void;
  readonly onToggleEdge?: (a: GridPos, b: GridPos) => void;
}

interface DioramaBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly worldW: number;
  readonly worldH: number;
  readonly centerX: number;
  readonly centerY: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function gridToWorld(
  fx: number,
  fy: number,
  stepX: number,
): { wx: number; wy: number } {
  const stepY = stepX * 0.5;
  return {
    wx: (fx - fy) * stepX,
    wy: (fx + fy) * stepY,
  };
}

export function worldToGrid(
  wx: number,
  wy: number,
  stepX: number,
): { fx: number; fy: number } {
  const stepY = stepX * 0.5;
  const dx = wx / stepX;
  const dy = wy / stepY;
  return {
    fx: 0.5 * (dx + dy),
    fy: 0.5 * (dy - dx),
  };
}

/**
 * Чистое обратное преобразование экранных координат тапа (sx, sy)
 * в дробные координаты изометрической сетки (fx, fy) с учётом текущего масштаба (zoom)
 * и положения камеры (camWorldX, camWorldY).
 */
export function screenPointToIsoGrid(
  sx: number,
  sy: number,
  viewportW: number,
  viewportH: number,
  camWorldX: number,
  camWorldY: number,
  zoom: number,
  baseStepX: number,
): { fx: number; fy: number } {
  const tx = viewportW * 0.5 - camWorldX * zoom;
  const ty = viewportH * 0.5 - camWorldY * zoom;
  const wx = (sx - tx) / zoom;
  const wy = (sy - ty) / zoom;
  return worldToGrid(wx, wy, baseStepX);
}

function pointsAttr(pts: readonly [number, number][]): string {
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

function diamondPoints(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
): [number, number][] {
  return [
    [cx, cy - hh],
    [cx + hw, cy],
    [cx, cy + hh],
    [cx - hw, cy],
  ];
}

function computeDioramaWorldBounds(
  mode: StudioMode,
  tiles: readonly GridPos[],
  gridW: number,
  gridH: number,
  stepX: number,
): DioramaBounds {
  const stepY = stepX * 0.5;
  const hw = stepX * TILE_RATIO;
  const hh = stepY * TILE_RATIO;
  const slabDepth = Math.max(4.5, hh * 0.3);
  const topAllowance = hh + stepX * 0.24;
  const bottomAllowance = hh + slabDepth;

  const sampleCells: GridPos[] =
    mode === 'PLAY' && tiles.length > 0
      ? [...tiles]
      : [
          { x: 0, y: 0 },
          { x: Math.max(0, gridW - 1), y: 0 },
          { x: 0, y: Math.max(0, gridH - 1) },
          { x: Math.max(0, gridW - 1), y: Math.max(0, gridH - 1) },
        ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const cell of sampleCells) {
    const { wx, wy } = gridToWorld(cell.x, cell.y, stepX);
    if (wx - hw < minX) minX = wx - hw;
    if (wx + hw > maxX) maxX = wx + hw;
    if (wy - topAllowance < minY) minY = wy - topAllowance;
    if (wy + bottomAllowance > maxY) maxY = wy + bottomAllowance;
  }

  if (!Number.isFinite(minX)) {
    minX = -hw;
    maxX = hw;
    minY = -topAllowance;
    maxY = bottomAllowance;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    worldW: maxX - minX,
    worldH: maxY - minY,
    centerX: (minX + maxX) * 0.5,
    centerY: (minY + maxY) * 0.5,
  };
}

function renderChannelGlyph(
  cx: number,
  cy: number,
  halfSize: number,
  channel: SignalChannel,
  strokeColor: string,
  strokeWidth = 1.4,
): React.ReactElement {
  const w = halfSize * 0.78;
  const h = halfSize;
  if (channel === 'A') {
    const d = `M ${(cx - w).toFixed(2)} ${(cy + h).toFixed(2)} L ${cx.toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx + w).toFixed(2)} ${(cy + h).toFixed(2)} M ${(cx - w * 0.58).toFixed(2)} ${(cy + h * 0.28).toFixed(2)} L ${(cx + w * 0.58).toFixed(2)} ${(cy + h * 0.28).toFixed(2)}`;
    return (
      <Path
        d={d}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  if (channel === 'B') {
    const d = `M ${(cx - w * 0.75).toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx + w * 0.35).toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx + w * 0.72).toFixed(2)} ${(cy - h * 0.52).toFixed(2)} L ${(cx + w * 0.35).toFixed(2)} ${cy.toFixed(2)} L ${(cx - w * 0.75).toFixed(2)} ${cy.toFixed(2)} M ${(cx + w * 0.35).toFixed(2)} ${cy.toFixed(2)} L ${(cx + w * 0.78).toFixed(2)} ${(cy + h * 0.52).toFixed(2)} L ${(cx + w * 0.35).toFixed(2)} ${(cy + h).toFixed(2)} L ${(cx - w * 0.75).toFixed(2)} ${(cy + h).toFixed(2)} Z`;
    return (
      <Path
        d={d}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  const d = `M ${(cx + w * 0.72).toFixed(2)} ${(cy - h * 0.65).toFixed(2)} L ${(cx + w * 0.28).toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx - w * 0.42).toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx - w * 0.78).toFixed(2)} ${(cy - h * 0.45).toFixed(2)} L ${(cx - w * 0.78).toFixed(2)} ${(cy + h * 0.45).toFixed(2)} L ${(cx - w * 0.42).toFixed(2)} ${(cy + h).toFixed(2)} L ${(cx + w * 0.28).toFixed(2)} ${(cy + h).toFixed(2)} L ${(cx + w * 0.72).toFixed(2)} ${(cy + h * 0.65).toFixed(2)}`;
  return (
    <Path
      d={d}
      fill="none"
      stroke={strokeColor}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

type GroundRenderItem =
  | {
      readonly kind: 'TILE';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
    }
  | {
      readonly kind: 'BRIDGE';
      readonly depth: number;
      readonly tie: number;
      readonly a: GridPos;
      readonly b: GridPos;
      readonly axis: 'X' | 'Y';
      readonly edgeKey: EdgeKey;
      readonly barrierChannel: SignalChannel | null;
    };

interface WallSubBlock {
  readonly key: string;
  readonly iu: number;
  readonly iv: number;
  readonly fx0: number;
  readonly fx1: number;
  readonly fy0: number;
  readonly fy1: number;
  readonly hasNegX: boolean;
  readonly hasPosX: boolean;
  readonly hasNegY: boolean;
  readonly hasPosY: boolean;
  readonly diagNegXPosY: boolean;
  readonly diagPosXNegY: boolean;
  readonly diagPosXPosY: boolean;
}

type ElevatedRenderItem =
  | {
      readonly kind: 'BARRIER_WALL';
      readonly depth: number;
      readonly tie: number;
      readonly a: GridPos;
      readonly b: GridPos;
      readonly axis: 'X' | 'Y';
      readonly edgeKey: EdgeKey;
      readonly channel: SignalChannel;
      readonly openProgress: number;
    }
  | {
      readonly kind: 'WALL_BLOCK';
      readonly depth: number;
      readonly tie: number;
      readonly block: WallSubBlock;
    }
  | {
      readonly kind: 'SPOOL_STAND';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
      readonly hasMountedSpool: boolean;
    }
  | {
      readonly kind: 'PORTAL_GUN';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
    }
  | {
      readonly kind: 'SPOOL';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
      readonly besidePlayer: boolean;
    }
  | {
      readonly kind: 'PLAYER';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
    }
  | {
      readonly kind: 'CRATE';
      readonly depth: number;
      readonly tie: number;
      readonly box: BoxEntity;
    }
  | {
      readonly kind: 'MONSTER';
      readonly depth: number;
      readonly tie: number;
      readonly monster: MonsterEntity;
    };

const DEFAULT_ORIGIN_SHIFT: GridPos = { x: 0, y: 0 };

export const IsoBoard: React.FC<IsoBoardProps> = ({
  mode,
  levelKey = 'default',
  editOriginShift = DEFAULT_ORIGIN_SHIFT,
  width,
  height,
  tiles,
  edges,
  barriers = [],
  spoolStands = [],
  pressurePlates = [],
  playerStart = null,
  playerPos,
  exitPos,
  exitChannel = null,
  boxes,
  monsters,
  repeaters = [],
  portals,
  hasPortalGun = false,
  portalGunPos = null,
  hasSpool = true,
  spoolPos = null,
  cablePath = [],
  cableJacks = [],
  selectedPortalColor,
  validPortalTargets,
  activeEditorTool,
  onSwipeDirection,
  onTapCell,
  onLongPressCell,
  onToggleEdge,
}) => {
  const [boardSize, setBoardSize] = useState<{ w: number; h: number }>({
    w: 380,
    h: 440,
  });
  const [selectedEdgeStart, setSelectedEdgeStart] = useState<GridPos | null>(
    null,
  );

  const baseStepX = useMemo(
    () => clamp(boardSize.w * 0.108, 40, 58),
    [boardSize.w],
  );
  const baseStepY = baseStepX * 0.5;

  const dioramaBounds = useMemo(
    () => computeDioramaWorldBounds(mode, tiles, width, height, baseStepX),
    [mode, tiles, width, height, baseStepX],
  );

  const computePlayerFocusWorld = useCallback(
    (pos: GridPos, stepX: number) => {
      const { wx, wy } = gridToWorld(pos.x, pos.y, stepX);
      return { x: wx, y: wy - stepX * 0.2 };
    },
    [],
  );

  const clampCameraForPlay = useCallback(
    (
      desiredX: number,
      desiredY: number,
      curZoom: number,
      bounds: DioramaBounds,
      viewW: number,
      viewH: number,
    ): { x: number; y: number; fitsEntirely: boolean } => {
      const availW = Math.max(40, viewW - CAMERA_SAFE_PAD_X * 2);
      const availH = Math.max(40, viewH - CAMERA_SAFE_PAD_Y * 2);

      const fitsX = bounds.worldW * curZoom <= availW;
      const fitsY = bounds.worldH * curZoom <= availH;

      let x: number;
      if (fitsX) {
        x = bounds.centerX;
      } else {
        const halfSpanX = (availW * 0.5) / curZoom;
        const minCamX = bounds.minX + halfSpanX;
        const maxCamX = bounds.maxX - halfSpanX;
        x =
          minCamX >= maxCamX
            ? bounds.centerX
            : clamp(desiredX, minCamX, maxCamX);
      }

      let y: number;
      if (fitsY) {
        y = bounds.centerY;
      } else {
        const halfSpanY = (availH * 0.5) / curZoom;
        const minCamY = bounds.minY + halfSpanY;
        const maxCamY = bounds.maxY - halfSpanY;
        y =
          minCamY >= maxCamY
            ? bounds.centerY
            : clamp(desiredY, minCamY, maxCamY);
      }

      return { x, y, fitsEntirely: fitsX && fitsY };
    },
    [],
  );

  const [zoom, setZoom] = useState<number>(1);
  const [camWorld, setCamWorld] = useState<{ x: number; y: number }>(() => {
    const initStepX = clamp(380 * 0.108, 40, 58);
    const initBounds = computeDioramaWorldBounds(
      mode,
      tiles,
      width,
      height,
      initStepX,
    );
    if (mode === 'PLAY' && playerPos) {
      const focus = {
        x: (playerPos.x - playerPos.y) * initStepX,
        y: (playerPos.x + playerPos.y) * initStepX * 0.5 - initStepX * 0.2,
      };
      const availW = 380 - CAMERA_SAFE_PAD_X * 2;
      const availH = 440 - CAMERA_SAFE_PAD_Y * 2;
      if (initBounds.worldW <= availW && initBounds.worldH <= availH) {
        return { x: initBounds.centerX, y: initBounds.centerY };
      }
      const minCamX = initBounds.minX + availW * 0.5;
      const maxCamX = initBounds.maxX - availW * 0.5;
      const minCamY = initBounds.minY + availH * 0.5;
      const maxCamY = initBounds.maxY - availH * 0.5;
      return {
        x:
          minCamX >= maxCamX
            ? initBounds.centerX
            : clamp(focus.x, minCamX, maxCamX),
        y:
          minCamY >= maxCamY
            ? initBounds.centerY
            : clamp(focus.y, minCamY, maxCamY),
      };
    }
    return { x: initBounds.centerX, y: initBounds.centerY };
  });

  // Бесшовная компенсация сдвига координат при авторасширении сетки влево/вверх в режиме EDIT,
  // чтобы существующая постройка оставалась неподвижной под пальцем без однокадрового скачка
  const [syncedOrigin, setSyncedOrigin] = useState<{
    levelKey: string;
    x: number;
    y: number;
  }>({
    levelKey,
    x: editOriginShift.x,
    y: editOriginShift.y,
  });

  if (
    syncedOrigin.levelKey !== levelKey ||
    syncedOrigin.x !== editOriginShift.x ||
    syncedOrigin.y !== editOriginShift.y
  ) {
    const sameLevel = syncedOrigin.levelKey === levelKey;
    const dx = sameLevel ? editOriginShift.x - syncedOrigin.x : 0;
    const dy = sameLevel ? editOriginShift.y - syncedOrigin.y : 0;
    setSyncedOrigin({
      levelKey,
      x: editOriginShift.x,
      y: editOriginShift.y,
    });
    if (mode === 'EDIT' && (dx !== 0 || dy !== 0)) {
      const deltaWorld = gridToWorld(dx, dy, baseStepX);
      setCamWorld((prev) => ({
        x: prev.x + deltaWorld.wx,
        y: prev.y + deltaWorld.wy,
      }));
    }
  }

  // Живые ссылки для точного обратного преобразования тапов и жестов без устаревших замыканий
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const camWorldRef = useRef(camWorld);
  camWorldRef.current = camWorld;
  const viewportRef = useRef({
    w: boardSize.w,
    h: boardSize.h,
    baseStepX,
    dioramaBounds,
  });
  viewportRef.current = {
    w: boardSize.w,
    h: boardSize.h,
    baseStepX,
    dioramaBounds,
  };

  const animFrameRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const panStartCamRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isMultiTouchingRef = useRef<boolean>(false);
  const lastMultiTouchTsRef = useRef<number>(0);
  const prevModeRef = useRef<StudioMode>(mode);
  const prevEditFitKeyRef = useRef<string | null>(null);

  const cancelCameraAnimation = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  const animateCameraTo = useCallback(
    (targetX: number, targetY: number, immediate = false) => {
      cancelCameraAnimation();
      const fromX = camWorldRef.current.x;
      const fromY = camWorldRef.current.y;
      const dist = Math.hypot(targetX - fromX, targetY - fromY);

      if (immediate || dist < 0.75) {
        const next = { x: targetX, y: targetY };
        camWorldRef.current = next;
        setCamWorld(next);
        return;
      }

      const startTs = Date.now();
      const tick = () => {
        const elapsed = Date.now() - startTs;
        const t = clamp(elapsed / CAMERA_FOLLOW_DURATION_MS, 0, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        const next = {
          x: fromX + (targetX - fromX) * eased,
          y: fromY + (targetY - fromY) * eased,
        };
        camWorldRef.current = next;
        setCamWorld(next);

        if (t < 1) {
          animFrameRef.current = requestAnimationFrame(tick);
        } else {
          animFrameRef.current = null;
        }
      };

      animFrameRef.current = requestAnimationFrame(tick);
    },
    [cancelCameraAnimation],
  );

  useEffect(() => () => cancelCameraAnimation(), [cancelCameraAnimation]);

  const playerX = playerPos?.x ?? null;
  const playerY = playerPos?.y ?? null;

  // Переключение режима EDIT <-> PLAY и пересчёт границ диорамы / рабочей области
  useEffect(() => {
    const modeJustSwitchedToPlay =
      prevModeRef.current !== 'PLAY' && mode === 'PLAY';
    const modeJustSwitchedToEdit =
      prevModeRef.current !== 'EDIT' && mode === 'EDIT';
    prevModeRef.current = mode;

    if (mode === 'EDIT') {
      const fitKey = `${levelKey}:${Math.round(boardSize.w)}x${Math.round(boardSize.h)}`;
      if (!modeJustSwitchedToEdit && prevEditFitKeyRef.current === fitKey) {
        // Не сбрасываем камеру при обычной установке/удалении плиток и авторасширении краёв
        return;
      }
      prevEditFitKeyRef.current = fitKey;

      const availW = Math.max(40, boardSize.w - CAMERA_SAFE_PAD_X * 2);
      const availH = Math.max(40, boardSize.h - CAMERA_SAFE_PAD_Y * 2);
      const fitScaleX = availW / Math.max(1, dioramaBounds.worldW);
      const fitScaleY = availH / Math.max(1, dioramaBounds.worldH);
      const fitZoom = clamp(Math.min(fitScaleX, fitScaleY), MIN_ZOOM, 1.0);
      zoomRef.current = fitZoom;
      setZoom(fitZoom);
      animateCameraTo(dioramaBounds.centerX, dioramaBounds.centerY, true);
      return;
    }

    // В режиме PLAY: при входе из EDIT сбрасываем масштаб к 1.0,
    // а при изменении габаритов уровня или экрана центрируем либо зажимаем камеру
    const targetZoom = modeJustSwitchedToPlay ? 1 : zoomRef.current;
    if (modeJustSwitchedToPlay && zoomRef.current !== 1) {
      zoomRef.current = 1;
      setZoom(1);
    }

    const desiredFocus =
      playerX !== null && playerY !== null
        ? computePlayerFocusWorld({ x: playerX, y: playerY }, baseStepX)
        : { x: dioramaBounds.centerX, y: dioramaBounds.centerY };

    const clamped = clampCameraForPlay(
      desiredFocus.x,
      desiredFocus.y,
      targetZoom,
      dioramaBounds,
      boardSize.w,
      boardSize.h,
    );

    animateCameraTo(clamped.x, clamped.y, !modeJustSwitchedToPlay);
    // Намеренно не включаем playerX / playerY в этот эффект — шаг игрока обрабатывается ниже
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mode,
    levelKey,
    dioramaBounds,
    boardSize.w,
    boardSize.h,
    baseStepX,
    clampCameraForPlay,
    computePlayerFocusWorld,
    animateCameraTo,
  ]);

  // Автоследование за игроком в режиме PLAY:
  // ОТКЛЮЧЕНО, если весь уровень помещается в рабочую область (камера строго по центру уровня);
  // ВКЛЮЧЕНО с clamp границ, если уровень превышает рабочую область по ширине или высоте.
  useEffect(() => {
    if (mode !== 'PLAY' || playerX === null || playerY === null) {
      return;
    }

    const curZoom = zoomRef.current;
    const rawFocus = computePlayerFocusWorld(
      { x: playerX, y: playerY },
      baseStepX,
    );
    const clamped = clampCameraForPlay(
      rawFocus.x,
      rawFocus.y,
      curZoom,
      dioramaBounds,
      boardSize.w,
      boardSize.h,
    );

    if (clamped.fitsEntirely) {
      // Уровень целиком помещается — фиксируем строго по геометрическому центру без рывков за игроком
      const drift = Math.hypot(
        camWorldRef.current.x - dioramaBounds.centerX,
        camWorldRef.current.y - dioramaBounds.centerY,
      );
      if (drift > 0.75) {
        animateCameraTo(dioramaBounds.centerX, dioramaBounds.centerY, true);
      }
      return;
    }

    animateCameraTo(clamped.x, clamped.y);
  }, [
    mode,
    playerX,
    playerY,
    baseStepX,
    dioramaBounds,
    boardSize.w,
    boardSize.h,
    computePlayerFocusWorld,
    clampCameraForPlay,
    animateCameraTo,
  ]);

  const handleResetCamera = useCallback(() => {
    if (mode === 'PLAY') {
      zoomRef.current = 1;
      setZoom(1);
      const focus = playerPos
        ? computePlayerFocusWorld(playerPos, baseStepX)
        : { x: dioramaBounds.centerX, y: dioramaBounds.centerY };
      const clamped = clampCameraForPlay(
        focus.x,
        focus.y,
        1,
        dioramaBounds,
        boardSize.w,
        boardSize.h,
      );
      animateCameraTo(clamped.x, clamped.y);
    } else {
      const availW = Math.max(40, boardSize.w - CAMERA_SAFE_PAD_X * 2);
      const availH = Math.max(40, boardSize.h - CAMERA_SAFE_PAD_Y * 2);
      const fitZoom = clamp(
        Math.min(
          availW / Math.max(1, dioramaBounds.worldW),
          availH / Math.max(1, dioramaBounds.worldH),
        ),
        MIN_ZOOM,
        1.0,
      );
      zoomRef.current = fitZoom;
      setZoom(fitZoom);
      animateCameraTo(dioramaBounds.centerX, dioramaBounds.centerY);
    }
  }, [
    mode,
    playerPos,
    baseStepX,
    dioramaBounds,
    boardSize.w,
    boardSize.h,
    computePlayerFocusWorld,
    clampCameraForPlay,
    animateCameraTo,
  ]);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const { width: lw, height: lh } = e.nativeEvent.layout;
    if (lw > 0 && lh > 0) {
      setBoardSize((prev) =>
        Math.abs(prev.w - lw) < 1 && Math.abs(prev.h - lh) < 1
          ? prev
          : { w: lw, h: lh },
      );
    }
  }, []);

  const translateX = boardSize.w * 0.5 - camWorld.x * zoom;
  const translateY = boardSize.h * 0.5 - camWorld.y * zoom;

  const screenToGridCoords = useCallback((sx: number, sy: number) => {
    const { w, h, baseStepX: stepX } = viewportRef.current;
    const curZoom = zoomRef.current;
    const curCam = camWorldRef.current;
    return screenPointToIsoGrid(
      sx,
      sy,
      w,
      h,
      curCam.x,
      curCam.y,
      curZoom,
      stepX,
    );
  }, []);

  // Вычисление активных каналов кнопок и целевых значений анимации кнопок/заграждений
  const activeChannels = useMemo(
    () =>
      mode === 'PLAY'
        ? getActiveChannels(pressurePlates, playerPos, boxes, monsters)
        : { A: false, B: false, C: false },
    [mode, pressurePlates, playerPos, boxes, monsters],
  );

  const adjacentTilePairs = useMemo(() => {
    const pairs: {
      a: GridPos;
      b: GridPos;
      axis: 'X' | 'Y';
      edgeState: EdgeState;
      key: EdgeKey;
    }[] = [];

    for (const t of tiles) {
      const right: GridPos = { x: t.x + 1, y: t.y };
      if (hasTile(tiles, right)) {
        pairs.push({
          a: t,
          b: right,
          axis: 'X',
          edgeState: getEdgeState(edges, barriers, t, right),
          key: makeEdgeKey(t, right),
        });
      }
      const down: GridPos = { x: t.x, y: t.y + 1 };
      if (hasTile(tiles, down)) {
        pairs.push({
          a: t,
          b: down,
          axis: 'Y',
          edgeState: getEdgeState(edges, barriers, t, down),
          key: makeEdgeKey(t, down),
        });
      }
    }
    return pairs;
  }, [tiles, edges, barriers]);

  const mechanismTargets = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const plate of pressurePlates) {
      const k = `plate:${posKey(plate.pos)}`;
      const pressed =
        mode === 'PLAY' &&
        isPressurePlatePressed(plate.pos, playerPos, boxes, monsters);
      map[k] = pressed ? 1 : 0;
    }
    for (const pair of adjacentTilePairs) {
      if (pair.edgeState.kind === 'BARRIER') {
        const k = `barrier:${pair.key}`;
        const open =
          mode === 'PLAY' &&
          isBarrierOpen(
            pair.edgeState.channel,
            pair.a,
            pair.b,
            pressurePlates,
            playerPos,
            boxes,
            monsters,
            cablePath,
          );
        map[k] = open ? 1 : 0;
      }
    }
    return map;
  }, [
    mode,
    pressurePlates,
    adjacentTilePairs,
    playerPos,
    boxes,
    monsters,
    cablePath,
  ]);

  const [mechanismAnim, setMechanismAnim] = useState<Record<string, number>>(
    () => mechanismTargets,
  );
  const mechanismAnimRef = useRef<Record<string, number>>(mechanismAnim);
  mechanismAnimRef.current = mechanismAnim;

  useEffect(() => {
    const fromSnapshot = { ...mechanismAnimRef.current };
    let needsAnim = false;
    const nextImmediate: Record<string, number> = {};

    for (const [k, targetVal] of Object.entries(mechanismTargets)) {
      const curVal = fromSnapshot[k];
      if (curVal === undefined) {
        nextImmediate[k] = targetVal;
      } else {
        nextImmediate[k] = curVal;
        if (Math.abs(curVal - targetVal) > 0.01) {
          needsAnim = true;
        }
      }
    }

    if (!needsAnim) {
      mechanismAnimRef.current = mechanismTargets;
      setMechanismAnim(mechanismTargets);
      return;
    }

    let rafId: number | null = null;
    const startTs = Date.now();

    const stepAnim = () => {
      const elapsed = Date.now() - startTs;
      const t = clamp(elapsed / MECHANISM_ANIM_DURATION_MS, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const frameValues: Record<string, number> = {};

      for (const [k, targetVal] of Object.entries(mechanismTargets)) {
        const startVal = nextImmediate[k] ?? targetVal;
        frameValues[k] = startVal + (targetVal - startVal) * eased;
      }

      mechanismAnimRef.current = frameValues;
      setMechanismAnim(frameValues);

      if (t < 1) {
        rafId = requestAnimationFrame(stepAnim);
      }
    };

    rafId = requestAnimationFrame(stepAnim);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [mechanismTargets]);

  const groundItems = useMemo<GroundRenderItem[]>(() => {
    const items: GroundRenderItem[] = [];

    for (const t of tiles) {
      items.push({
        kind: 'TILE',
        depth: t.x + t.y,
        tie: t.x,
        pos: t,
      });
    }

    for (const pair of adjacentTilePairs) {
      if (pair.edgeState.kind !== 'NONE') {
        items.push({
          kind: 'BRIDGE',
          depth: pair.a.x + pair.a.y + 0.5,
          tie: pair.a.x + (pair.axis === 'X' ? 0.25 : -0.25),
          a: pair.a,
          b: pair.b,
          axis: pair.axis,
          edgeKey: pair.key,
          barrierChannel:
            pair.edgeState.kind === 'BARRIER' ? pair.edgeState.channel : null,
        });
      }
    }

    items.sort((lhs, rhs) =>
      lhs.depth !== rhs.depth ? lhs.depth - rhs.depth : lhs.tie - rhs.tie,
    );
    return items;
  }, [tiles, adjacentTilePairs]);

  const cabledNodePositions = useMemo<GridPos[]>(() => {
    const seen = new Set<string>();
    const nodes: GridPos[] = [];
    for (const seg of cablePath) {
      const k1 = `${seg.from.x},${seg.from.y}`;
      if (!seen.has(k1)) {
        seen.add(k1);
        nodes.push(seg.from);
      }
      const k2 = `${seg.to.x},${seg.to.y}`;
      if (!seen.has(k2)) {
        seen.add(k2);
        nodes.push(seg.to);
      }
    }
    return nodes;
  }, [cablePath]);

  const sortedRepeaters = useMemo(
    () =>
      repeaters
        .filter((r) => hasTile(tiles, r.pos))
        .slice()
        .sort((a, b) =>
          a.pos.x + a.pos.y !== b.pos.x + b.pos.y
            ? a.pos.x + a.pos.y - (b.pos.x + b.pos.y)
            : a.pos.x - b.pos.x,
        ),
    [repeaters, tiles],
  );

  const sortedPressurePlates = useMemo(
    () =>
      pressurePlates
        .filter((p) => hasTile(tiles, p.pos))
        .slice()
        .sort((a, b) =>
          a.pos.x + a.pos.y !== b.pos.x + b.pos.y
            ? a.pos.x + a.pos.y - (b.pos.x + b.pos.y)
            : a.pos.x - b.pos.x,
        ),
    [pressurePlates, tiles],
  );

  const isExitLocked = useMemo(() => {
    if (mode !== 'PLAY') return false;
    if (repeaters.some((r) => !r.isConnected)) return true;
    if (exitChannel && !activeChannels[exitChannel]) return true;
    return false;
  }, [mode, repeaters, exitChannel, activeChannels]);

  const elevatedItems = useMemo<ElevatedRenderItem[]>(() => {
    const items: ElevatedRenderItem[] = [];

    for (const pair of adjacentTilePairs) {
      if (pair.edgeState.kind === 'BARRIER') {
        const k = `barrier:${pair.key}`;
        const openProgress = mechanismAnim[k] ?? mechanismTargets[k] ?? 0;
        if (openProgress < 0.98) {
          items.push({
            kind: 'BARRIER_WALL',
            depth: pair.a.x + pair.a.y + 0.5,
            tie: pair.a.x + (pair.axis === 'X' ? 0.26 : -0.24),
            a: pair.a,
            b: pair.b,
            axis: pair.axis,
            edgeKey: pair.key,
            channel: pair.edgeState.channel,
            openProgress,
          });
        }
      }
    }

    for (const standPos of spoolStands) {
      if (hasTile(tiles, standPos)) {
        const hasMountedSpool =
          mode === 'PLAY' && !hasSpool && samePos(spoolPos, standPos);
        items.push({
          kind: 'SPOOL_STAND',
          depth: standPos.x + standPos.y,
          tie: standPos.x + 0.006,
          pos: standPos,
          hasMountedSpool,
        });
      }
    }

    const showGunOnFloor =
      portalGunPos !== null &&
      hasTile(tiles, portalGunPos) &&
      (mode === 'EDIT' || !hasPortalGun);

    if (showGunOnFloor && portalGunPos) {
      items.push({
        kind: 'PORTAL_GUN',
        depth: portalGunPos.x + portalGunPos.y,
        tie: portalGunPos.x + 0.015,
        pos: portalGunPos,
      });
    }

    // Резервная отрисовка катушки на полу только если на клетке нет монтажной стойки
    if (
      mode === 'PLAY' &&
      !hasSpool &&
      spoolPos &&
      hasTile(tiles, spoolPos) &&
      !hasSpoolStandAt(spoolStands, spoolPos)
    ) {
      const besidePlayer = samePos(playerPos, spoolPos);
      items.push({
        kind: 'SPOOL',
        depth: spoolPos.x + spoolPos.y + (besidePlayer ? 0.08 : 0),
        tie: spoolPos.x + 0.04,
        pos: spoolPos,
        besidePlayer,
      });
    }

    if (playerPos && hasTile(tiles, playerPos)) {
      items.push({
        kind: 'PLAYER',
        depth: playerPos.x + playerPos.y,
        tie: playerPos.x + 0.02,
        pos: playerPos,
      });
    }

    // Разделяем ящики: GREEN — подвижные деревянные ящики, RED — приподнятые серые стены с автосоединением
    const wallCellSet = new Set<string>();
    for (const box of boxes) {
      if (!hasTile(tiles, box.pos)) continue;
      if (box.kind === 'RED') {
        wallCellSet.add(`${box.pos.x},${box.pos.y}`);
      } else {
        items.push({
          kind: 'CRATE',
          depth: box.pos.x + box.pos.y,
          tie: box.pos.x + 0.01,
          box,
        });
      }
    }

    if (wallCellSet.size > 0) {
      const hasWallCell = (x: number, y: number) => wallCellSet.has(`${x},${y}`);
      const subOccupied = new Set<string>();

      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          if (!hasWallCell(x, y)) continue;
          subOccupied.add(`${2 * x},${2 * y}`);
          if (hasWallCell(x + 1, y)) {
            subOccupied.add(`${2 * x + 1},${2 * y}`);
          }
          if (hasWallCell(x, y + 1)) {
            subOccupied.add(`${2 * x},${2 * y + 1}`);
          }
          if (
            hasWallCell(x + 1, y) &&
            hasWallCell(x, y + 1) &&
            hasWallCell(x + 1, y + 1)
          ) {
            subOccupied.add(`${2 * x + 1},${2 * y + 1}`);
          }
        }
      }

      const isSubOcc = (iu: number, iv: number) =>
        subOccupied.has(`${iu},${iv}`);

      for (const subKey of subOccupied) {
        const [iuStr, ivStr] = subKey.split(',');
        const iu = Number(iuStr);
        const iv = Number(ivStr);
        const cxGrid = iu * 0.5;
        const cyGrid = iv * 0.5;
        const block: WallSubBlock = {
          key: subKey,
          iu,
          iv,
          fx0: cxGrid - 0.25,
          fx1: cxGrid + 0.25,
          fy0: cyGrid - 0.25,
          fy1: cyGrid + 0.25,
          hasNegX: isSubOcc(iu - 1, iv),
          hasPosX: isSubOcc(iu + 1, iv),
          hasNegY: isSubOcc(iu, iv - 1),
          hasPosY: isSubOcc(iu, iv + 1),
          diagNegXPosY: isSubOcc(iu - 1, iv + 1),
          diagPosXNegY: isSubOcc(iu + 1, iv - 1),
          diagPosXPosY: isSubOcc(iu + 1, iv + 1),
        };
        items.push({
          kind: 'WALL_BLOCK',
          depth: (iu + iv) * 0.5,
          tie: cxGrid + 0.008,
          block,
        });
      }
    }

    for (const monster of monsters) {
      if (hasTile(tiles, monster.pos)) {
        items.push({
          kind: 'MONSTER',
          depth: monster.pos.x + monster.pos.y,
          tie: monster.pos.x + 0.03,
          monster,
        });
      }
    }

    items.sort((lhs, rhs) =>
      lhs.depth !== rhs.depth ? lhs.depth - rhs.depth : lhs.tie - rhs.tie,
    );
    return items;
  }, [
    adjacentTilePairs,
    mechanismAnim,
    mechanismTargets,
    spoolStands,
    mode,
    hasPortalGun,
    portalGunPos,
    hasSpool,
    spoolPos,
    playerPos,
    boxes,
    monsters,
    tiles,
    width,
    height,
  ]);

  const emptyEditSlots = useMemo<GridPos[]>(() => {
    if (mode !== 'EDIT') return [];
    const slots: GridPos[] = [];
    for (let sum = 0; sum <= width + height - 2; sum += 1) {
      for (let x = 0; x < width; x += 1) {
        const y = sum - x;
        if (y >= 0 && y < height && !hasTile(tiles, { x, y })) {
          slots.push({ x, y });
        }
      }
    }
    return slots;
  }, [mode, width, height, tiles]);

  const handleTapPoint = useCallback(
    (sx: number, sy: number) => {
      const { fx, fy } = screenToGridCoords(sx, sy);

      if (mode === 'EDIT' && activeEditorTool === 'EDGE') {
        let bestPair: { a: GridPos; b: GridPos; dist: number } | null = null;
        for (const pair of adjacentTilePairs) {
          const mx = (pair.a.x + pair.b.x) * 0.5;
          const my = (pair.a.y + pair.b.y) * 0.5;
          const dist = Math.hypot(fx - mx, fy - my);
          if (dist <= 0.46 && (!bestPair || dist < bestPair.dist)) {
            bestPair = { a: pair.a, b: pair.b, dist };
          }
        }

        if (bestPair && onToggleEdge) {
          setSelectedEdgeStart(null);
          onToggleEdge(bestPair.a, bestPair.b);
          return;
        }

        const rx = Math.round(fx);
        const ry = Math.round(fy);
        const tappedCell: GridPos = { x: rx, y: ry };
        if (
          isInBounds(tappedCell, width, height) &&
          hasTile(tiles, tappedCell) &&
          Math.abs(fx - rx) + Math.abs(fy - ry) <= 0.82
        ) {
          if (
            selectedEdgeStart &&
            areOrthogonalNeighbors(selectedEdgeStart, tappedCell)
          ) {
            onToggleEdge?.(selectedEdgeStart, tappedCell);
            setSelectedEdgeStart(null);
          } else if (selectedEdgeStart && samePos(selectedEdgeStart, tappedCell)) {
            setSelectedEdgeStart(null);
          } else {
            setSelectedEdgeStart(tappedCell);
          }
        } else {
          setSelectedEdgeStart(null);
        }
        return;
      }

      const gx = Math.round(fx);
      const gy = Math.round(fy);
      const cell: GridPos = { x: gx, y: gy };
      if (!isInBounds(cell, width, height)) {
        return;
      }

      const manhattanOffset = Math.abs(fx - gx) + Math.abs(fy - gy);
      if (manhattanOffset > 0.9) {
        return;
      }

      onTapCell?.(cell);
    },
    [
      screenToGridCoords,
      mode,
      activeEditorTool,
      adjacentTilePairs,
      onToggleEdge,
      width,
      height,
      tiles,
      selectedEdgeStart,
      onTapCell,
    ],
  );

  const handleLongPressPoint = useCallback(
    (sx: number, sy: number) => {
      if (mode !== 'EDIT' || !onLongPressCell) return;
      const { fx, fy } = screenToGridCoords(sx, sy);
      const gx = Math.round(fx);
      const gy = Math.round(fy);
      const cell: GridPos = { x: gx, y: gy };
      if (
        isInBounds(cell, width, height) &&
        Math.abs(fx - gx) + Math.abs(fy - gy) <= 0.9
      ) {
        onLongPressCell(cell);
      }
    },
    [mode, onLongPressCell, screenToGridCoords, width, height],
  );

  const handleSwipe = useCallback(
    (tx: number, ty: number) => {
      if (mode !== 'PLAY' || !onSwipeDirection) return;
      const dist = Math.hypot(tx, ty);
      if (dist < 20) return;
      if (Math.abs(tx) < 4 || Math.abs(ty) < 4) return;

      let dir: GridDirection;
      if (tx < 0 && ty < 0) {
        dir = 'UP_LEFT';
      } else if (tx > 0 && ty < 0) {
        dir = 'UP_RIGHT';
      } else if (tx > 0 && ty > 0) {
        dir = 'DOWN_RIGHT';
      } else {
        dir = 'DOWN_LEFT';
      }
      onSwipeDirection(dir);
    },
    [mode, onSwipeDirection],
  );

  /**
   * Чёткое разделение жестов без вложенных Simultaneous и без ложного срабатывания
   * onFinalize при одиночных касаниях:
   * 1) Tap (maxDistance: 8) — строительство в EDIT и выстрелы порталом в PLAY
   * 2) 1-пальцевый свайп (minPointers: 1, maxPointers: 1, minDistance: 20) — шаг игрока в PLAY
   * 3) Pinch + 2-пальцевый Pan (minPointers: 2) — зум и обзор камеры только двумя пальцами
   */
  const composedGesture = useMemo(() => {
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart(() => {
        cancelCameraAnimation();
        isMultiTouchingRef.current = true;
        lastMultiTouchTsRef.current = Date.now();
        pinchStartZoomRef.current = zoomRef.current;
      })
      .onUpdate((e) => {
        lastMultiTouchTsRef.current = Date.now();
        const nextZ = clamp(
          pinchStartZoomRef.current * e.scale,
          MIN_ZOOM,
          MAX_ZOOM,
        );
        zoomRef.current = nextZ;
        setZoom(nextZ);

        if (mode === 'PLAY') {
          const { w, h, dioramaBounds: bounds } = viewportRef.current;
          const clamped = clampCameraForPlay(
            camWorldRef.current.x,
            camWorldRef.current.y,
            nextZ,
            bounds,
            w,
            h,
          );
          const nextCam = { x: clamped.x, y: clamped.y };
          camWorldRef.current = nextCam;
          setCamWorld(nextCam);
        }
      })
      .onEnd(() => {
        isMultiTouchingRef.current = false;
        lastMultiTouchTsRef.current = Date.now();
      })
      .onFinalize(() => {
        if (isMultiTouchingRef.current) {
          isMultiTouchingRef.current = false;
          lastMultiTouchTsRef.current = Date.now();
        }
      });

    const twoFingerPan = Gesture.Pan()
      .runOnJS(true)
      .minPointers(2)
      .maxPointers(2)
      .onStart(() => {
        cancelCameraAnimation();
        isMultiTouchingRef.current = true;
        lastMultiTouchTsRef.current = Date.now();
        panStartCamRef.current = { ...camWorldRef.current };
      })
      .onUpdate((e) => {
        lastMultiTouchTsRef.current = Date.now();
        const curZ = zoomRef.current;
        const rawX = panStartCamRef.current.x - e.translationX / curZ;
        const rawY = panStartCamRef.current.y - e.translationY / curZ;

        if (mode === 'PLAY') {
          const { w, h, dioramaBounds: bounds } = viewportRef.current;
          const clamped = clampCameraForPlay(rawX, rawY, curZ, bounds, w, h);
          const nextCam = { x: clamped.x, y: clamped.y };
          camWorldRef.current = nextCam;
          setCamWorld(nextCam);
        } else {
          const nextCam = { x: rawX, y: rawY };
          camWorldRef.current = nextCam;
          setCamWorld(nextCam);
        }
      })
      .onEnd(() => {
        isMultiTouchingRef.current = false;
        lastMultiTouchTsRef.current = Date.now();
      })
      .onFinalize(() => {
        if (isMultiTouchingRef.current) {
          isMultiTouchingRef.current = false;
          lastMultiTouchTsRef.current = Date.now();
        }
      });

    const tap = Gesture.Tap()
      .runOnJS(true)
      .maxDistance(8)
      .onEnd((e, success) => {
        if (
          !success ||
          isMultiTouchingRef.current ||
          Date.now() - lastMultiTouchTsRef.current < 160
        ) {
          return;
        }
        handleTapPoint(e.x, e.y);
      });

    if (mode === 'PLAY') {
      const oneFingerSwipe = Gesture.Pan()
        .runOnJS(true)
        .minPointers(1)
        .maxPointers(1)
        .minDistance(20)
        .onEnd((e) => {
          if (
            isMultiTouchingRef.current ||
            Date.now() - lastMultiTouchTsRef.current < 180
          ) {
            return;
          }
          handleSwipe(e.translationX, e.translationY);
        });

      return Gesture.Simultaneous(
        pinch,
        twoFingerPan,
        Gesture.Exclusive(oneFingerSwipe, tap),
      );
    }

    const longPress = Gesture.LongPress()
      .runOnJS(true)
      .minDuration(420)
      .maxDistance(10)
      .onStart((e) => {
        if (
          isMultiTouchingRef.current ||
          Date.now() - lastMultiTouchTsRef.current < 180
        ) {
          return;
        }
        handleLongPressPoint(e.x, e.y);
      });

    return Gesture.Simultaneous(
      pinch,
      twoFingerPan,
      Gesture.Exclusive(longPress, tap),
    );
  }, [
    mode,
    cancelCameraAnimation,
    clampCameraForPlay,
    handleTapPoint,
    handleSwipe,
    handleLongPressPoint,
  ]);

  const hw = baseStepX * TILE_RATIO;
  const hh = baseStepY * TILE_RATIO;
  const slabDepth = Math.max(4.5, hh * 0.3);
  const bridgeDepth = Math.max(3.4, slabDepth * 0.72);

  // Отрисовка пунктирных сигнальных линий в стиле монтажной схемы
  // от каждой нажимной кнопки к привязанным заграждениям и EXIT того же канала (ТОЛЬКО В EDIT)
  const signalWireLines = useMemo(() => {
    if (mode !== 'EDIT') {
      return [];
    }

    const traces: {
      key: string;
      channel: SignalChannel;
      pointsStr: string;
    }[] = [];

    for (const plate of sortedPressurePlates) {
      const ch = plate.channel;
      const targets: { id: string; fx: number; fy: number }[] = [];

      for (const pair of adjacentTilePairs) {
        if (
          pair.edgeState.kind === 'BARRIER' &&
          pair.edgeState.channel === ch
        ) {
          targets.push({
            id: `br-${pair.key}`,
            fx: (pair.a.x + pair.b.x) * 0.5,
            fy: (pair.a.y + pair.b.y) * 0.5,
          });
        }
      }

      if (exitChannel === ch && exitPos && hasTile(tiles, exitPos)) {
        targets.push({
          id: 'exit',
          fx: exitPos.x,
          fy: exitPos.y,
        });
      }

      for (const tgt of targets) {
        const pStart = gridToWorld(plate.pos.x, plate.pos.y, baseStepX);
        const pBend = gridToWorld(tgt.fx, plate.pos.y, baseStepX);
        const pEnd = gridToWorld(tgt.fx, tgt.fy, baseStepX);

        const pts: [number, number][] =
          Math.abs(tgt.fx - plate.pos.x) < 0.01 ||
          Math.abs(tgt.fy - plate.pos.y) < 0.01
            ? [
                [pStart.wx, pStart.wy],
                [pEnd.wx, pEnd.wy],
              ]
            : [
                [pStart.wx, pStart.wy],
                [pBend.wx, pBend.wy],
                [pEnd.wx, pEnd.wy],
              ];

        traces.push({
          key: `wire-${plate.pos.x},${plate.pos.y}-${tgt.id}-${ch}`,
          channel: ch,
          pointsStr: pointsAttr(pts),
        });
      }
    }

    return traces;
  }, [
    mode,
    sortedPressurePlates,
    adjacentTilePairs,
    exitChannel,
    exitPos,
    tiles,
    baseStepX,
  ]);

  const renderTileNode = (pos: GridPos) => {
    const { wx: cx, wy: cy } = gridToWorld(pos.x, pos.y, baseStepX);
    const topFace = diamondPoints(cx, cy, hw, hh);
    const slabBase: [number, number][] = [
      [cx - hw, cy],
      [cx, cy + hh],
      [cx + hw, cy],
      [cx + hw, cy + slabDepth],
      [cx, cy + hh + slabDepth],
      [cx - hw, cy + slabDepth],
    ];

    const isExit = samePos(pos, exitPos);
    const isOrangePortal = samePos(pos, portals.orange);
    const isBluePortal = samePos(pos, portals.blue);
    const isEdgeSelected =
      mode === 'EDIT' &&
      activeEditorTool === 'EDGE' &&
      samePos(pos, selectedEdgeStart);

    const exitChanColor = exitChannel ? CHANNEL_COLORS[exitChannel] : null;
    const exitChanActive =
      exitChannel !== null && (mode === 'EDIT' || activeChannels[exitChannel]);

    return (
      <G key={`tile-${pos.x}-${pos.y}`}>
        <Polygon
          points={pointsAttr(slabBase)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(topFace)}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {isEdgeSelected && (
          <Polygon
            points={pointsAttr(diamondPoints(cx, cy, hw * 0.78, hh * 0.78))}
            fill="none"
            stroke={SWISS_COLORS.orangePortal}
            strokeWidth={2}
          />
        )}

        {/* Выход EXIT: с опциональным цветовым контуром канала кнопки */}
        {isExit && (
          <G>
            {exitChanColor && (
              <G>
                <Polygon
                  points={pointsAttr(
                    diamondPoints(cx, cy, hw * 0.78, hh * 0.78),
                  )}
                  fill={exitChanColor}
                  fillOpacity={exitChanActive ? 0.16 : 0.06}
                  stroke={exitChanColor}
                  strokeWidth={2.2}
                  strokeDasharray={exitChanActive ? undefined : '4,2.5'}
                  strokeLinejoin="miter"
                />
                <Circle
                  cx={cx}
                  cy={cy - hh * 0.78}
                  r={Math.max(4.2, hw * 0.14)}
                  fill={exitChanColor}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.4}
                />
                {exitChannel &&
                  renderChannelGlyph(
                    cx,
                    cy - hh * 0.78,
                    Math.max(2.2, hw * 0.075),
                    exitChannel,
                    SWISS_COLORS.ink,
                    1.2,
                  )}
              </G>
            )}

            {isExitLocked ? (
              <G>
                <Polygon
                  points={pointsAttr(
                    diamondPoints(cx, cy, hw * 0.6, hh * 0.6),
                  )}
                  fill={SWISS_COLORS.lockedFill}
                  stroke={SWISS_COLORS.lockedStroke}
                  strokeWidth={1.8}
                  strokeDasharray="4,3"
                  strokeLinejoin="miter"
                />
                <Polygon
                  points={pointsAttr(
                    diamondPoints(cx, cy, hw * 0.35, hh * 0.35),
                  )}
                  fill="none"
                  stroke={SWISS_COLORS.lockedStroke}
                  strokeWidth={1.4}
                  strokeDasharray="3,2"
                />
                <Line
                  x1={cx - hw * 0.18}
                  y1={cy - hh * 0.18}
                  x2={cx + hw * 0.18}
                  y2={cy + hh * 0.18}
                  stroke="#64645C"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <Line
                  x1={cx + hw * 0.18}
                  y1={cy - hh * 0.18}
                  x2={cx - hw * 0.18}
                  y2={cy + hh * 0.18}
                  stroke="#64645C"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </G>
            ) : (
              <G>
                <Polygon
                  points={pointsAttr(
                    diamondPoints(cx, cy, hw * 0.6, hh * 0.6),
                  )}
                  fill="none"
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={2.2}
                  strokeLinejoin="miter"
                />
                <Polygon
                  points={pointsAttr(
                    diamondPoints(cx, cy, hw * 0.36, hh * 0.36),
                  )}
                  fill="none"
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.7}
                  strokeLinejoin="miter"
                />
                <Polygon
                  points={pointsAttr(
                    diamondPoints(cx, cy, hw * 0.18, hh * 0.18),
                  )}
                  fill={exitChanColor ?? SWISS_COLORS.ink}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={exitChanColor ? 1.2 : 0}
                />
              </G>
            )}
          </G>
        )}

        {isOrangePortal && (
          <G>
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.62}
              ry={hh * 0.62}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={5.2}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.62}
              ry={hh * 0.62}
              fill="none"
              stroke={SWISS_COLORS.orangePortal}
              strokeWidth={3}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.46}
              ry={hh * 0.46}
              fill="none"
              stroke={SWISS_COLORS.orangePortal}
              strokeWidth={1.3}
              strokeDasharray="3,2"
            />
          </G>
        )}

        {isBluePortal && (
          <G>
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.62}
              ry={hh * 0.62}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={5.2}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.62}
              ry={hh * 0.62}
              fill="none"
              stroke={SWISS_COLORS.bluePortal}
              strokeWidth={3}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.46}
              ry={hh * 0.46}
              fill="none"
              stroke={SWISS_COLORS.bluePortal}
              strokeWidth={1.3}
              strokeDasharray="3,2"
            />
          </G>
        )}
      </G>
    );
  };

  // Квадратная нажимная платформа (PRESSURE_PLATE) с рамкой цвета канала и анимацией утапливания
  const renderPressurePlate = (plate: PressurePlate) => {
    const { wx: cx, wy: cy } = gridToWorld(
      plate.pos.x,
      plate.pos.y,
      baseStepX,
    );
    const k = `plate:${posKey(plate.pos)}`;
    const pressProgress = mechanismAnim[k] ?? mechanismTargets[k] ?? 0;
    const chColor = CHANNEL_COLORS[plate.channel];
    const sideColor = CHANNEL_SIDE_COLORS[plate.channel];

    const outerHw = hw * 0.46;
    const outerHh = hh * 0.46;
    const capHw = hw * 0.35;
    const capHh = hh * 0.35;

    const maxLift = Math.max(3.4, hh * 0.24);
    const lift = maxLift * (1 - pressProgress);
    const capCy = cy - lift;

    const capTop = diamondPoints(cx, capCy, capHw, capHh);
    const leftSkirt: [number, number][] = [
      [cx - capHw, capCy],
      [cx, capCy + capHh],
      [cx, cy + capHh],
      [cx - capHw, cy],
    ];
    const rightSkirt: [number, number][] = [
      [cx, capCy + capHh],
      [cx + capHw, capCy],
      [cx + capHw, cy],
      [cx, cy + capHh],
    ];

    const isFullyDown = pressProgress > 0.75;

    return (
      <G key={`plate-${plate.pos.x}-${plate.pos.y}`}>
        {/* Внешнее посадочное гнездо в плитке */}
        <Polygon
          points={pointsAttr(diamondPoints(cx, cy, outerHw, outerHh))}
          fill={SWISS_COLORS.subtleSide}
          stroke={chColor}
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(
            diamondPoints(cx, cy, outerHw * 0.84, outerHh * 0.84),
          )}
          fill={SWISS_COLORS.ink}
          fillOpacity={0.18}
        />

        {/* Боковые грани нажимной платформы (плавно утапливаются до 0 при нажатии) */}
        {lift > 0.35 && (
          <G>
            <Polygon
              points={pointsAttr(leftSkirt)}
              fill={sideColor}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.4}
              strokeLinejoin="round"
            />
            <Polygon
              points={pointsAttr(rightSkirt)}
              fill={SWISS_COLORS.ink}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.4}
              strokeLinejoin="round"
            />
          </G>
        )}

        {/* Верхняя площадка кнопки */}
        <Polygon
          points={pointsAttr(capTop)}
          fill={isFullyDown ? chColor : SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.7}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(
            diamondPoints(cx, capCy, capHw * 0.72, capHh * 0.72),
          )}
          fill="none"
          stroke={isFullyDown ? SWISS_COLORS.ink : chColor}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
        {renderChannelGlyph(
          cx,
          capCy,
          Math.max(2.6, capHh * 0.32),
          plate.channel,
          SWISS_COLORS.ink,
          1.35,
        )}
      </G>
    );
  };

  // Визуал промежуточного узла (Репитера) в стиле Swiss
  const renderRepeaterNode = (rep: RepeaterNode) => {
    const { wx: cx, wy: cy } = gridToWorld(rep.pos.x, rep.pos.y, baseStepX);

    if (rep.isConnected) {
      return (
        <G key={`rep-${rep.id}`}>
          <Polygon
            points={pointsAttr(diamondPoints(cx, cy, hw * 0.54, hh * 0.54))}
            fill={SWISS_COLORS.orangePortal}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Circle
            cx={cx}
            cy={cy}
            r={Math.max(2.8, hw * 0.13)}
            fill={SWISS_COLORS.white}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.4}
          />
        </G>
      );
    }

    return (
      <G key={`rep-${rep.id}`}>
        <Polygon
          points={pointsAttr(diamondPoints(cx, cy, hw * 0.52, hh * 0.52))}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeDasharray="5,3"
          strokeLinejoin="round"
        />
        <Ellipse
          cx={cx}
          cy={cy}
          rx={hw * 0.21}
          ry={hh * 0.21}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.8}
        />
      </G>
    );
  };

  // Вспомогательная геометрия паза заграждения на мостике
  const getBarrierBaseCorners = (
    a: GridPos,
    axis: 'X' | 'Y',
  ): {
    c0: [number, number];
    c1: [number, number];
    c2: [number, number];
    c3: [number, number];
    capA: [number, number];
    capB: [number, number];
  } => {
    const bw = BRIDGE_HALF_WIDTH * 0.94;
    const bt = 0.065;

    if (axis === 'X') {
      // Мостик вдоль X: от (a.x, a.y) к (a.x + 1, a.y). Середина (a.x + 0.5, a.y)
      const p0 = gridToWorld(a.x + 0.5 - bt, a.y + bw, baseStepX); // левый-нижний
      const p1 = gridToWorld(a.x + 0.5 + bt, a.y + bw, baseStepX); // передний-нижний
      const p2 = gridToWorld(a.x + 0.5 + bt, a.y - bw, baseStepX); // правый-передний
      const p3 = gridToWorld(a.x + 0.5 - bt, a.y - bw, baseStepX); // задний-верхний
      const endA = gridToWorld(a.x + 0.5, a.y + bw * 1.04, baseStepX);
      const endB = gridToWorld(a.x + 0.5, a.y - bw * 1.04, baseStepX);
      return {
        c0: [p0.wx, p0.wy],
        c1: [p1.wx, p1.wy],
        c2: [p2.wx, p2.wy],
        c3: [p3.wx, p3.wy],
        capA: [endA.wx, endA.wy],
        capB: [endB.wx, endB.wy],
      };
    }

    // Мостик вдоль Y: от (a.x, a.y) к (a.x, a.y + 1). Середина (a.x, a.y + 0.5)
    const q0 = gridToWorld(a.x - bw, a.y + 0.5 + bt, baseStepX); // левый-передний
    const q1 = gridToWorld(a.x + bw, a.y + 0.5 + bt, baseStepX); // нижний-передний
    const q2 = gridToWorld(a.x + bw, a.y + 0.5 - bt, baseStepX); // правый-задний
    const q3 = gridToWorld(a.x - bw, a.y + 0.5 - bt, baseStepX); // верхний-задний
    const endA = gridToWorld(a.x - bw * 1.04, a.y + 0.5, baseStepX);
    const endB = gridToWorld(a.x + bw * 1.04, a.y + 0.5, baseStepX);
    return {
      c0: [q0.wx, q0.wy],
      c1: [q1.wx, q1.wy],
      c2: [q2.wx, q2.wy],
      c3: [q3.wx, q3.wy],
      capA: [endA.wx, endA.wy],
      capB: [endB.wx, endB.wy],
    };
  };

  const renderBridge = (
    a: GridPos,
    b: GridPos,
    axis: 'X' | 'Y',
    barrierChannel: SignalChannel | null,
  ) => {
    const { wx: ax, wy: ay } = gridToWorld(a.x, a.y, baseStepX);
    const t0 = TILE_RATIO * 0.5;
    const t1 = 1 - TILE_RATIO * 0.5;
    const bw = BRIDGE_HALF_WIDTH;

    const barrierCorners = barrierChannel
      ? getBarrierBaseCorners(a, axis)
      : null;
    const chanColor = barrierChannel ? CHANNEL_COLORS[barrierChannel] : null;

    const renderRecessedBarrierSlot = () => {
      if (!barrierCorners || !chanColor) return null;
      const { c0, c1, c2, c3 } = barrierCorners;
      return (
        <Polygon
          points={pointsAttr([c0, c1, c2, c3])}
          fill={chanColor}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.35}
          strokeLinejoin="round"
        />
      );
    };

    if (axis === 'X') {
      const pA1: [number, number] = [
        ax + (t0 - bw) * baseStepX,
        ay + (t0 + bw) * baseStepY,
      ];
      const pA2: [number, number] = [
        ax + (t0 + bw) * baseStepX,
        ay + (t0 - bw) * baseStepY,
      ];
      const pB2: [number, number] = [
        ax + (t1 + bw) * baseStepX,
        ay + (t1 - bw) * baseStepY,
      ];
      const pB1: [number, number] = [
        ax + (t1 - bw) * baseStepX,
        ay + (t1 + bw) * baseStepY,
      ];

      const sideShadow: [number, number][] = [
        pA1,
        pB1,
        [pB1[0], pB1[1] + bridgeDepth],
        [pA1[0], pA1[1] + bridgeDepth],
      ];

      return (
        <G key={`bridge-${a.x},${a.y}-${b.x},${b.y}`}>
          <Polygon
            points={pointsAttr(sideShadow)}
            fill={SWISS_COLORS.ink}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          <Polygon
            points={pointsAttr([pA1, pA2, pB2, pB1])}
            fill={SWISS_COLORS.white}
          />
          <Line
            x1={pA1[0]}
            y1={pA1[1]}
            x2={pB1[0]}
            y2={pB1[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Line
            x1={pA2[0]}
            y1={pA2[1]}
            x2={pB2[0]}
            y2={pB2[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2}
            strokeLinecap="round"
          />
          {renderRecessedBarrierSlot()}
        </G>
      );
    }

    const qA1: [number, number] = [
      ax + (-t0 - bw) * baseStepX,
      ay + (t0 - bw) * baseStepY,
    ];
    const qA2: [number, number] = [
      ax + (-t0 + bw) * baseStepX,
      ay + (t0 + bw) * baseStepY,
    ];
    const qB2: [number, number] = [
      ax + (-t1 + bw) * baseStepX,
      ay + (t1 + bw) * baseStepY,
    ];
    const qB1: [number, number] = [
      ax + (-t1 - bw) * baseStepX,
      ay + (t1 - bw) * baseStepY,
    ];

    const sideShadow: [number, number][] = [
      qA2,
      qB2,
      [qB2[0], qB2[1] + bridgeDepth],
      [qA2[0], qA2[1] + bridgeDepth],
    ];

    return (
      <G key={`bridge-${a.x},${a.y}-${b.x},${b.y}`}>
        <Polygon
          points={pointsAttr(sideShadow)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr([qA1, qA2, qB2, qB1])}
          fill={SWISS_COLORS.white}
        />
        <Line
          x1={qA1[0]}
          y1={qA1[1]}
          x2={qB1[0]}
          y2={qB1[1]}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Line
          x1={qA2[0]}
          y1={qA2[1]}
          x2={qB2[0]}
          y2={qB2[1]}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinecap="round"
        />
        {renderRecessedBarrierSlot()}
      </G>
    );
  };

  // Низкая управляемая стенка-шлагбаум (BARRIER_WALL) цвета канала с чёрным контуром #111111
  const renderBarrierWall = (
    a: GridPos,
    axis: 'X' | 'Y',
    edgeKey: EdgeKey,
    channel: SignalChannel,
    openProgress: number,
  ) => {
    const maxWallH = Math.max(7.5, baseStepX * 0.22);
    const wallH = maxWallH * (1 - openProgress);
    if (wallH <= 0.4) return null;

    const { c0, c1, c2, c3 } = getBarrierBaseCorners(a, axis);
    const t0: [number, number] = [c0[0], c0[1] - wallH];
    const t1: [number, number] = [c1[0], c1[1] - wallH];
    const t2: [number, number] = [c2[0], c2[1] - wallH];
    const t3: [number, number] = [c3[0], c3[1] - wallH];

    const topColor = CHANNEL_COLORS[channel];
    const leftColor = CHANNEL_LEFT_COLORS[channel];
    const rightColor = CHANNEL_RIGHT_COLORS[channel];

    return (
      <G key={`barrier-wall-${edgeKey}`}>
        {axis === 'X' ? (
          <G>
            {/* Левая торцевая грань c0-c1 */}
            <Polygon
              points={pointsAttr([t0, t1, c1, c0])}
              fill={leftColor}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            {/* Широкая передне-правая грань c1-c2 */}
            <Polygon
              points={pointsAttr([t1, t2, c2, c1])}
              fill={rightColor}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          </G>
        ) : (
          <G>
            {/* Широкая передне-левая грань c0-c1 */}
            <Polygon
              points={pointsAttr([t0, t1, c1, c0])}
              fill={leftColor}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            {/* Правая торцевая грань c1-c2 */}
            <Polygon
              points={pointsAttr([t1, t2, c2, c1])}
              fill={rightColor}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          </G>
        )}

        {/* Верхняя грань шлагбаума цвета канала */}
        <Polygon
          points={pointsAttr([t0, t1, t2, t3])}
          fill={topColor}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </G>
    );
  };

  // Монтажная стойка для катушки (SPOOL_STAND): вертикальный технический штырь с фиксатором,
  // а когда катушка оставлена на стойке — катушка надета на ось штыря
  const renderSpoolStand = (pos: GridPos, hasMountedSpool: boolean) => {
    const { wx: sx, wy: sy } = gridToWorld(pos.x, pos.y, baseStepX);
    const flangeHw = hw * 0.34;
    const flangeHh = hh * 0.34;
    const rodHalfW = Math.max(2.1, hw * 0.075);
    const pinH = Math.max(15, hw * 0.64);
    const pinTopY = sy - pinH;
    const latchHalfW = Math.max(4.4, hw * 0.16);

    const rx = hw * 0.38;
    const ry = hh * 0.38;
    const cylH = rx * 0.82;
    const spoolBotY = sy - 1.5;
    const spoolTopY = spoolBotY - cylH;

    return (
      <G key={`spool-stand-${pos.x}-${pos.y}`}>
        {/* Напольный фланец монтажной стойки */}
        <Polygon
          points={pointsAttr(diamondPoints(sx, sy, flangeHw, flangeHh))}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        <Ellipse
          cx={sx}
          cy={sy}
          rx={flangeHw * 0.45}
          ry={flangeHh * 0.45}
          fill={SWISS_COLORS.subtleSide}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.3}
        />

        {hasMountedSpool ? (
          <G>
            {/* Катушка, сидящая на оси штыря */}
            <Ellipse
              cx={sx}
              cy={spoolBotY}
              rx={rx}
              ry={ry}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={2}
            />
            <Rect
              x={sx - rx * 0.78}
              y={spoolTopY}
              width={rx * 1.56}
              height={cylH}
              fill={SWISS_COLORS.ink}
            />
            <Ellipse
              cx={sx}
              cy={spoolBotY - cylH * 0.15}
              rx={rx * 0.78}
              ry={ry * 0.78}
              fill={SWISS_COLORS.ink}
            />
            <Ellipse
              cx={sx}
              cy={spoolTopY}
              rx={rx}
              ry={ry}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={2}
            />
            <Ellipse
              cx={sx}
              cy={spoolTopY}
              rx={rx * 0.46}
              ry={ry * 0.46}
              fill={SWISS_COLORS.orangePortal}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.5}
            />
            {/* Верхушка штыря с фиксатором, выступающая из центра надетой катушки */}
            <Rect
              x={sx - rodHalfW}
              y={pinTopY}
              width={rodHalfW * 2}
              height={Math.max(4, spoolTopY - pinTopY)}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.6}
            />
          </G>
        ) : (
          /* Открытый вертикальный штырь свободной стойки */
          <Rect
            x={sx - rodHalfW}
            y={pinTopY}
            width={rodHalfW * 2}
            height={pinH}
            fill={SWISS_COLORS.white}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.7}
          />
        )}

        {/* Горизонтальный шплинт-фиксатор и оголовок стойки */}
        <Line
          x1={sx - latchHalfW}
          y1={pinTopY + 3}
          x2={sx + latchHalfW}
          y2={pinTopY + 3}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <Circle
          cx={sx}
          cy={pinTopY}
          r={rodHalfW * 1.25}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.6}
        />
      </G>
    );
  };

  const renderFloorSpool = (pos: GridPos, besidePlayer: boolean) => {
    const { wx, wy } = gridToWorld(pos.x, pos.y, baseStepX);
    const sx = besidePlayer ? wx + hw * 0.34 : wx;
    const sy = besidePlayer ? wy + hh * 0.22 : wy;
    const rx = besidePlayer ? hw * 0.28 : hw * 0.38;
    const ry = besidePlayer ? hh * 0.28 : hh * 0.38;
    const cylH = rx * 0.85;

    const botY = sy + ry * 0.2;
    const topY = botY - cylH;

    return (
      <G key={`spool-${pos.x}-${pos.y}`}>
        <Ellipse
          cx={sx}
          cy={botY}
          rx={rx}
          ry={ry}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
        />
        <Rect
          x={sx - rx * 0.78}
          y={topY}
          width={rx * 1.56}
          height={cylH}
          fill={SWISS_COLORS.ink}
        />
        <Ellipse
          cx={sx}
          cy={botY - cylH * 0.15}
          rx={rx * 0.78}
          ry={ry * 0.78}
          fill={SWISS_COLORS.ink}
        />
        <Ellipse
          cx={sx}
          cy={topY}
          rx={rx}
          ry={ry}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
        />
        <Ellipse
          cx={sx}
          cy={topY}
          rx={rx * 0.46}
          ry={ry * 0.46}
          fill={SWISS_COLORS.orangePortal}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
        />
      </G>
    );
  };

  // Компактный технический корпус портальной пушки с двойным оранжево-синим индикатором
  const renderPortalGunItem = (pos: GridPos) => {
    const { wx, wy } = gridToWorld(pos.x, pos.y, baseStepX);
    const gx = wx;
    const gy = wy - hh * 0.22;
    const bodyW = hw * 0.46;
    const bodyH = hh * 0.48;

    const shellPts: [number, number][] = [
      [gx - bodyW * 0.92, gy - bodyH * 0.15],
      [gx - bodyW * 0.25, gy - bodyH * 0.88],
      [gx + bodyW * 0.72, gy - bodyH * 0.2],
      [gx + bodyW * 0.82, gy + bodyH * 0.34],
      [gx + bodyW * 0.1, gy + bodyH * 0.78],
      [gx - bodyW * 0.85, gy + bodyH * 0.38],
    ];

    const dotR = Math.max(2.6, hw * 0.105);

    return (
      <G key={`portal-gun-${pos.x}-${pos.y}`}>
        <Ellipse
          cx={wx}
          cy={wy + hh * 0.06}
          rx={hw * 0.38}
          ry={hh * 0.34}
          fill={SWISS_COLORS.ink}
          fillOpacity={0.18}
        />
        <Line
          x1={gx - bodyW * 0.98}
          y1={gy + bodyH * 0.28}
          x2={gx - bodyW * 0.65}
          y2={gy + bodyH * 0.1}
          stroke={SWISS_COLORS.ink}
          strokeWidth={3}
          strokeLinecap="round"
        />
        <Polygon
          points={pointsAttr(shellPts)}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Line
          x1={gx + bodyW * 0.62}
          y1={gy + bodyH * 0.08}
          x2={gx + bodyW * 1.08}
          y2={gy + bodyH * 0.28}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2.8}
          strokeLinecap="round"
        />
        <Line
          x1={gx + bodyW * 0.78}
          y1={gy - bodyH * 0.22}
          x2={gx + bodyW * 1.12}
          y2={gy + bodyH * 0.04}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <Line
          x1={gx + bodyW * 0.56}
          y1={gy + bodyH * 0.44}
          x2={gx + bodyW * 1.02}
          y2={gy + bodyH * 0.52}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <Circle
          cx={gx - bodyW * 0.28}
          cy={gy - bodyH * 0.1}
          r={dotR}
          fill={SWISS_COLORS.orangePortal}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.3}
        />
        <Circle
          cx={gx + bodyW * 0.22}
          cy={gy + bodyH * 0.1}
          r={dotR}
          fill={SWISS_COLORS.bluePortal}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.3}
        />
      </G>
    );
  };

  const getCubeGeometry = (pos: GridPos) => {
    const { wx: cx, wy: cy } = gridToWorld(pos.x, pos.y, baseStepX);
    const cw = hw * 0.66;
    const ch = hh * 0.66;
    const wallH = cw * 0.58;
    const baseCy = cy + hh * 0.06;

    const topMidY = baseCy - wallH;
    const topFace: [number, number][] = [
      [cx, topMidY - ch],
      [cx + cw, topMidY],
      [cx, topMidY + ch],
      [cx - cw, topMidY],
    ];
    const leftFace: [number, number][] = [
      [cx - cw, topMidY],
      [cx, topMidY + ch],
      [cx, baseCy + ch],
      [cx - cw, baseCy],
    ];
    const rightFace: [number, number][] = [
      [cx, topMidY + ch],
      [cx + cw, topMidY],
      [cx + cw, baseCy],
      [cx, baseCy + ch],
    ];

    return {
      cx,
      cy: baseCy,
      cw,
      ch,
      wallH,
      topMidY,
      topFace,
      leftFace,
      rightFace,
    };
  };

  const renderPlayerCube = (pos: GridPos) => {
    const g = getCubeGeometry(pos);
    const eyeW = g.cw * 0.52;
    const eyeH = g.ch * 0.48;

    return (
      <G key={`player-${pos.x}-${pos.y}`}>
        <Polygon
          points={pointsAttr(g.leftFace)}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.rightFace)}
          fill={SWISS_COLORS.subtleSide}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.topFace)}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(diamondPoints(g.cx, g.topMidY, eyeW, eyeH))}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        <Circle
          cx={g.cx}
          cy={g.topMidY}
          r={Math.max(2.2, g.cw * 0.16)}
          fill={SWISS_COLORS.ink}
        />

        {mode === 'PLAY' && hasSpool && (
          <G>
            <Circle
              cx={g.cx - g.cw * 0.48}
              cy={g.topMidY + g.ch * 0.52 + g.wallH * 0.46}
              r={Math.max(4, g.cw * 0.24)}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.7}
            />
            <Circle
              cx={g.cx - g.cw * 0.48}
              cy={g.topMidY + g.ch * 0.52 + g.wallH * 0.46}
              r={Math.max(2, g.cw * 0.11)}
              fill={SWISS_COLORS.orangePortal}
            />
          </G>
        )}

        {mode === 'PLAY' && hasPortalGun && (
          <G>
            <Circle
              cx={g.cx + g.cw * 0.36}
              cy={g.topMidY + g.ch * 0.62 + g.wallH * 0.42}
              r={Math.max(2.3, g.cw * 0.12)}
              fill={SWISS_COLORS.orangePortal}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.2}
            />
            <Circle
              cx={g.cx + g.cw * 0.64}
              cy={g.topMidY + g.ch * 0.34 + g.wallH * 0.42}
              r={Math.max(2.3, g.cw * 0.12)}
              fill={SWISS_COLORS.bluePortal}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.2}
            />
          </G>
        )}
      </G>
    );
  };

  // Приподнятый серый блок архитектурной стены (14–18 px) с бесшовным автосоединением соседей
  const renderWallSubBlock = (block: WallSubBlock) => {
    const wallH = clamp(baseStepX * 0.35, 14, 18);
    const baseOffsetY = hh * 0.04;

    const pTopRaw = gridToWorld(block.fx0, block.fy0, baseStepX);
    const pRightRaw = gridToWorld(block.fx1, block.fy0, baseStepX);
    const pBotRaw = gridToWorld(block.fx1, block.fy1, baseStepX);
    const pLeftRaw = gridToWorld(block.fx0, block.fy1, baseStepX);

    const bTop: [number, number] = [pTopRaw.wx, pTopRaw.wy + baseOffsetY];
    const bRight: [number, number] = [pRightRaw.wx, pRightRaw.wy + baseOffsetY];
    const bBot: [number, number] = [pBotRaw.wx, pBotRaw.wy + baseOffsetY];
    const bLeft: [number, number] = [pLeftRaw.wx, pLeftRaw.wy + baseOffsetY];

    const tTop: [number, number] = [bTop[0], bTop[1] - wallH];
    const tRight: [number, number] = [bRight[0], bRight[1] - wallH];
    const tBot: [number, number] = [bBot[0], bBot[1] - wallH];
    const tLeft: [number, number] = [bLeft[0], bLeft[1] - wallH];

    const showLeftFace = !block.hasPosY;
    const showRightFace = !block.hasPosX;

    return (
      <G key={`wall-${block.key}`}>
        {/* Левая передняя грань (#959DA6) — скрыта, если снизу-слева есть продолжение стены */}
        {showLeftFace && (
          <G>
            <Polygon
              points={pointsAttr([tLeft, tBot, bBot, bLeft])}
              fill={SWISS_COLORS.wallLeft}
              stroke={SWISS_COLORS.wallLeft}
              strokeWidth={0.6}
              strokeLinejoin="miter"
            />
            <Line
              x1={bLeft[0]}
              y1={bLeft[1]}
              x2={bBot[0]}
              y2={bBot[1]}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
            {(!block.hasNegX || block.diagNegXPosY) && (
              <Line
                x1={tLeft[0]}
                y1={tLeft[1]}
                x2={bLeft[0]}
                y2={bLeft[1]}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
            {block.hasPosX && block.diagPosXPosY && (
              <Line
                x1={tBot[0]}
                y1={tBot[1]}
                x2={bBot[0]}
                y2={bBot[1]}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
          </G>
        )}

        {/* Правая передняя грань (#7A828C) — скрыта, если снизу-справа есть продолжение стены */}
        {showRightFace && (
          <G>
            <Polygon
              points={pointsAttr([tBot, tRight, bRight, bBot])}
              fill={SWISS_COLORS.wallRight}
              stroke={SWISS_COLORS.wallRight}
              strokeWidth={0.6}
              strokeLinejoin="miter"
            />
            <Line
              x1={bBot[0]}
              y1={bBot[1]}
              x2={bRight[0]}
              y2={bRight[1]}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
            {(!block.hasNegY || block.diagPosXNegY) && (
              <Line
                x1={tRight[0]}
                y1={tRight[1]}
                x2={bRight[0]}
                y2={bRight[1]}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
            {!block.hasPosY && (
              <Line
                x1={tBot[0]}
                y1={tBot[1]}
                x2={bBot[0]}
                y2={bBot[1]}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
            {block.hasPosY && block.diagPosXPosY && (
              <Line
                x1={tBot[0]}
                y1={tBot[1]}
                x2={bBot[0]}
                y2={bBot[1]}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
          </G>
        )}

        {/* Верхняя грань стены (#B8BFC7) без внутренних разделительных линий между соседями */}
        <Polygon
          points={pointsAttr([tTop, tRight, tBot, tLeft])}
          fill={SWISS_COLORS.wallTop}
          stroke={SWISS_COLORS.wallTop}
          strokeWidth={0.7}
          strokeLinejoin="miter"
        />
        {!block.hasNegX && (
          <Line
            x1={tTop[0]}
            y1={tTop[1]}
            x2={tLeft[0]}
            y2={tLeft[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        )}
        {!block.hasNegY && (
          <Line
            x1={tTop[0]}
            y1={tTop[1]}
            x2={tRight[0]}
            y2={tRight[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        )}
        {!block.hasPosY && (
          <Line
            x1={tLeft[0]}
            y1={tLeft[1]}
            x2={tBot[0]}
            y2={tBot[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        )}
        {!block.hasPosX && (
          <Line
            x1={tBot[0]}
            y1={tBot[1]}
            x2={tRight[0]}
            y2={tRight[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        )}
      </G>
    );
  };

  // Классический подвижный деревянный портовый ящик в стиле Swiss Sokoban
  const renderWoodenCrate = (box: BoxEntity) => {
    const g = getCubeGeometry(box.pos);
    const bilerp = (
      p00: [number, number],
      p10: [number, number],
      p11: [number, number],
      p01: [number, number],
      u: number,
      v: number,
    ): [number, number] => [
      (1 - u) * (1 - v) * p00[0] +
        u * (1 - v) * p10[0] +
        u * v * p11[0] +
        (1 - u) * v * p01[0],
      (1 - u) * (1 - v) * p00[1] +
        u * (1 - v) * p10[1] +
        u * v * p11[1] +
        (1 - u) * v * p01[1],
    ];

    const m = 0.2;
    const [t00, t10, t11, t01] = g.topFace;
    const topFrame: [number, number][] = [
      bilerp(t00, t10, t11, t01, m, m),
      bilerp(t00, t10, t11, t01, 1 - m, m),
      bilerp(t00, t10, t11, t01, 1 - m, 1 - m),
      bilerp(t00, t10, t11, t01, m, 1 - m),
    ];

    const [l00, l10, l11, l01] = g.leftFace;
    const leftFrame: [number, number][] = [
      bilerp(l00, l10, l11, l01, m, m),
      bilerp(l00, l10, l11, l01, 1 - m, m),
      bilerp(l00, l10, l11, l01, 1 - m, 1 - m),
      bilerp(l00, l10, l11, l01, m, 1 - m),
    ];

    const [r00, r10, r11, r01] = g.rightFace;
    const rightFrame: [number, number][] = [
      bilerp(r00, r10, r11, r01, m, m),
      bilerp(r00, r10, r11, r01, 1 - m, m),
      bilerp(r00, r10, r11, r01, 1 - m, 1 - m),
      bilerp(r00, r10, r11, r01, m, 1 - m),
    ];

    return (
      <G key={`box-${box.id}`}>
        {/* Левая грань ящика (#C4863D) + рама и диагональная распорка */}
        <Polygon
          points={pointsAttr(g.leftFace)}
          fill={SWISS_COLORS.crateLeft}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(leftFrame)}
          fill="none"
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.15}
          strokeLinejoin="round"
        />
        <Line
          x1={leftFrame[3][0]}
          y1={leftFrame[3][1]}
          x2={leftFrame[1][0]}
          y2={leftFrame[1][1]}
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.2}
          strokeLinecap="round"
        />

        {/* Правая грань ящика (#A66D2B) + рама и диагональная распорка */}
        <Polygon
          points={pointsAttr(g.rightFace)}
          fill={SWISS_COLORS.crateRight}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(rightFrame)}
          fill="none"
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.15}
          strokeLinejoin="round"
        />
        <Line
          x1={rightFrame[0][0]}
          y1={rightFrame[0][1]}
          x2={rightFrame[2][0]}
          y2={rightFrame[2][1]}
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.2}
          strokeLinecap="round"
        />

        {/* Верхняя грань ящика (#E0A458) + рама и диагональная распорка */}
        <Polygon
          points={pointsAttr(g.topFace)}
          fill={SWISS_COLORS.crateTop}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(topFrame)}
          fill="none"
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.25}
          strokeLinejoin="round"
        />
        <Line
          x1={topFrame[3][0]}
          y1={topFrame[3][1]}
          x2={topFrame[1][0]}
          y2={topFrame[1][1]}
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.35}
          strokeLinecap="round"
        />
      </G>
    );
  };

  const renderMonsterCube = (monster: MonsterEntity) => {
    const g = getCubeGeometry(monster.pos);

    let ux = 0;
    let uy = 0;
    switch (monster.dir) {
      case 'UP_LEFT':
        ux = -1;
        uy = -1;
        break;
      case 'UP_RIGHT':
        ux = 1;
        uy = -1;
        break;
      case 'DOWN_RIGHT':
        ux = 1;
        uy = 1;
        break;
      case 'DOWN_LEFT':
        ux = -1;
        uy = 1;
        break;
    }

    const px = -uy;
    const py = ux;

    const tip: [number, number] = [
      g.cx + ux * g.cw * 0.52,
      g.topMidY + uy * g.ch * 0.52,
    ];
    const wingLeft: [number, number] = [
      g.cx - ux * g.cw * 0.24 + px * g.cw * 0.32,
      g.topMidY - uy * g.ch * 0.24 + py * g.ch * 0.32,
    ];
    const tailNotch: [number, number] = [
      g.cx - ux * g.cw * 0.08,
      g.topMidY - uy * g.ch * 0.08,
    ];
    const wingRight: [number, number] = [
      g.cx - ux * g.cw * 0.24 - px * g.cw * 0.32,
      g.topMidY - uy * g.ch * 0.24 - py * g.ch * 0.32,
    ];

    return (
      <G key={`monster-${monster.id}`}>
        <Polygon
          points={pointsAttr(g.leftFace)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.rightFace)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.topFace)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Path
          d={`M ${g.cx - g.cw} ${g.topMidY} L ${g.cx} ${g.topMidY + g.ch} L ${g.cx + g.cw} ${g.topMidY} M ${g.cx} ${g.topMidY + g.ch} L ${g.cx} ${g.cy + g.ch}`}
          stroke={SWISS_COLORS.paper}
          strokeWidth={1.3}
          strokeOpacity={0.7}
          fill="none"
        />
        {monster.dir === 'DOWN_LEFT' && (
          <Line
            x1={g.cx - g.cw * 0.72}
            y1={g.topMidY + g.ch * 0.28 + g.wallH * 0.38}
            x2={g.cx - g.cw * 0.22}
            y2={g.topMidY + g.ch * 0.78 + g.wallH * 0.38}
            stroke={SWISS_COLORS.monsterEye}
            strokeWidth={2.6}
            strokeLinecap="round"
          />
        )}
        {monster.dir === 'DOWN_RIGHT' && (
          <Line
            x1={g.cx + g.cw * 0.22}
            y1={g.topMidY + g.ch * 0.78 + g.wallH * 0.38}
            x2={g.cx + g.cw * 0.72}
            y2={g.topMidY + g.ch * 0.28 + g.wallH * 0.38}
            stroke={SWISS_COLORS.monsterEye}
            strokeWidth={2.6}
            strokeLinecap="round"
          />
        )}
        <Polygon
          points={pointsAttr([tip, wingLeft, tailNotch, wingRight])}
          fill={SWISS_COLORS.monsterEye}
        />
      </G>
    );
  };

  const zoomPercent = Math.round(zoom * 100);

  return (
    <View style={styles.outerWrap} onLayout={handleLayout}>
      <GestureDetector gesture={composedGesture}>
        <View style={styles.container}>
          <Svg width={boardSize.w} height={boardSize.h}>
            <G
              transform={`translate(${translateX.toFixed(2)}, ${translateY.toFixed(2)}) scale(${zoom.toFixed(4)})`}
            >
              {/* 1. Пустые ячейки сетки в режиме EDIT */}
              {mode === 'EDIT' &&
                emptyEditSlots.map((slot) => {
                  const { wx, wy } = gridToWorld(slot.x, slot.y, baseStepX);
                  return (
                    <Polygon
                      key={`ghost-${slot.x}-${slot.y}`}
                      points={pointsAttr(
                        diamondPoints(wx, wy, hw * 0.9, hh * 0.9),
                      )}
                      fill="none"
                      stroke={SWISS_COLORS.ghostStroke}
                      strokeWidth={1.2}
                      strokeDasharray="3,3"
                    />
                  );
                })}

              {/* 2. Z-отсортированные плитки пола, мостики, пазы шлагбаумов, муфты и порталы */}
              {groundItems.map((item) =>
                item.kind === 'TILE'
                  ? renderTileNode(item.pos)
                  : renderBridge(
                      item.a,
                      item.b,
                      item.axis,
                      item.barrierChannel,
                    ),
              )}

              {/* 3. Пунктирные сигнальные линии в стиле монтажной схемы (ТОЛЬКО В EDIT) */}
              {mode === 'EDIT' && signalWireLines.length > 0 && (
                <G>
                  {signalWireLines.map((trace) => (
                    <G key={trace.key}>
                      <Polyline
                        points={trace.pointsStr}
                        fill="none"
                        stroke={SWISS_COLORS.white}
                        strokeWidth={3}
                        strokeOpacity={0.65}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      <Polyline
                        points={trace.pointsStr}
                        fill="none"
                        stroke={CHANNEL_COLORS[trace.channel]}
                        strokeWidth={1.6}
                        strokeOpacity={0.85}
                        strokeDasharray="4,3"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </G>
                  ))}
                </G>
              )}

              {/* 4. Нажимные плиты (кнопки PRESSURE_PLATE) поверх колец порталов и сигнальных линий */}
              {sortedPressurePlates.map((plate) => renderPressurePlate(plate))}

              {/* 4b. Пунктирная подсветка доступных для выстрела клеток поверх плиток и нажимных кнопок */}
              {mode === 'PLAY' &&
                selectedPortalColor !== null &&
                validPortalTargets.length > 0 && (
                  <G>
                    {validPortalTargets.map((tgt) => {
                      const { wx: cx, wy: cy } = gridToWorld(
                        tgt.x,
                        tgt.y,
                        baseStepX,
                      );
                      const targetStrokeColor =
                        selectedPortalColor === 'BLUE'
                          ? SWISS_COLORS.bluePortal
                          : SWISS_COLORS.orangePortal;
                      const hasPlateOnTarget =
                        getPressurePlateAt(pressurePlates, tgt) !== null;
                      return (
                        <G key={`portal-target-${tgt.x}-${tgt.y}`}>
                          <Polygon
                            points={pointsAttr(
                              diamondPoints(cx, cy, hw * 0.8, hh * 0.8),
                            )}
                            fill={targetStrokeColor}
                            fillOpacity={0.09}
                            stroke={targetStrokeColor}
                            strokeWidth={2}
                            strokeDasharray="4,3"
                          />
                          {!hasPlateOnTarget && (
                            <Circle
                              cx={cx}
                              cy={cy}
                              r={Math.max(2.4, hw * 0.08)}
                              fill={targetStrokeColor}
                            />
                          )}
                        </G>
                      );
                    })}
                  </G>
                )}

              {/* 5. Трасса проложенного оптоволоконного кабеля, стартовый терминал и центрированные портальные муфты */}
              {mode === 'PLAY' &&
                (cablePath.length > 0 ||
                  cableJacks.length > 0 ||
                  (playerStart !== null && hasTile(tiles, playerStart))) && (
                  <G>
                    {cablePath.map((seg, idx) => {
                      const p1 = gridToWorld(
                        seg.from.x,
                        seg.from.y,
                        baseStepX,
                      );
                      const p2 = gridToWorld(seg.to.x, seg.to.y, baseStepX);
                      return (
                        <Line
                          key={`cable-seg-${idx}`}
                          x1={p1.wx}
                          y1={p1.wy}
                          x2={p2.wx}
                          y2={p2.wy}
                          stroke={SWISS_COLORS.ink}
                          strokeWidth={4}
                          strokeLinecap="round"
                        />
                      );
                    })}
                    {cabledNodePositions.map((node) => {
                      if (
                        hasCableJackAt(cableJacks, node) ||
                        samePos(node, playerStart)
                      ) {
                        return null;
                      }
                      const { wx, wy } = gridToWorld(node.x, node.y, baseStepX);
                      return (
                        <G key={`cable-node-${node.x}-${node.y}`}>
                          <Circle
                            cx={wx}
                            cy={wy}
                            r={4.5}
                            fill={SWISS_COLORS.white}
                          />
                          <Circle
                            cx={wx}
                            cy={wy}
                            r={3.3}
                            fill={SWISS_COLORS.ink}
                          />
                        </G>
                      );
                    })}
                    {playerStart !== null &&
                      hasTile(tiles, playerStart) &&
                      !hasCableJackAt(cableJacks, playerStart) && (() => {
                        const { wx: cx, wy: cy } = gridToWorld(
                          playerStart.x,
                          playerStart.y,
                          baseStepX,
                        );
                        return (
                          <Rect
                            key={`cable-start-${playerStart.x}-${playerStart.y}`}
                            x={cx - 3.5}
                            y={cy - 3.5}
                            width={7}
                            height={7}
                            fill={SWISS_COLORS.white}
                            stroke={SWISS_COLORS.ink}
                            strokeWidth={1.6}
                          />
                        );
                      })()}
                    {cableJacks.map((jackPos, idx) => {
                      if (!hasTile(tiles, jackPos)) return null;
                      const { wx: cx, wy: cy } = gridToWorld(
                        jackPos.x,
                        jackPos.y,
                        baseStepX,
                      );
                      const jackHalf = Math.max(5.2, hw * 0.165);
                      const innerHalf = jackHalf * 0.56;
                      const indicatorColor =
                        idx % 2 === 0
                          ? SWISS_COLORS.orangePortal
                          : SWISS_COLORS.bluePortal;
                      return (
                        <G key={`cable-jack-${jackPos.x}-${jackPos.y}`}>
                          <Rect
                            x={cx - jackHalf}
                            y={cy - jackHalf}
                            width={jackHalf * 2}
                            height={jackHalf * 2}
                            fill={SWISS_COLORS.white}
                            stroke={SWISS_COLORS.ink}
                            strokeWidth={1.8}
                          />
                          <Rect
                            x={cx - innerHalf}
                            y={cy - innerHalf}
                            width={innerHalf * 2}
                            height={innerHalf * 2}
                            fill={indicatorColor}
                            stroke={SWISS_COLORS.ink}
                            strokeWidth={1}
                          />
                        </G>
                      );
                    })}
                  </G>
                )}

              {/* 6. Промежуточные коммутационные узлы (Репитеры) поверх трассы кабеля */}
              {sortedRepeaters.map((rep) => renderRepeaterNode(rep))}

              {/* 7. Интерактивные переключатели мостиков / барьеров в режиме EDGE */}
              {mode === 'EDIT' &&
                activeEditorTool === 'EDGE' &&
                adjacentTilePairs.map((pair) => {
                  const mx = (pair.a.x + pair.b.x) * 0.5;
                  const my = (pair.a.y + pair.b.y) * 0.5;
                  const { wx, wy } = gridToWorld(mx, my, baseStepX);
                  const r = Math.max(7, baseStepX * 0.17);
                  const st = pair.edgeState;

                  if (st.kind === 'BARRIER') {
                    return (
                      <G key={`edge-toggle-${pair.key}`}>
                        <Circle
                          cx={wx}
                          cy={wy}
                          r={r}
                          fill={CHANNEL_COLORS[st.channel]}
                          stroke={SWISS_COLORS.ink}
                          strokeWidth={1.8}
                        />
                        {renderChannelGlyph(
                          wx,
                          wy,
                          r * 0.44,
                          st.channel,
                          SWISS_COLORS.ink,
                          1.6,
                        )}
                      </G>
                    );
                  }

                  const isBridge = st.kind === 'BRIDGE';
                  return (
                    <G key={`edge-toggle-${pair.key}`}>
                      <Circle
                        cx={wx}
                        cy={wy}
                        r={r}
                        fill={isBridge ? SWISS_COLORS.ink : SWISS_COLORS.white}
                        stroke={SWISS_COLORS.ink}
                        strokeWidth={1.8}
                      />
                      <Line
                        x1={wx - r * 0.46}
                        y1={wy}
                        x2={wx + r * 0.46}
                        y2={wy}
                        stroke={
                          isBridge ? SWISS_COLORS.white : SWISS_COLORS.ink
                        }
                        strokeWidth={1.8}
                        strokeLinecap="round"
                      />
                      {!isBridge && (
                        <Line
                          x1={wx}
                          y1={wy - r * 0.46}
                          x2={wx}
                          y2={wy + r * 0.46}
                          stroke={SWISS_COLORS.ink}
                          strokeWidth={1.8}
                          strokeLinecap="round"
                        />
                      )}
                    </G>
                  );
                })}

              {/* 8. Z-отсортированные объёмные объекты (заграждения, стойки, пушка, игрок, ящики, монстры) */}
              {elevatedItems.map((item) => {
                switch (item.kind) {
                  case 'BARRIER_WALL':
                    return renderBarrierWall(
                      item.a,
                      item.axis,
                      item.edgeKey,
                      item.channel,
                      item.openProgress,
                    );
                  case 'WALL_BLOCK':
                    return renderWallSubBlock(item.block);
                  case 'SPOOL_STAND':
                    return renderSpoolStand(item.pos, item.hasMountedSpool);
                  case 'PORTAL_GUN':
                    return renderPortalGunItem(item.pos);
                  case 'SPOOL':
                    return renderFloorSpool(item.pos, item.besidePlayer);
                  case 'PLAYER':
                    return renderPlayerCube(item.pos);
                  case 'CRATE':
                    return renderWoodenCrate(item.box);
                  case 'MONSTER':
                    return renderMonsterCube(item.monster);
                }
              })}
            </G>
          </Svg>
        </View>
      </GestureDetector>

      <Pressable onPress={handleResetCamera} style={styles.cameraPill}>
        <Text style={styles.cameraPillText}>{zoomPercent}% · ⌖</Text>
      </Pressable>
    </View>
  );
};

/**
 * Компактное SVG мини-превью уровня для списка уровней Cablivery.
 */
export const MiniLevelPreview: React.FC<{
  readonly level: LevelData;
  readonly size?: number;
}> = ({ level, size = 56 }) => {
  const stepX = useMemo(() => {
    const span = Math.max(4, level.width + level.height);
    return (size - 8) / span;
  }, [size, level.width, level.height]);
  const stepY = stepX * 0.5;
  const hw = stepX * 0.78;
  const hh = stepY * 0.78;

  const uMid = (level.width - level.height) * 0.5;
  const originX = size * 0.5 - uMid * stepX;
  const originY =
    size * 0.5 - ((level.width + level.height - 2) * stepY) * 0.5;

  const sortedTiles = useMemo(
    () =>
      [...level.tiles].sort((a, b) =>
        a.x + a.y !== b.x + b.y ? a.x + a.y - (b.x + b.y) : a.x - b.x,
      ),
    [level.tiles],
  );

  return (
    <View style={[styles.miniBox, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        {sortedTiles.map((t) => {
          const sx = originX + (t.x - t.y) * stepX;
          const sy = originY + (t.x + t.y) * stepY;
          const isPlayer = samePos(t, level.playerStart);
          const isExit = samePos(t, level.exitPos);
          const isPortalGun = samePos(t, level.portalGunPos);
          const isRepeater = (level.repeaters ?? []).some((r) => samePos(r, t));
          const isStand = (level.spoolStands ?? []).some((s) => samePos(s, t));
          const plate = (level.pressurePlates ?? []).find((p) =>
            samePos(p.pos, t),
          );
          const box = level.boxes.find((b) => samePos(b.pos, t));
          const hasMonster = level.monsters.some((m) => samePos(m.pos, t));

          let fillColor: string = SWISS_COLORS.white;
          if (box?.kind === 'GREEN') fillColor = SWISS_COLORS.crateTop;
          else if (box?.kind === 'RED') fillColor = SWISS_COLORS.wallTop;
          else if (hasMonster) fillColor = SWISS_COLORS.ink;

          return (
            <G key={`mini-${t.x}-${t.y}`}>
              <Polygon
                points={pointsAttr(diamondPoints(sx, sy, hw, hh))}
                fill={fillColor}
                stroke={SWISS_COLORS.ink}
                strokeWidth={0.9}
              />
              {plate && (
                <Polygon
                  points={pointsAttr(
                    diamondPoints(sx, sy, hw * 0.52, hh * 0.52),
                  )}
                  fill={CHANNEL_COLORS[plate.channel]}
                />
              )}
              {isRepeater && (
                <Polygon
                  points={pointsAttr(diamondPoints(sx, sy, hw * 0.5, hh * 0.5))}
                  fill={SWISS_COLORS.orangePortal}
                />
              )}
              {isStand && (
                <Line
                  x1={sx}
                  y1={sy + hh * 0.2}
                  x2={sx}
                  y2={sy - hh * 0.85}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.3}
                />
              )}
              {isPortalGun && (
                <G>
                  <Circle
                    cx={sx - hw * 0.2}
                    cy={sy}
                    r={Math.max(1.2, hw * 0.24)}
                    fill={SWISS_COLORS.orangePortal}
                  />
                  <Circle
                    cx={sx + hw * 0.2}
                    cy={sy}
                    r={Math.max(1.2, hw * 0.24)}
                    fill={SWISS_COLORS.bluePortal}
                  />
                </G>
              )}
              {isPlayer && (
                <Circle
                  cx={sx}
                  cy={sy}
                  r={Math.max(1.4, hw * 0.34)}
                  fill={SWISS_COLORS.ink}
                />
              )}
              {isExit && (
                <Circle
                  cx={sx}
                  cy={sy}
                  r={Math.max(1.4, hw * 0.34)}
                  fill={
                    level.exitChannel
                      ? CHANNEL_COLORS[level.exitChannel]
                      : SWISS_COLORS.bluePortal
                  }
                />
              )}
            </G>
          );
        })}

        {(level.barriers ?? []).map((br) => {
          const parsed = parseEdgeKey(br.key);
          if (!parsed) return null;
          const mx = (parsed[0].x + parsed[1].x) * 0.5;
          const my = (parsed[0].y + parsed[1].y) * 0.5;
          const sx = originX + (mx - my) * stepX;
          const sy = originY + (mx + my) * stepY;
          return (
            <Circle
              key={`mini-br-${br.key}`}
              cx={sx}
              cy={sy}
              r={Math.max(1.3, hw * 0.28)}
              fill={CHANNEL_COLORS[br.channel]}
              stroke={SWISS_COLORS.ink}
              strokeWidth={0.8}
            />
          );
        })}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrap: {
    flex: 1,
    width: '100%',
    backgroundColor: SWISS_COLORS.paper,
    position: 'relative',
  },
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: SWISS_COLORS.paper,
  },
  cameraPill: {
    position: 'absolute',
    top: 8,
    right: 12,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderWidth: 1.5,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  cameraPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.4,
  },
  miniBox: {
    backgroundColor: SWISS_COLORS.paper,
    borderWidth: 1.5,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
