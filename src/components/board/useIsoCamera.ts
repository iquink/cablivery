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

/** Максимальное смещение (px), при котором касание считается тапом или статичным долгим тапом. */
const TAP_MAX_DISTANCE_PX = 10;
/** Минимальная длина свайпа-шага в PLAY (px). */
const SWIPE_MIN_DISTANCE_PX = 20;
/** Выдержка статичного долгого тапа в EDIT (например, удаление монстра) без сдвига пальца. */
const EDIT_LONG_PRESS_DURATION_MS = 420;
/** Защитное окно (мс) после 2-пальцевого жеста, блокирующее ложный тап/свайп при неодновременном снятии пальцев. */
const MULTI_TOUCH_COOLDOWN_MS = 180;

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
 * 3. Строгое разделение жестов 1 и 2 пальцев без инерции в `PLAY` и `EDIT`:
 *    - 2 пальца (камера): совместные `Pinch` (масштабирование с удержанием мировой точки под фокальным
 *      центром между пальцами и одновременным доведением) и `twoFingerPan` (параллельный сдвиг двумя пальцами).
 *      Пока активен `Pinch`, он ведёт и масштаб, и смещение без двойного сдвига; при отпускании движение
 *      останавливается мгновенно без инерции.
 *    - 1 палец (действия):
 *      - в `PLAY`: любой свайп `>= 20 px` гарантированно делает шаг игрока (`MOVE`), тап (`<= 10 px`)
 *        сбрасывает/подбирает катушку или стреляет порталом;
 *      - в `EDIT`: тап применяет инструмент, статичное удержание `420 мс` (`<= 10 px`) удаляет объект
 *        (при заметном сдвиге `LongPress` автоматически отменяется).
 *    - Защитное окно `lastMultiTouchTsRef` (`180 мс`) и проверка `numberOfPointers` исключают случайный
 *      ход или тап при неодновременном отпускании двух пальцев, не замедляя серию быстрых свайпов.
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

  interface CameraState {
    readonly zoom: number;
    readonly x: number;
    readonly y: number;
  }

  const [camera, setCamera] = useState<CameraState>(() => {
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
        return { zoom: 1, x: initBounds.centerX, y: initBounds.centerY };
      }
      const minCamX = initBounds.minX + availW * 0.5;
      const maxCamX = initBounds.maxX - availW * 0.5;
      const minCamY = initBounds.minY + availH * 0.5;
      const maxCamY = initBounds.maxY - availH * 0.5;
      return {
        zoom: 1,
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
    return { zoom: 1, x: initBounds.centerX, y: initBounds.centerY };
  });

  // Единый атомарный реф камеры (`zoom + x + y`), чтобы обработчики жестов всегда читали
  // актуальное состояние, а промежуточные рендеры React не откатывали его назад.
  const cameraRef = useRef<CameraState>(camera);

  const commitCamera = useCallback((next: CameraState) => {
    cameraRef.current = next;
    setCamera(next);
  }, []);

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
      const shifted: CameraState = {
        zoom: cameraRef.current.zoom,
        x: cameraRef.current.x + deltaWorld.wx,
        y: cameraRef.current.y + deltaWorld.wy,
      };
      cameraRef.current = shifted;
      setCamera(shifted);
    }
  }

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
  const pinchStartScaleRef = useRef<number>(1);
  const pinchPrevFocalRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isPinchActiveRef = useRef<boolean>(false);
  const isTwoFingerPanActiveRef = useRef<boolean>(false);
  const reanchorTwoFingerPanRef = useRef<boolean>(false);
  const twoFingerPanPrevTranslationRef = useRef<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const multiTouchSessionRef = useRef<boolean>(false);
  const oneFingerAbortedByMultiTouchRef = useRef<boolean>(false);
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
    (
      targetX: number,
      targetY: number,
      immediate = false,
      targetZoom?: number,
    ) => {
      cancelCameraAnimation();
      const fromX = cameraRef.current.x;
      const fromY = cameraRef.current.y;
      const nextZoom = targetZoom ?? cameraRef.current.zoom;
      const dist = Math.hypot(targetX - fromX, targetY - fromY);

      if (immediate || dist < 0.75) {
        commitCamera({ zoom: nextZoom, x: targetX, y: targetY });
        return;
      }

      if (targetZoom !== undefined && targetZoom !== cameraRef.current.zoom) {
        commitCamera({ zoom: nextZoom, x: fromX, y: fromY });
      }

      const startTs = Date.now();
      const tick = () => {
        const elapsed = Date.now() - startTs;
        const t = clamp(elapsed / CAMERA_FOLLOW_DURATION_MS, 0, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        commitCamera({
          zoom: cameraRef.current.zoom,
          x: fromX + (targetX - fromX) * eased,
          y: fromY + (targetY - fromY) * eased,
        });

        if (t < 1) {
          animFrameRef.current = requestAnimationFrame(tick);
        } else {
          animFrameRef.current = null;
        }
      };

      animFrameRef.current = requestAnimationFrame(tick);
    },
    [cancelCameraAnimation, commitCamera],
  );

  useEffect(() => () => cancelCameraAnimation(), [cancelCameraAnimation]);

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
      animateCameraTo(
        dioramaBounds.centerX,
        dioramaBounds.centerY,
        true,
        fitZoom,
      );
      return;
    }

    const targetZoom = modeJustSwitchedToPlay ? 1 : cameraRef.current.zoom;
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

    animateCameraTo(
      clamped.x,
      clamped.y,
      !modeJustSwitchedToPlay,
      modeJustSwitchedToPlay ? 1 : undefined,
    );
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

    const curZoom = cameraRef.current.zoom;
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
        cameraRef.current.x - dioramaBounds.centerX,
        cameraRef.current.y - dioramaBounds.centerY,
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
      animateCameraTo(clamped.x, clamped.y, false, 1);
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
      animateCameraTo(
        dioramaBounds.centerX,
        dioramaBounds.centerY,
        false,
        fitZoom,
      );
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
    const cur = cameraRef.current;
    return screenPointToIsoGrid(
      sx,
      sy,
      w,
      h,
      cur.x,
      cur.y,
      cur.zoom,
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
      if (Math.hypot(tx, ty) < SWIPE_MIN_DISTANCE_PX) return;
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

  const applyCameraTransform = useCallback(
    (rawX: number, rawY: number, nextZoom: number) => {
      if (mode === 'PLAY') {
        const { w, h, dioramaBounds: bounds } = viewportRef.current;
        const clamped = clampCameraForPlay(rawX, rawY, nextZoom, bounds, w, h);
        commitCamera({ zoom: nextZoom, x: clamped.x, y: clamped.y });
      } else {
        commitCamera({ zoom: nextZoom, x: rawX, y: rawY });
      }
    },
    [mode, clampCameraForPlay, commitCamera],
  );

  const freezeMultiTouchCamera = useCallback(() => {
    if (isPinchActiveRef.current || isTwoFingerPanActiveRef.current) {
      isPinchActiveRef.current = false;
      isTwoFingerPanActiveRef.current = false;
      reanchorTwoFingerPanRef.current = false;
      lastMultiTouchTsRef.current = Date.now();
    }
  }, []);

  const composedGesture = useMemo(() => {
    // 1. Масштабирование двумя пальцами с покадровым удержанием мировой точки под фокальным центром.
    //    Как только отрывается хотя бы один из двух пальцев (`onTouchesUp` или `numberOfPointers !== 2`),
    //    обновление камеры немедленно замораживается, исключая скачок фокальной точки к оставшемуся пальцу.
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onTouchesDown((e) => {
        if (e.numberOfTouches >= 2) {
          multiTouchSessionRef.current = true;
          oneFingerAbortedByMultiTouchRef.current = true;
          lastMultiTouchTsRef.current = Date.now();
        }
      })
      .onTouchesUp((e) => {
        if (
          multiTouchSessionRef.current ||
          isPinchActiveRef.current ||
          isTwoFingerPanActiveRef.current
        ) {
          freezeMultiTouchCamera();
          lastMultiTouchTsRef.current = Date.now();
          if (e.numberOfTouches === 0) {
            multiTouchSessionRef.current = false;
          }
        }
      })
      .onTouchesCancelled(() => {
        if (
          multiTouchSessionRef.current ||
          isPinchActiveRef.current ||
          isTwoFingerPanActiveRef.current
        ) {
          freezeMultiTouchCamera();
          lastMultiTouchTsRef.current = Date.now();
          multiTouchSessionRef.current = false;
        }
      })
      .onBegin((e) => {
        if (e.numberOfPointers >= 2) {
          multiTouchSessionRef.current = true;
          oneFingerAbortedByMultiTouchRef.current = true;
          lastMultiTouchTsRef.current = Date.now();
        }
      })
      .onStart((e) => {
        if (e.numberOfPointers !== 2) {
          return;
        }
        cancelCameraAnimation();
        multiTouchSessionRef.current = true;
        oneFingerAbortedByMultiTouchRef.current = true;
        isPinchActiveRef.current = true;
        lastMultiTouchTsRef.current = Date.now();

        const { w, h } = viewportRef.current;
        const fx = Number.isFinite(e.focalX) ? e.focalX : w * 0.5;
        const fy = Number.isFinite(e.focalY) ? e.focalY : h * 0.5;
        pinchStartZoomRef.current = cameraRef.current.zoom;
        pinchStartScaleRef.current =
          Number.isFinite(e.scale) && e.scale > 0.01 ? e.scale : 1;
        pinchPrevFocalRef.current = { x: fx, y: fy };
      })
      .onUpdate((e) => {
        if (!isPinchActiveRef.current) {
          return;
        }
        if (e.numberOfPointers !== 2) {
          freezeMultiTouchCamera();
          lastMultiTouchTsRef.current = Date.now();
          return;
        }
        if (
          !Number.isFinite(e.scale) ||
          e.scale <= 0.01 ||
          !Number.isFinite(e.focalX) ||
          !Number.isFinite(e.focalY)
        ) {
          return;
        }

        lastMultiTouchTsRef.current = Date.now();
        const { w, h } = viewportRef.current;
        const cur = cameraRef.current;
        const nextZ = clamp(
          pinchStartZoomRef.current * (e.scale / pinchStartScaleRef.current),
          MIN_ZOOM,
          MAX_ZOOM,
        );

        // Покадровый расчёт по актуальному состоянию камеры гарантирует отсутствие рывка
        // при входе в границы `clampCameraForPlay`, у пределов `MIN_ZOOM/MAX_ZOOM` и при отпускании пальцев.
        const prevFocal = pinchPrevFocalRef.current;
        const worldAnchorX = cur.x + (prevFocal.x - w * 0.5) / cur.zoom;
        const worldAnchorY = cur.y + (prevFocal.y - h * 0.5) / cur.zoom;
        const rawX = worldAnchorX - (e.focalX - w * 0.5) / nextZ;
        const rawY = worldAnchorY - (e.focalY - h * 0.5) / nextZ;
        pinchPrevFocalRef.current = { x: e.focalX, y: e.focalY };

        applyCameraTransform(rawX, rawY, nextZ);
      })
      .onEnd((e) => {
        if (isPinchActiveRef.current) {
          isPinchActiveRef.current = false;
          lastMultiTouchTsRef.current = Date.now();
          if (e.numberOfPointers === 2 && isTwoFingerPanActiveRef.current) {
            reanchorTwoFingerPanRef.current = true;
          } else {
            isTwoFingerPanActiveRef.current = false;
            reanchorTwoFingerPanRef.current = false;
          }
        }
      })
      .onFinalize((e) => {
        if (isPinchActiveRef.current) {
          isPinchActiveRef.current = false;
          lastMultiTouchTsRef.current = Date.now();
        }
        if (e.numberOfPointers === 0) {
          multiTouchSessionRef.current = false;
        }
      });

    // 2. Параллельное ведение двумя пальцами (работает строго при 2 касаниях; при снятии пальца замирает)
    const twoFingerPan = Gesture.Pan()
      .runOnJS(true)
      .minPointers(2)
      .maxPointers(2)
      .averageTouches(true)
      .minDistance(4)
      .onTouchesDown((e) => {
        if (e.numberOfTouches >= 2) {
          multiTouchSessionRef.current = true;
          oneFingerAbortedByMultiTouchRef.current = true;
          lastMultiTouchTsRef.current = Date.now();
        }
      })
      .onTouchesUp((e) => {
        if (
          multiTouchSessionRef.current ||
          isPinchActiveRef.current ||
          isTwoFingerPanActiveRef.current
        ) {
          freezeMultiTouchCamera();
          lastMultiTouchTsRef.current = Date.now();
          if (e.numberOfTouches === 0) {
            multiTouchSessionRef.current = false;
          }
        }
      })
      .onTouchesCancelled(() => {
        if (
          multiTouchSessionRef.current ||
          isPinchActiveRef.current ||
          isTwoFingerPanActiveRef.current
        ) {
          freezeMultiTouchCamera();
          lastMultiTouchTsRef.current = Date.now();
          multiTouchSessionRef.current = false;
        }
      })
      .onBegin((e) => {
        if (e.numberOfPointers >= 2) {
          multiTouchSessionRef.current = true;
          oneFingerAbortedByMultiTouchRef.current = true;
          lastMultiTouchTsRef.current = Date.now();
        }
      })
      .onStart((e) => {
        if (e.numberOfPointers !== 2) {
          return;
        }
        cancelCameraAnimation();
        multiTouchSessionRef.current = true;
        oneFingerAbortedByMultiTouchRef.current = true;
        isTwoFingerPanActiveRef.current = true;
        reanchorTwoFingerPanRef.current = false;
        lastMultiTouchTsRef.current = Date.now();
        twoFingerPanPrevTranslationRef.current = {
          x: e.translationX,
          y: e.translationY,
        };
      })
      .onUpdate((e) => {
        if (!isTwoFingerPanActiveRef.current) {
          return;
        }
        if (e.numberOfPointers !== 2) {
          freezeMultiTouchCamera();
          lastMultiTouchTsRef.current = Date.now();
          return;
        }
        lastMultiTouchTsRef.current = Date.now();
        // Пока активен Pinch, именно он ведёт камеру по фокальной точке без двойного смещения
        if (isPinchActiveRef.current) {
          reanchorTwoFingerPanRef.current = true;
          return;
        }
        if (reanchorTwoFingerPanRef.current) {
          reanchorTwoFingerPanRef.current = false;
          twoFingerPanPrevTranslationRef.current = {
            x: e.translationX,
            y: e.translationY,
          };
          return;
        }

        const cur = cameraRef.current;
        const deltaTx =
          e.translationX - twoFingerPanPrevTranslationRef.current.x;
        const deltaTy =
          e.translationY - twoFingerPanPrevTranslationRef.current.y;
        twoFingerPanPrevTranslationRef.current = {
          x: e.translationX,
          y: e.translationY,
        };
        const rawX = cur.x - deltaTx / cur.zoom;
        const rawY = cur.y - deltaTy / cur.zoom;
        applyCameraTransform(rawX, rawY, cur.zoom);
      })
      .onEnd(() => {
        if (isTwoFingerPanActiveRef.current) {
          isTwoFingerPanActiveRef.current = false;
          reanchorTwoFingerPanRef.current = false;
          lastMultiTouchTsRef.current = Date.now();
        }
      })
      .onFinalize((e) => {
        if (isTwoFingerPanActiveRef.current) {
          isTwoFingerPanActiveRef.current = false;
          reanchorTwoFingerPanRef.current = false;
          lastMultiTouchTsRef.current = Date.now();
        }
        if (e.numberOfPointers === 0) {
          multiTouchSessionRef.current = false;
        }
      });

    // 3. Тап одним пальцем (в PLAY — катушка / выстрел порталом; в EDIT — инструменты редактора)
    const tap = Gesture.Tap()
      .runOnJS(true)
      .maxDistance(TAP_MAX_DISTANCE_PX)
      .onEnd((e, success) => {
        if (
          !success ||
          e.numberOfPointers > 1 ||
          multiTouchSessionRef.current ||
          isPinchActiveRef.current ||
          isTwoFingerPanActiveRef.current ||
          Date.now() - lastMultiTouchTsRef.current < MULTI_TOUCH_COOLDOWN_MS
        ) {
          return;
        }
        handleTapPoint(e.x, e.y);
      });

    if (mode === 'PLAY') {
      // В PLAY 1-пальцевый свайп всегда отвечает исключительно за шаг игрока (без переключения в камеру)
      const oneFingerSwipe = Gesture.Pan()
        .runOnJS(true)
        .minPointers(1)
        .maxPointers(1)
        .minDistance(SWIPE_MIN_DISTANCE_PX)
        .onBegin((e) => {
          oneFingerAbortedByMultiTouchRef.current =
            e.numberOfPointers > 1 ||
            multiTouchSessionRef.current ||
            isPinchActiveRef.current ||
            isTwoFingerPanActiveRef.current ||
            Date.now() - lastMultiTouchTsRef.current < MULTI_TOUCH_COOLDOWN_MS;
        })
        .onStart((e) => {
          if (
            oneFingerAbortedByMultiTouchRef.current ||
            e.numberOfPointers > 1 ||
            multiTouchSessionRef.current ||
            isPinchActiveRef.current ||
            isTwoFingerPanActiveRef.current ||
            Date.now() - lastMultiTouchTsRef.current < MULTI_TOUCH_COOLDOWN_MS
          ) {
            oneFingerAbortedByMultiTouchRef.current = true;
          }
        })
        .onUpdate((e) => {
          if (
            e.numberOfPointers > 1 ||
            multiTouchSessionRef.current ||
            isPinchActiveRef.current ||
            isTwoFingerPanActiveRef.current
          ) {
            oneFingerAbortedByMultiTouchRef.current = true;
          }
        })
        .onEnd((e, success) => {
          const wasAborted = oneFingerAbortedByMultiTouchRef.current;
          oneFingerAbortedByMultiTouchRef.current = false;
          if (
            !success ||
            wasAborted ||
            e.numberOfPointers > 1 ||
            multiTouchSessionRef.current ||
            isPinchActiveRef.current ||
            isTwoFingerPanActiveRef.current ||
            Date.now() - lastMultiTouchTsRef.current < MULTI_TOUCH_COOLDOWN_MS
          ) {
            return;
          }
          handleSwipe(e.translationX, e.translationY);
        })
        .onFinalize(() => {
          oneFingerAbortedByMultiTouchRef.current = false;
        });

      return Gesture.Simultaneous(
        pinch,
        twoFingerPan,
        Gesture.Exclusive(oneFingerSwipe, tap),
      );
    }

    // В EDIT статичный долгий тап на месте удаляет объект и автоматически отменяется при сдвиге > 10 px
    const longPress = Gesture.LongPress()
      .runOnJS(true)
      .minDuration(EDIT_LONG_PRESS_DURATION_MS)
      .maxDistance(TAP_MAX_DISTANCE_PX)
      .onStart((e) => {
        if (
          e.numberOfPointers > 1 ||
          multiTouchSessionRef.current ||
          isPinchActiveRef.current ||
          isTwoFingerPanActiveRef.current ||
          Date.now() - lastMultiTouchTsRef.current < MULTI_TOUCH_COOLDOWN_MS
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
    applyCameraTransform,
    freezeMultiTouchCamera,
    handleTapPoint,
    handleSwipe,
    handleLongPressPoint,
  ]);

  const zoom = camera.zoom;
  const translateX = boardSize.w * 0.5 - camera.x * zoom;
  const translateY = boardSize.h * 0.5 - camera.y * zoom;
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
