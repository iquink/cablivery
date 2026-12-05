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
  Rect,
} from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  BoxEntity,
  CableSegment,
  EdgeKey,
  EditorTool,
  GridDirection,
  GridPos,
  LevelData,
  MonsterEntity,
  PortalColor,
  PortalPair,
  RepeaterNode,
  StudioMode,
} from '../types/game';
import {
  areOrthogonalNeighbors,
  hasCableJackAt,
  hasEdge,
  hasTile,
  isInBounds,
  makeEdgeKey,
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
  orangePortal: '#FF5500',
  bluePortal: '#0066FF',
  monsterEye: '#FF331F',
  ghostStroke: '#9E9E96',
  lockedStroke: '#8A8A82',
  lockedFill: '#EAEAE2',
} as const;

const TILE_RATIO = 0.72;
const BRIDGE_HALF_WIDTH = 0.23;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 1.25;
const CAMERA_FOLLOW_DURATION_MS = 250;

export interface IsoBoardProps {
  readonly mode: StudioMode;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly GridPos[];
  readonly edges: readonly EdgeKey[];
  readonly playerStart?: GridPos | null;
  readonly playerPos: GridPos | null;
  readonly exitPos: GridPos | null;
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
    };

type ElevatedRenderItem =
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
      readonly kind: 'BOX';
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

