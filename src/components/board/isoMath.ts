import { GridPos, StudioMode } from '../../types/game';

/** Доля полуширины плитки пола относительно шага изометрической сетки (оставляет зазор под мостики). */
export const TILE_RATIO = 0.72;

/** Полуширина пешеходного мостика в долях клетки сетки. */
export const BRIDGE_HALF_WIDTH = 0.23;

/** Диапазон допустимого масштаба камеры при pinch-зуме двумя пальцами (с запасом под сетку 20×20). */
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 1.25;

/** Длительность плавной доводки камеры и анимации утапливания механизмов (мс). */
export const CAMERA_FOLLOW_DURATION_MS = 250;
export const MECHANISM_ANIM_DURATION_MS = 165;

/** Внутренние отступы вьюпорта, чтобы края диорамы не прилипали к рамкам экрана. */
export const CAMERA_SAFE_PAD_X = 18;
export const CAMERA_SAFE_PAD_Y = 22;

/** Пара экранных/мировых 2D-координат `[x, y]` для векторных многоугольников и линий SVG. */
export type IsoPoint2D = readonly [number, number];

/** Мировые изометрические координаты точки на плоскости доски (`gridToWorld`). */
export interface WorldPoint {
  readonly wx: number;
  readonly wy: number;
}

/** Ограничивающий прямоугольник сцены в мировых изометрических координатах (до применения `zoom`). */
export interface DioramaBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly worldW: number;
  readonly worldH: number;
  readonly centerX: number;
  readonly centerY: number;
}

/** Предвычисленные вершины изометрического куба (игрок, деревянный ящик, монстр-баг). */
export interface CubeGeometry {
  readonly cx: number;
  readonly cy: number;
  readonly cw: number;
  readonly ch: number;
  readonly wallH: number;
  readonly topMidY: number;
  readonly topFace: IsoPoint2D[];
  readonly leftFace: IsoPoint2D[];
  readonly rightFace: IsoPoint2D[];
}

/** Угловые точки посадочного паза и стенки управляемого барьера на мостике. */
export interface BarrierBaseCorners {
  readonly c0: IsoPoint2D;
  readonly c1: IsoPoint2D;
  readonly c2: IsoPoint2D;
  readonly c3: IsoPoint2D;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Прямая изометрическая проекция 2:1 из координат сетки `(fx, fy)` в мировые координаты `(wx, wy)`.
 * Ось `X` сетки идёт вправо-вниз, ось `Y` — влево-вниз, поэтому `wy` монотонно растёт с `fx + fy`.
 */
export function gridToWorld(
  fx: number,
  fy: number,
  stepX: number,
): WorldPoint {
  const stepY = stepX * 0.5;
  return {
    wx: (fx - fy) * stepX,
    wy: (fx + fy) * stepY,
  };
}

/**
 * Точное аналитическое обращение матрицы `gridToWorld`:
 * из `wx / stepX = fx - fy` и `wy / stepY = fx + fy` выражаются дробные координаты клетки `(fx, fy)`.
 */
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
 * Обратное преобразование экранной точки касания `(sx, sy)` в дробные координаты сетки `(fx, fy)`.
 *
 * Почему формула выглядит именно так:
 * корневой `<G>` рендерится с `transform="translate(tx, ty) scale(zoom)"`, где
 * `tx = viewportW * 0.5 - camWorldX * zoom` переводит мировую точку камеры `(camWorldX, camWorldY)`
 * ровно в геометрический центр вьюпорта. Сняв сдвиг `(tx, ty)` и поделив на `zoom`, получаем
 * мировые координаты `(wx, wy)`, которые `worldToGrid` переводит в координаты клетки независимо
 * от текущего масштаба и панорамы.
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

/** Форматирует список точек `[[x, y], ...]` в строку атрибута `points` для SVG `<Polygon>` / `<Polyline>`. */
export function pointsAttr(pts: readonly IsoPoint2D[]): string {
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

/** Строит ромб изометрической грани вокруг центра `(cx, cy)` с полуосями `(hw, hh)`. */
export function diamondPoints(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
): IsoPoint2D[] {
  return [
    [cx, cy - hh],
    [cx + hw, cy],
    [cx, cy + hh],
    [cx - hw, cy],
  ];
}

/**
 * Билинейная интерполяция точки `(u, v) ∈ [0..1]²` внутри четырёхугольной грани куба.
 * Позволяет строить перспективно-корректные внутренние рамки и укосины на гранях деревянного ящика.
 */
export function bilerpQuad(
  p00: IsoPoint2D,
  p10: IsoPoint2D,
  p11: IsoPoint2D,
  p01: IsoPoint2D,
  u: number,
  v: number,
): IsoPoint2D {
  return [
    (1 - u) * (1 - v) * p00[0] +
      u * (1 - v) * p10[0] +
      u * v * p11[0] +
      (1 - u) * v * p01[0],
    (1 - u) * (1 - v) * p00[1] +
      u * (1 - v) * p10[1] +
      u * v * p11[1] +
      (1 - u) * v * p01[1],
  ];
}

/**
 * Вычисляет мировые габариты сцены для центрирования и зажима (`clamp`) камеры:
 * - в режиме `PLAY` рамка строится плотно по реально установленным плиткам `tiles`,
 *   чтобы компактная постройка на большой сетке `20×20` центрировалась без пустых полей;
 * - в режиме `EDIT` рамка охватывает все 4 угла сетки `gridW × gridH`, чтобы были видны
 *   пунктирные слоты под строительство новых плиток.
 */
export function computeDioramaWorldBounds(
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
          { x: 0, y: Math.max(0, gridH - 1), },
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

/** Вычисляет три видимые изометрические грани кубического объекта на клетке `pos`. */
export function getCubeGeometry(
  pos: GridPos,
  baseStepX: number,
  hw: number,
  hh: number,
): CubeGeometry {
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
}

/**
 * Вычисляет 4 угла прямоугольного паза в мостике для выдвижного барьера (`BARRIER`).
 * Порядок вершин `c0..c3` подобран так, чтобы `c0-c1` и `c1-c2` всегда были двумя передними
 * (обращёнными к зрителю) гранями объёмного шлагбаума.
 */
export function getBarrierBaseCorners(
  a: GridPos,
  axis: 'X' | 'Y',
  baseStepX: number,
): BarrierBaseCorners {
  const bw = BRIDGE_HALF_WIDTH * 0.94;
  const bt = 0.065;

  if (axis === 'X') {
    const p0 = gridToWorld(a.x + 0.5 - bt, a.y + bw, baseStepX);
    const p1 = gridToWorld(a.x + 0.5 + bt, a.y + bw, baseStepX);
    const p2 = gridToWorld(a.x + 0.5 + bt, a.y - bw, baseStepX);
    const p3 = gridToWorld(a.x + 0.5 - bt, a.y - bw, baseStepX);
    return {
      c0: [p0.wx, p0.wy],
      c1: [p1.wx, p1.wy],
      c2: [p2.wx, p2.wy],
      c3: [p3.wx, p3.wy],
    };
  }

  const q0 = gridToWorld(a.x - bw, a.y + 0.5 + bt, baseStepX);
  const q1 = gridToWorld(a.x + bw, a.y + 0.5 + bt, baseStepX);
  const q2 = gridToWorld(a.x + bw, a.y + 0.5 - bt, baseStepX);
  const q3 = gridToWorld(a.x - bw, a.y + 0.5 - bt, baseStepX);
  return {
    c0: [q0.wx, q0.wy],
    c1: [q1.wx, q1.wy],
    c2: [q2.wx, q2.wy],
    c3: [q3.wx, q3.wy],
  };
}

