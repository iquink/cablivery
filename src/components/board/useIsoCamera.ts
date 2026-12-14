import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  EditorTool,
  GridDirection,
  GridPos,
  StudioMode,
} from '../../types/game';
import {
  areOrthogonalNeighbors,
  hasTile,
  isInBounds,
  samePos,
} from '../../core';
import {
  CAMERA_FOLLOW_DURATION_MS,
  CAMERA_SAFE_PAD_X,
  CAMERA_SAFE_PAD_Y,
  computeDioramaWorldBounds,
  DioramaBounds,
  clamp,
  gridToWorld,
  MAX_ZOOM,
  MIN_ZOOM,
  screenPointToIsoGrid,
} from './isoMath';
import { AdjacentTilePair } from './sceneGraph';

/** Выдержка удержания 1 пальца до активации панорамирования камеры (мс). */
const HOLD_PAN_ACTIVATION_MS = 200;
/** Дополнительная выдержка без сдвига в EDIT до удаления объекта (итого ~420 мс). */
const EDIT_LONG_PRESS_EXTRA_MS = 220;
/** Порог смещения (px), отличающий начало перетаскивания камеры от статичного удержания в EDIT. */
const HOLD_PAN_DRAG_SLOP_PX = 8;
/** Защитное окно после зума или перетаскивания камеры (мс), блокирующее ложный тап/свайп при отпускании пальца. */
const CAMERA_GESTURE_COOLDOWN_MS = 180;

export interface UseIsoCameraParams {
  readonly mode: StudioMode;
  readonly levelKey: string;
  readonly editOriginShift: GridPos;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly GridPos[];
  readonly playerPos: GridPos | null;
  readonly activeEditorTool: EditorTool;
  readonly adjacentTilePairs: readonly AdjacentTilePair[];
  readonly onSwipeDirection?: (direction: GridDirection) => void;
  readonly onTapCell?: (pos: GridPos) => void;
  readonly onTapOutsideCell?: () => void;
  readonly onLongPressCell?: (pos: GridPos) => void;
  readonly onToggleEdge?: (a: GridPos, b: GridPos) => void;
}

export interface UseIsoCameraResult {
  readonly boardSize: { readonly w: number; readonly h: number };
  readonly baseStepX: number;
  readonly baseStepY: number;
  readonly zoom: number;
  readonly zoomPercent: number;
  readonly translateX: number;
  readonly translateY: number;
  readonly selectedEdgeStart: GridPos | null;
  readonly composedGesture: ReturnType<typeof Gesture.Simultaneous>;
  readonly handleLayout: (e: LayoutChangeEvent) => void;
  readonly handleResetCamera: () => void;
}

/**
 * Управляет изометрической камерой, жестами 1/2 пальцев и обратным преобразованием координат.
 *
 * Ключевые проектные решения:
 * 1. Синхронная компенсация `editOriginShift` прямо во время рендера:
 *    при авторасширении сетки влево (`x === 0`) или вверх (`y === 0`) все плитки получают сдвиг `(+1, 0)` / `(0, +1)`.
 *    Если бы камера догоняла этот сдвиг через `useEffect`, один кадр сцена бы дёргалась под пальцем.
 *    Обновление `camWorld` на этапе рендера заставляет React пересчитать `translateX/translateY` до коммита в SVG.
 * 2. Умное автоследование в `PLAY`:
 *    если вся диорама целиком помещается во вьюпорт (`fitsEntirely === true`), камера стоит неподвижно по центру;
 *    если карта шире или выше экрана — камера плавно ведёт игрока с зажимом (`clamp`) по краям диорамы.
 * 3. Разведение жестов и защита от ложных касаний (`lastCameraGestureTsRef`):
 *    - масштабирование: щипок двумя пальцами (`Pinch`);
 *    - панорамирование камеры: удержание 1 пальца (`HOLD_PAN_ACTIVATION_MS`) и перетаскивание (`holdDragPan`);
 *    - ход в `PLAY`: быстрый свайп 1 пальцем (`oneFingerSwipe`), конкурирующий с `holdDragPan` через `Gesture.Race`;
 *    - тап (`tap`) и удаление объекта долгим нажатием в `EDIT` (статичное удержание без сдвига).
 *    После завершения зума или панорамирования действует окно блокировки (`CAMERA_GESTURE_COOLDOWN_MS`),
 *    чтобы отпускание пальца никогда не вызывало случайный ход или тап.
 */