export const IsoBoard: React.FC<IsoBoardProps> = ({
  mode,
  width,
  height,
  tiles,
  edges,
  playerStart = null,
  playerPos,
  exitPos,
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

  const computeGridCenterWorld = useCallback(
    (gridW: number, gridH: number, stepX: number) => {
      const midX = (gridW - 1) * 0.5;
      const midY = (gridH - 1) * 0.5;
      const { wx, wy } = gridToWorld(midX, midY, stepX);
      return { x: wx, y: wy - stepX * 0.14 };
    },
    [],
  );

  const computePlayerFocusWorld = useCallback(
    (pos: GridPos, stepX: number) => {
      const { wx, wy } = gridToWorld(pos.x, pos.y, stepX);
      return { x: wx, y: wy - stepX * 0.2 };
    },
    [],
  );

  const [zoom, setZoom] = useState<number>(1);
  const [camWorld, setCamWorld] = useState<{ x: number; y: number }>(() =>
    playerPos
      ? computePlayerFocusWorld(playerPos, 42)
      : computeGridCenterWorld(width, height, 42),
  );

  // Живые ссылки для точного обратного преобразования тапов без устаревших замыканий
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const camWorldRef = useRef(camWorld);
  camWorldRef.current = camWorld;
  const viewportRef = useRef({ w: boardSize.w, h: boardSize.h, baseStepX });
  viewportRef.current = { w: boardSize.w, h: boardSize.h, baseStepX };

  const animFrameRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const panStartCamRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isMultiTouchingRef = useRef<boolean>(false);
  const lastMultiTouchTsRef = useRef<number>(0);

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

      if (immediate || dist < 1) {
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

  useEffect(() => {
    if (mode === 'PLAY' && playerX !== null && playerY !== null) {
      const target = computePlayerFocusWorld(
        { x: playerX, y: playerY },
        baseStepX,
      );
      animateCameraTo(target.x, target.y);
    }
  }, [mode, playerX, playerY, baseStepX, computePlayerFocusWorld, animateCameraTo]);

  useEffect(() => {
    if (mode === 'EDIT') {
      const center = computeGridCenterWorld(width, height, baseStepX);
      animateCameraTo(center.x, center.y);
      const fitZoom = clamp(
        (boardSize.w - 32) / (Math.max(4, width + height) * baseStepX),
        MIN_ZOOM,
        1.0,
      );
      zoomRef.current = fitZoom;
      setZoom(fitZoom);
    }
  }, [mode, width, height, baseStepX, boardSize.w, computeGridCenterWorld, animateCameraTo]);

  const handleResetCamera = useCallback(() => {
    if (mode === 'PLAY' && playerPos) {
      zoomRef.current = 1;
      setZoom(1);
      const target = computePlayerFocusWorld(playerPos, baseStepX);
      animateCameraTo(target.x, target.y);
    } else {
      const fitZoom = clamp(
        (boardSize.w - 32) / (Math.max(4, width + height) * baseStepX),
        MIN_ZOOM,
        1.0,
      );
      zoomRef.current = fitZoom;
      setZoom(fitZoom);
      const center = computeGridCenterWorld(width, height, baseStepX);
      animateCameraTo(center.x, center.y);
    }
  }, [
    mode,
    playerPos,
    baseStepX,
    boardSize.w,
    width,
    height,
    computePlayerFocusWorld,
    computeGridCenterWorld,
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

  const adjacentTilePairs = useMemo(() => {
    const pairs: {
      a: GridPos;
      b: GridPos;
      axis: 'X' | 'Y';
      connected: boolean;
      key: string;
    }[] = [];

    for (const t of tiles) {
      const right: GridPos = { x: t.x + 1, y: t.y };
      if (hasTile(tiles, right)) {
        pairs.push({
          a: t,
          b: right,
          axis: 'X',
          connected: hasEdge(edges, t, right),
          key: makeEdgeKey(t, right),
        });
      }
      const down: GridPos = { x: t.x, y: t.y + 1 };
      if (hasTile(tiles, down)) {
        pairs.push({
          a: t,
          b: down,
          axis: 'Y',
          connected: hasEdge(edges, t, down),
          key: makeEdgeKey(t, down),
        });
      }
    }
    return pairs;
  }, [tiles, edges]);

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
      if (pair.connected) {
        items.push({
          kind: 'BRIDGE',
          depth: pair.a.x + pair.a.y + 0.5,
          tie: pair.a.x + (pair.axis === 'X' ? 0.25 : -0.25),
          a: pair.a,
          b: pair.b,
          axis: pair.axis,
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

  const isExitLocked = useMemo(
    () => mode === 'PLAY' && repeaters.some((r) => !r.isConnected),
    [mode, repeaters],
  );

  const elevatedItems = useMemo<ElevatedRenderItem[]>(() => {
    const items: ElevatedRenderItem[] = [];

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

    if (mode === 'PLAY' && !hasSpool && spoolPos && hasTile(tiles, spoolPos)) {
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

    for (const box of boxes) {
      if (hasTile(tiles, box.pos)) {
        items.push({
          kind: 'BOX',
          depth: box.pos.x + box.pos.y,
          tie: box.pos.x + 0.01,
          box,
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
    mode,
    hasPortalGun,
    portalGunPos,
    hasSpool,
    spoolPos,
    playerPos,
    boxes,
    monsters,
    tiles,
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
        const nextCam = {
          x: panStartCamRef.current.x - e.translationX / curZ,
          y: panStartCamRef.current.y - e.translationY / curZ,
        };
        camWorldRef.current = nextCam;
        setCamWorld(nextCam);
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
    handleTapPoint,
    handleSwipe,
    handleLongPressPoint,
  ]);

  const hw = baseStepX * TILE_RATIO;
  const hh = baseStepY * TILE_RATIO;
  const slabDepth = Math.max(4.5, hh * 0.3);
  const bridgeDepth = Math.max(3.4, slabDepth * 0.72);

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

    const isStartShield = samePos(pos, playerStart);
    const isExit = samePos(pos, exitPos);
    const isOrangePortal = samePos(pos, portals.orange);
    const isBluePortal = samePos(pos, portals.blue);
    const hasJack = mode === 'PLAY' && hasCableJackAt(cableJacks, pos);
    const isValidPortalTarget =
      mode === 'PLAY' &&
      selectedPortalColor !== null &&
      validPortalTargets.some((t) => samePos(t, pos));
    const isEdgeSelected =
      mode === 'EDIT' &&
      activeEditorTool === 'EDGE' &&
      samePos(pos, selectedEdgeStart);

    const targetStrokeColor =
      selectedPortalColor === 'BLUE'
        ? SWISS_COLORS.bluePortal
        : SWISS_COLORS.orangePortal;

    const jackX = cx + hw * 0.34;
    const jackY = cy + hh * 0.14;
    const jackHalf = Math.max(4, hw * 0.13);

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

        {isStartShield && mode === 'PLAY' && (
          <Rect
            x={cx - hw * 0.42 - 3.5}
            y={cy - hh * 0.18 - 3.5}
            width={7}
            height={7}
            fill={SWISS_COLORS.white}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.6}
          />
        )}

        {isEdgeSelected && (
          <Polygon
            points={pointsAttr(diamondPoints(cx, cy, hw * 0.78, hh * 0.78))}
            fill="none"
            stroke={SWISS_COLORS.orangePortal}
            strokeWidth={2}
          />
        )}

        {/* Выход EXIT: LOCKED (серый пунктир + крест/замок) либо UNLOCKED (контрастная чёрная мишень) */}
        {isExit &&
          (isExitLocked ? (
            <G>
              <Polygon
                points={pointsAttr(diamondPoints(cx, cy, hw * 0.62, hh * 0.62))}
                fill={SWISS_COLORS.lockedFill}
                stroke={SWISS_COLORS.lockedStroke}
                strokeWidth={1.8}
                strokeDasharray="4,3"
                strokeLinejoin="miter"
              />
              <Polygon
                points={pointsAttr(diamondPoints(cx, cy, hw * 0.36, hh * 0.36))}
                fill="none"
                stroke={SWISS_COLORS.lockedStroke}
                strokeWidth={1.4}
                strokeDasharray="3,2"
              />
              <Line
                x1={cx - hw * 0.19}
                y1={cy - hh * 0.19}
                x2={cx + hw * 0.19}
                y2={cy + hh * 0.19}
                stroke="#64645C"
                strokeWidth={2}
                strokeLinecap="round"
              />
              <Line
                x1={cx + hw * 0.19}
                y1={cy - hh * 0.19}
                x2={cx - hw * 0.19}
                y2={cy + hh * 0.19}
                stroke="#64645C"
                strokeWidth={2}
                strokeLinecap="round"
              />
            </G>
          ) : (
            <G>
              <Polygon
                points={pointsAttr(diamondPoints(cx, cy, hw * 0.62, hh * 0.62))}
                fill="none"
                stroke={SWISS_COLORS.ink}
                strokeWidth={2.2}
                strokeLinejoin="miter"
              />
              <Polygon
                points={pointsAttr(diamondPoints(cx, cy, hw * 0.38, hh * 0.38))}
                fill="none"
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.7}
                strokeLinejoin="miter"
              />
              <Polygon
                points={pointsAttr(diamondPoints(cx, cy, hw * 0.19, hh * 0.19))}
                fill={SWISS_COLORS.ink}
              />
            </G>
          ))}

        {hasJack && (
          <G>
            <Line
              x1={cx}
              y1={cy}
              x2={jackX}
              y2={jackY}
              stroke={SWISS_COLORS.ink}
              strokeWidth={3}
              strokeLinecap="round"
            />
            <Rect
              x={jackX - jackHalf}
              y={jackY - jackHalf}
              width={jackHalf * 2}
              height={jackHalf * 2}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.8}
            />
            <Rect
              x={jackX - jackHalf * 0.42}
              y={jackY - jackHalf * 0.42}
              width={jackHalf * 0.84}
              height={jackHalf * 0.84}
              fill={SWISS_COLORS.orangePortal}
            />
          </G>
        )}

        {isOrangePortal && (
          <G>
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.5}
              ry={hh * 0.5}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={5.2}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.5}
              ry={hh * 0.5}
              fill="none"
              stroke={SWISS_COLORS.orangePortal}
              strokeWidth={3}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.24}
              ry={hh * 0.24}
              fill="none"
              stroke={SWISS_COLORS.orangePortal}
              strokeWidth={1.4}
              strokeDasharray="3,2"
            />
          </G>
        )}

        {isBluePortal && (
          <G>
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.5}
              ry={hh * 0.5}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={5.2}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.5}
              ry={hh * 0.5}
              fill="none"
              stroke={SWISS_COLORS.bluePortal}
              strokeWidth={3}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.24}
              ry={hh * 0.24}
              fill="none"
              stroke={SWISS_COLORS.bluePortal}
              strokeWidth={1.4}
              strokeDasharray="3,2"
            />
          </G>
        )}

        {isValidPortalTarget && (
          <G>
            <Polygon
              points={pointsAttr(diamondPoints(cx, cy, hw * 0.78, hh * 0.78))}
              fill={targetStrokeColor}
              fillOpacity={0.08}
              stroke={targetStrokeColor}
              strokeWidth={1.8}
              strokeDasharray="4,3"
            />
            <Circle
              cx={cx}
              cy={cy}
              r={Math.max(2.4, hw * 0.08)}
              fill={targetStrokeColor}
            />
          </G>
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

  const renderBridge = (a: GridPos, b: GridPos, axis: 'X' | 'Y') => {
    const { wx: ax, wy: ay } = gridToWorld(a.x, a.y, baseStepX);
    const t0 = TILE_RATIO * 0.5;
    const t1 = 1 - TILE_RATIO * 0.5;
    const bw = BRIDGE_HALF_WIDTH;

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

  const renderBoxCube = (box: BoxEntity) => {
    const g = getCubeGeometry(box.pos);
    const isGreen = box.kind === 'GREEN';
    const topFill = isGreen ? SWISS_COLORS.greenTop : SWISS_COLORS.redTop;
    const leftFill = isGreen ? SWISS_COLORS.greenLeft : SWISS_COLORS.redLeft;
    const rightFill = isGreen ? SWISS_COLORS.greenRight : SWISS_COLORS.redRight;

    const ax = g.cw * 0.44;
    const ay = g.ch * 0.44;

    return (
      <G key={`box-${box.id}`}>
        <Polygon
          points={pointsAttr(g.leftFace)}
          fill={leftFill}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.rightFace)}
          fill={rightFill}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.topFace)}
          fill={topFill}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {isGreen ? (
          <G>
            <Line
              x1={g.cx - ax * 0.85}
              y1={g.topMidY - ay * 0.85}
              x2={g.cx + ax * 0.85}
              y2={g.topMidY + ay * 0.85}
              stroke={SWISS_COLORS.white}
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            <Line
              x1={g.cx + ax * 0.85}
              y1={g.topMidY - ay * 0.85}
              x2={g.cx - ax * 0.85}
              y2={g.topMidY + ay * 0.85}
              stroke={SWISS_COLORS.white}
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            <Polygon
              points={pointsAttr(
                diamondPoints(g.cx, g.topMidY, g.cw * 0.2, g.ch * 0.2),
              )}
              fill={topFill}
              stroke={SWISS_COLORS.white}
              strokeWidth={1.5}
            />
          </G>
        ) : (
          <G>
            <Polygon
              points={pointsAttr(
                diamondPoints(g.cx, g.topMidY, g.cw * 0.56, g.ch * 0.56),
              )}
              fill="none"
              stroke={SWISS_COLORS.white}
              strokeWidth={1.5}
            />
            <Line
              x1={g.cx - g.cw * 0.36}
              y1={g.topMidY}
              x2={g.cx + g.cw * 0.36}
              y2={g.topMidY}
              stroke={SWISS_COLORS.white}
              strokeWidth={2}
              strokeLinecap="round"
            />
            <Line
              x1={g.cx}
              y1={g.topMidY - g.ch * 0.36}
              x2={g.cx}
              y2={g.topMidY + g.ch * 0.36}
              stroke={SWISS_COLORS.white}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </G>
        )}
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

              {/* 2. Z-отсортированные плитки пола, мостики, муфты и порталы */}
              {groundItems.map((item) =>
                item.kind === 'TILE'
                  ? renderTileNode(item.pos)
                  : renderBridge(item.a, item.b, item.axis),
              )}

              {/* 3. Трасса проложенного оптоволоконного кабеля на поверхности */}
              {mode === 'PLAY' && cablePath.length > 0 && (
                <G>
                  {cablePath.map((seg, idx) => {
                    const p1 = gridToWorld(seg.from.x, seg.from.y, baseStepX);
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
                </G>
              )}

              {/* 4. Промежуточные коммутационные узлы (Репитеры) поверх трассы кабеля */}
              {sortedRepeaters.map((rep) => renderRepeaterNode(rep))}

              {/* 5. Интерактивные переключатели мостиков в режиме EDGE */}
              {mode === 'EDIT' &&
                activeEditorTool === 'EDGE' &&
                adjacentTilePairs.map((pair) => {
                  const mx = (pair.a.x + pair.b.x) * 0.5;
                  const my = (pair.a.y + pair.b.y) * 0.5;
                  const { wx, wy } = gridToWorld(mx, my, baseStepX);
                  const r = Math.max(6.5, baseStepX * 0.16);
                  return (
                    <G key={`edge-toggle-${pair.key}`}>
                      <Circle
                        cx={wx}
                        cy={wy}
                        r={r}
                        fill={
                          pair.connected ? SWISS_COLORS.ink : SWISS_COLORS.white
                        }
                        stroke={SWISS_COLORS.ink}
                        strokeWidth={1.8}
                      />
                      <Line
                        x1={wx - r * 0.46}
                        y1={wy}
                        x2={wx + r * 0.46}
                        y2={wy}
                        stroke={
                          pair.connected ? SWISS_COLORS.white : SWISS_COLORS.ink
                        }
                        strokeWidth={1.8}
                        strokeLinecap="round"
                      />
                      {!pair.connected && (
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

              {/* 6. Z-отсортированные объёмные объекты (катушка на полу, игрок, ящики, монстры) */}
              {elevatedItems.map((item) => {
                switch (item.kind) {
                  case 'PORTAL_GUN':
                    return renderPortalGunItem(item.pos);
                  case 'SPOOL':
                    return renderFloorSpool(item.pos, item.besidePlayer);
                  case 'PLAYER':
                    return renderPlayerCube(item.pos);
                  case 'BOX':
                    return renderBoxCube(item.box);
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
          const box = level.boxes.find((b) => samePos(b.pos, t));
          const hasMonster = level.monsters.some((m) => samePos(m.pos, t));

          let fillColor: string = SWISS_COLORS.white;
          if (box?.kind === 'GREEN') fillColor = SWISS_COLORS.greenTop;
          else if (box?.kind === 'RED') fillColor = SWISS_COLORS.redTop;
          else if (hasMonster) fillColor = SWISS_COLORS.ink;

          return (
            <G key={`mini-${t.x}-${t.y}`}>
              <Polygon
                points={pointsAttr(diamondPoints(sx, sy, hw, hh))}
                fill={fillColor}
                stroke={SWISS_COLORS.ink}
                strokeWidth={0.9}
              />
              {isRepeater && (
                <Polygon
                  points={pointsAttr(diamondPoints(sx, sy, hw * 0.5, hh * 0.5))}
                  fill={SWISS_COLORS.orangePortal}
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
                  fill={SWISS_COLORS.bluePortal}
                />
              )}
            </G>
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