export function useIsoCamera({
  mode,
  levelKey,
  editOriginShift,
  width,
  height,
  tiles,
  playerPos,
  activeEditorTool,
  adjacentTilePairs,
  onSwipeDirection,
  onTapCell,
  onTapOutsideCell,
  onLongPressCell,
  onToggleEdge,
}: UseIsoCameraParams): UseIsoCameraResult {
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

  const computePlayerFocusWorld = useCallback((pos: GridPos, stepX: number) => {
    const { wx, wy } = gridToWorld(pos.x, pos.y, stepX);
    return { x: wx, y: wy - stepX * 0.2 };
  }, []);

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

  // Синхронная компенсация сдвига сетки при авторасширении левого/верхнего края в EDIT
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

  // Живые рефы гарантируют, что обработчики жестов всегда читают актуальную камеру без пересоздания Gesture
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
  const panStartTranslationRef = useRef<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const isMultiTouchingRef = useRef<boolean>(false);
  const isHoldPanningRef = useRef<boolean>(false);
  const holdPanMovedRef = useRef<boolean>(false);
  const editLongPressFiredRef = useRef<boolean>(false);
  const editLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const lastCameraGestureTsRef = useRef<number>(0);
  const prevModeRef = useRef<StudioMode>(mode);
  const prevEditFitKeyRef = useRef<string | null>(null);

  const clearEditLongPressTimer = useCallback(() => {
    if (editLongPressTimerRef.current !== null) {
      clearTimeout(editLongPressTimerRef.current);
      editLongPressTimerRef.current = null;
    }
  }, []);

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

  useEffect(
    () => () => {
      cancelCameraAnimation();
      clearEditLongPressTimer();
    },
    [cancelCameraAnimation, clearEditLongPressTimer],
  );

  const playerX = playerPos?.x ?? null;
  const playerY = playerPos?.y ?? null;

  // Переключение режимов EDIT <-> PLAY и вписывание сетки при смене уровня / ручном ресайзе
  useEffect(() => {
    const modeJustSwitchedToPlay =
      prevModeRef.current !== 'PLAY' && mode === 'PLAY';
    const modeJustSwitchedToEdit =
      prevModeRef.current !== 'EDIT' && mode === 'EDIT';
    prevModeRef.current = mode;

    if (mode === 'EDIT') {
      const fitKey = `${levelKey}:${Math.round(boardSize.w)}x${Math.round(boardSize.h)}`;
      if (!modeJustSwitchedToEdit && prevEditFitKeyRef.current === fitKey) {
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
    // Шаги игрока обрабатываются отдельным эффектом автоследования ниже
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

  // Плавное автоследование за игроком в PLAY (только если карта выходит за границы экрана)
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

  const screenToGridCoords = useCallback((sx: number, sy: number) => {
    const { w, h, baseStepX: stepX } = viewportRef.current;
    return screenPointToIsoGrid(
      sx,
      sy,
      w,
      h,
      camWorldRef.current.x,
      camWorldRef.current.y,
      zoomRef.current,
      stepX,
    );
  }, []);

  const handleTapPoint = useCallback(
    (sx: number, sy: number) => {
      const { fx, fy } = screenToGridCoords(sx, sy);

      // В инструменте EDGE поддерживается как прямой тап по кружку между плитками,
      // так и последовательное выделение двух соседних плиток.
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
        if (mode === 'PLAY') {
          onTapOutsideCell?.();
        }
        return;
      }

      // Манхэттенская норма <= 0.9 точно соответствует ромбовидной форме изометрической клетки
      if (Math.abs(fx - gx) + Math.abs(fy - gy) > 0.9) {
        if (mode === 'PLAY') {
          onTapOutsideCell?.();
        }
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
      onTapOutsideCell,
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
      if (Math.hypot(tx, ty) < 20) return;
      if (Math.abs(tx) < 4 || Math.abs(ty) < 4) return;

      // Квадрант диагонального свайпа однозначно определяет ось изометрической сетки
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

  const composedGesture = useMemo(() => {
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart(() => {
        cancelCameraAnimation();
        clearEditLongPressTimer();
        isMultiTouchingRef.current = true;
        isHoldPanningRef.current = false;
        lastCameraGestureTsRef.current = Date.now();
        pinchStartZoomRef.current = zoomRef.current;
      })
      .onUpdate((e) => {
        lastCameraGestureTsRef.current = Date.now();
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
        lastCameraGestureTsRef.current = Date.now();
      })
      .onFinalize(() => {
        if (isMultiTouchingRef.current) {
          isMultiTouchingRef.current = false;
          lastCameraGestureTsRef.current = Date.now();
        }
      });

    // Панорамирование камеры: удержание 1 пальца (HOLD_PAN_ACTIVATION_MS) и перетаскивание.
    // Быстрый свайп смещает палец до истечения таймера и отклоняет этот жест, не мешая ходу игрока.
    const holdDragPan = Gesture.Pan()
      .runOnJS(true)
      .minPointers(1)
      .maxPointers(1)
      .activateAfterLongPress(HOLD_PAN_ACTIVATION_MS)
      .onStart((e) => {
        if (isMultiTouchingRef.current) {
          return;
        }
        cancelCameraAnimation();
        clearEditLongPressTimer();
        isHoldPanningRef.current = true;
        holdPanMovedRef.current = false;
        editLongPressFiredRef.current = false;
        lastCameraGestureTsRef.current = Date.now();
        panStartCamRef.current = { ...camWorldRef.current };
        panStartTranslationRef.current = {
          x: e.translationX,
          y: e.translationY,
        };

        // В EDIT статичное удержание без сдвига по-прежнему удаляет объект (например, монстра),
        // а начало перетаскивания отменяет таймер удаления и переводит жест в панораму камеры.
        if (mode === 'EDIT') {
          const startX = e.x;
          const startY = e.y;
          editLongPressTimerRef.current = setTimeout(() => {
            editLongPressTimerRef.current = null;
            if (
              !isHoldPanningRef.current ||
              holdPanMovedRef.current ||
              isMultiTouchingRef.current
            ) {
              return;
            }
            editLongPressFiredRef.current = true;
            lastCameraGestureTsRef.current = Date.now();
            handleLongPressPoint(startX, startY);
          }, EDIT_LONG_PRESS_EXTRA_MS);
        }
      })
      .onUpdate((e) => {
        if (
          !isHoldPanningRef.current ||
          isMultiTouchingRef.current ||
          editLongPressFiredRef.current
        ) {
          return;
        }
        lastCameraGestureTsRef.current = Date.now();
        let deltaTx = e.translationX - panStartTranslationRef.current.x;
        let deltaTy = e.translationY - panStartTranslationRef.current.y;

        if (!holdPanMovedRef.current) {
          if (Math.hypot(deltaTx, deltaTy) <= HOLD_PAN_DRAG_SLOP_PX) {
            // В EDIT гасим микродрожание пальца до явного сдвига, чтобы не сбивать долгое нажатие
            if (mode === 'EDIT') {
              return;
            }
          } else {
            holdPanMovedRef.current = true;
            clearEditLongPressTimer();
            if (mode === 'EDIT') {
              panStartCamRef.current = { ...camWorldRef.current };
              panStartTranslationRef.current = {
                x: e.translationX,
                y: e.translationY,
              };
              deltaTx = 0;
              deltaTy = 0;
            }
          }
        }

        const curZ = zoomRef.current;
        const rawX = panStartCamRef.current.x - deltaTx / curZ;
        const rawY = panStartCamRef.current.y - deltaTy / curZ;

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
        clearEditLongPressTimer();
        if (isHoldPanningRef.current) {
          isHoldPanningRef.current = false;
          lastCameraGestureTsRef.current = Date.now();
        }
        holdPanMovedRef.current = false;
        editLongPressFiredRef.current = false;
      })
      .onFinalize(() => {
        clearEditLongPressTimer();
        if (isHoldPanningRef.current) {
          isHoldPanningRef.current = false;
          lastCameraGestureTsRef.current = Date.now();
        }
        holdPanMovedRef.current = false;
        editLongPressFiredRef.current = false;
      });

    const tap = Gesture.Tap()
      .runOnJS(true)
      .maxDistance(8)
      .onEnd((e, success) => {
        if (
          !success ||
          isMultiTouchingRef.current ||
          isHoldPanningRef.current ||
          Date.now() - lastCameraGestureTsRef.current <
            CAMERA_GESTURE_COOLDOWN_MS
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
        .onEnd((e, success) => {
          if (
            !success ||
            isMultiTouchingRef.current ||
            isHoldPanningRef.current ||
            Date.now() - lastCameraGestureTsRef.current <
              CAMERA_GESTURE_COOLDOWN_MS
          ) {
            return;
          }
          handleSwipe(e.translationX, e.translationY);
        });

      // Race: быстрый свайп активирует oneFingerSwipe раньше 200 мс и отменяет holdDragPan;
      // удержание 1 пальца >= 200 мс активирует holdDragPan и отменяет oneFingerSwipe и tap.
      return Gesture.Simultaneous(
        pinch,
        Gesture.Exclusive(Gesture.Race(holdDragPan, oneFingerSwipe), tap),
      );
    }

    return Gesture.Simultaneous(pinch, Gesture.Exclusive(holdDragPan, tap));
  }, [
    mode,
    cancelCameraAnimation,
    clearEditLongPressTimer,
    clampCameraForPlay,
    handleTapPoint,
    handleSwipe,
    handleLongPressPoint,
  ]);

  const translateX = boardSize.w * 0.5 - camWorld.x * zoom;
  const translateY = boardSize.h * 0.5 - camWorld.y * zoom;
  const zoomPercent = Math.round(zoom * 100);

  return {
    boardSize,
    baseStepX,
    baseStepY,
    zoom,
    zoomPercent,
    translateX,
    translateY,
    selectedEdgeStart,
    composedGesture,
    handleLayout,
    handleResetCamera,
  };
}
