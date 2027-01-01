import { EdgeKey, GridDimensions, GridPos, LevelData } from '../types/game';
import {
  MAX_GRID_SIZE,
  MIN_GRID_SIZE,
  isInBounds,
  makeEdgeKey,
  parseEdgeKey,
} from './grid';
import { hasTile } from './rules';

/** Ограничивающий прямоугольник фактически застроенной части уровня. */
export interface UsedLevelBounds extends GridDimensions {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/** Запас в 1 свободную клетку для экспансии у краёв сетки при безопасной обрезке и нормализации. */
export const SAFE_GRID_EXPANSION_MARGIN = 1;

function clampGridInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function shiftPos(pos: GridPos, dx: number, dy: number): GridPos {
  return { x: pos.x + dx, y: pos.y + dy };
}

function shiftEdgeKey(key: EdgeKey, dx: number, dy: number): EdgeKey {
  const parsed = parseEdgeKey(key);
  if (!parsed) return key;
  return makeEdgeKey(
    shiftPos(parsed[0], dx, dy),
    shiftPos(parsed[1], dx, dy),
  );
}

/**
 * Единая формула целевого отступа слева/сверху для центрирования занятой области `usedSpan`
 * внутри сетки размера `targetSize`:
 * - при чётном суммарном запасе отступы с обеих сторон равны;
 * - при пошаговом расширении на `+1` лишняя клетка чередуется между краями
 *   (`Math.abs(leading - trailing) <= 1`), не давая постройке сползать в угол.
 */
function computeCenteredLeadingOffset(
  targetSize: number,
  usedSpan: number,
): number {
  return Math.max(0, Math.floor((targetSize - usedSpan) / 2));
}

function computeNormalizedAxis(
  usedSpan: number,
  margin: number,
  minGridSize: number,
): { readonly size: number; readonly leadingOffset: number } {
  const clampedUsed = Math.max(1, Math.min(MAX_GRID_SIZE, usedSpan));
  const desiredSize = Math.max(
    minGridSize,
    Math.min(MAX_GRID_SIZE, clampedUsed + margin * 2),
  );
  return {
    size: desiredSize,
    leadingOffset: computeCenteredLeadingOffset(desiredSize, clampedUsed),
  };
}

/**
 * Изменяет размеры сетки уровня, зажимая их в `[MIN_GRID_SIZE..MAX_GRID_SIZE]` (`4..20`)
 * и отсекая плитки, рёбра, барьеры и сущности, оказавшиеся за новым пределом.
 */
export function resizeLevelGrid(
  level: LevelData,
  rawCols: number,
  rawRows: number,
): LevelData {
  const width = Math.max(
    MIN_GRID_SIZE,
    Math.min(MAX_GRID_SIZE, Math.floor(rawCols)),
  );
  const height = Math.max(
    MIN_GRID_SIZE,
    Math.min(MAX_GRID_SIZE, Math.floor(rawRows)),
  );

  const tiles = level.tiles.filter((t) => isInBounds(t, width, height));
  const edges = level.edges.filter((key) => {
    const parsed = parseEdgeKey(key);
    if (!parsed) return false;
    return hasTile(tiles, parsed[0]) && hasTile(tiles, parsed[1]);
  });
  const validEdgeSet = new Set<EdgeKey>(edges);
  const barriers = level.barriers.filter((br) => validEdgeSet.has(br.key));

  return {
    ...level,
    width,
    height,
    tiles,
    edges,
    barriers,
    playerStart:
      level.playerStart && hasTile(tiles, level.playerStart)
        ? { ...level.playerStart }
        : null,
    exitPos:
      level.exitPos && hasTile(tiles, level.exitPos)
        ? { ...level.exitPos }
        : null,
    portalGunPos:
      level.portalGunPos && hasTile(tiles, level.portalGunPos)
        ? { ...level.portalGunPos }
        : null,
    hackRemotePos:
      level.hackRemotePos && hasTile(tiles, level.hackRemotePos)
        ? { ...level.hackRemotePos }
        : null,
    invisibilityPos:
      level.invisibilityPos && hasTile(tiles, level.invisibilityPos)
        ? { ...level.invisibilityPos }
        : null,
    crates: level.crates.filter((c) => hasTile(tiles, c.pos)),
    walls: level.walls.filter((w) => hasTile(tiles, w)),
    monsters: level.monsters.filter((m) => hasTile(tiles, m.pos)),
    repeaters: level.repeaters.filter((r) => hasTile(tiles, r)),
    spoolStands: level.spoolStands.filter((s) => hasTile(tiles, s)),
    pressurePlates: level.pressurePlates.filter((p) => hasTile(tiles, p.pos)),
  };
}

/**
 * Сдвигает все координаты плиток, рёбер, барьеров и объектов уровня на `(dx, dy)`.
 * Используется при авторасширении сетки через левую (`x === 0`) или верхнюю (`y === 0`) границу
 * и при центрировании/обрезке границ уровня.
 */
export function shiftLevelCoordinates(
  level: LevelData,
  dx: number,
  dy: number,
  nextWidth = level.width,
  nextHeight = level.height,
): LevelData {
  if (dx === 0 && dy === 0) {
    if (nextWidth === level.width && nextHeight === level.height) {
      return level;
    }
    return {
      ...level,
      width: nextWidth,
      height: nextHeight,
    };
  }

  return {
    ...level,
    width: nextWidth,
    height: nextHeight,
    tiles: level.tiles.map((t) => shiftPos(t, dx, dy)),
    edges: level.edges.map((k) => shiftEdgeKey(k, dx, dy)),
    barriers: level.barriers.map((br) => ({
      key: shiftEdgeKey(br.key, dx, dy),
      channel: br.channel,
    })),
    playerStart: level.playerStart ? shiftPos(level.playerStart, dx, dy) : null,
    exitPos: level.exitPos ? shiftPos(level.exitPos, dx, dy) : null,
    portalGunPos: level.portalGunPos
      ? shiftPos(level.portalGunPos, dx, dy)
      : null,
    hackRemotePos: level.hackRemotePos
      ? shiftPos(level.hackRemotePos, dx, dy)
      : null,
    invisibilityPos: level.invisibilityPos
      ? shiftPos(level.invisibilityPos, dx, dy)
      : null,
    crates: level.crates.map((c) => ({
      ...c,
      pos: shiftPos(c.pos, dx, dy),
    })),
    walls: level.walls.map((w) => shiftPos(w, dx, dy)),
    monsters: level.monsters.map((m) => ({
      ...m,
      pos: shiftPos(m.pos, dx, dy),
    })),
    repeaters: level.repeaters.map((r) => shiftPos(r, dx, dy)),
    spoolStands: level.spoolStands.map((s) => shiftPos(s, dx, dy)),
    pressurePlates: level.pressurePlates.map((p) => ({
      ...p,
      pos: shiftPos(p.pos, dx, dy),
    })),
  };
}

/**
 * Вычисляет плотный ограничивающий прямоугольник всех реально задействованных элементов уровня:
 * плиток пола, мостиков, барьеров, старта, выхода, пушки, ящиков, стен, багов, репитеров, стоек и кнопок.
 */
export function computeUsedLevelBounds(
  level: LevelData,
): UsedLevelBounds | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const visit = (pos: GridPos | null | undefined) => {
    if (!pos) return;
    if (pos.x < minX) minX = pos.x;
    if (pos.x > maxX) maxX = pos.x;
    if (pos.y < minY) minY = pos.y;
    if (pos.y > maxY) maxY = pos.y;
  };

  for (const t of level.tiles) visit(t);
  for (const edgeKey of level.edges) {
    const parsed = parseEdgeKey(edgeKey);
    if (parsed) {
      visit(parsed[0]);
      visit(parsed[1]);
    }
  }
  for (const br of level.barriers) {
    const parsed = parseEdgeKey(br.key);
    if (parsed) {
      visit(parsed[0]);
      visit(parsed[1]);
    }
  }
  visit(level.playerStart);
  visit(level.exitPos);
  visit(level.portalGunPos);
  visit(level.hackRemotePos);
  visit(level.invisibilityPos);
  for (const c of level.crates) visit(c.pos);
  for (const w of level.walls) visit(w);
  for (const m of level.monsters) visit(m.pos);
  for (const r of level.repeaters) visit(r);
  for (const s of level.spoolStands) visit(s);
  for (const p of level.pressurePlates) visit(p.pos);

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    cols: Math.max(1, maxX - minX + 1),
    rows: Math.max(1, maxY - minY + 1),
  };
}

/**
 * Возвращает реальные габариты застроенной части уровня (`cols × rows`) без пустых внешних полей.
 * Для полностью пустого черновика возвращает текущий размер сетки редактора.
 */
export function getUsedLevelDimensions(level: LevelData): GridDimensions {
  const bounds = computeUsedLevelBounds(level);
  if (!bounds) {
    return { cols: level.width, rows: level.height };
  }
  return { cols: bounds.cols, rows: bounds.rows };
}

/**
 * Обрезает копию уровня под фактические границы задействованных клеток и сдвигает координаты
 * в `[0..cols-1] × [0..rows-1]` для режима `PLAY` и статических превью, не меняя рабочую сетку `EDIT`.
 */
export function cropLevelToUsedBounds(level: LevelData): LevelData {
  const bounds = computeUsedLevelBounds(level);
  if (!bounds) {
    return level;
  }
  return shiftLevelCoordinates(
    level,
    -bounds.minX,
    -bounds.minY,
    bounds.cols,
    bounds.rows,
  );
}

/**
 * Вычисляет минимально допустимые ширину (`minCols`) и высоту (`minRows`) сетки
 * с буфером `expansionMargin` (+1 клетка со всех сторон), зажимая снизу `MIN_GRID_SIZE`,
 * а сверху текущими размерами сетки и `MAX_GRID_SIZE`.
 */
export function computeSafeMinGridBounds(
  level: LevelData,
  expansionMargin = SAFE_GRID_EXPANSION_MARGIN,
): {
  readonly minCols: number;
  readonly minRows: number;
} {
  const bounds = computeUsedLevelBounds(level);
  if (!bounds) {
    return {
      minCols: MIN_GRID_SIZE,
      minRows: MIN_GRID_SIZE,
    };
  }

  const margin = Math.max(0, Math.floor(expansionMargin));
  const maxAllowedCols = clampGridInt(level.width, MIN_GRID_SIZE, MAX_GRID_SIZE);
  const maxAllowedRows = clampGridInt(
    level.height,
    MIN_GRID_SIZE,
    MAX_GRID_SIZE,
  );

  return {
    minCols: clampGridInt(
      bounds.cols + margin * 2,
      MIN_GRID_SIZE,
      maxAllowedCols,
    ),
    minRows: clampGridInt(
      bounds.rows + margin * 2,
      MIN_GRID_SIZE,
      maxAllowedRows,
    ),
  };
}

/**
 * Идемпотентная нормализация уровня с буферным запасом `expansionMargin` (+1 клетка по умолчанию):
 * отсекает лишние пустые поля, центрирует постройку внутри `[minGridSize .. MAX_GRID_SIZE]`
 * и синхронно пересчитывает координаты всех элементов.
 */
export function normalizeLevelWithExpansionMargin(
  level: LevelData,
  options?: {
    readonly expansionMargin?: number;
    readonly minGridSize?: number;
  },
): LevelData {
  const margin = Math.max(
    0,
    Math.floor(options?.expansionMargin ?? SAFE_GRID_EXPANSION_MARGIN),
  );
  const minGridSize = clampGridInt(
    options?.minGridSize ?? MIN_GRID_SIZE,
    MIN_GRID_SIZE,
    MAX_GRID_SIZE,
  );
  const bounds = computeUsedLevelBounds(level);
  if (!bounds) {
    const emptyW = clampGridInt(level.width, minGridSize, MAX_GRID_SIZE);
    const emptyH = clampGridInt(level.height, minGridSize, MAX_GRID_SIZE);
    return emptyW === level.width && emptyH === level.height
      ? level
      : resizeLevelGrid(level, emptyW, emptyH);
  }

  const axisX = computeNormalizedAxis(bounds.cols, margin, minGridSize);
  const axisY = computeNormalizedAxis(bounds.rows, margin, minGridSize);
  const dx = axisX.leadingOffset - bounds.minX;
  const dy = axisY.leadingOffset - bounds.minY;

  return shiftLevelCoordinates(level, dx, dy, axisX.size, axisY.size);
}

/**
 * Безопасное изменение размеров сетки (расширение и обрезка) с пошаговым центрированием:
 * - при `allowCrop === false` сохраняет буфер `+1` клетку по всем 4 сторонам вокруг занятой области;
 * - при `allowCrop === true` допускает сжатие вплоть до `MIN_GRID_SIZE`, отсекая краевые клетки
 *   и повторно центрируя оставшуюся постройку.
 */
export function resizeLevelGridSafe(
  level: LevelData,
  nextCols: number,
  nextRows: number,
  options?: {
    readonly allowCrop?: boolean;
    readonly expansionMargin?: number;
  },
): LevelData {
  const allowCrop = options?.allowCrop ?? false;
  const margin = Math.max(
    0,
    Math.floor(options?.expansionMargin ?? SAFE_GRID_EXPANSION_MARGIN),
  );

  const safeMin = computeSafeMinGridBounds(level, margin);
  const targetCols = Math.max(
    allowCrop ? MIN_GRID_SIZE : safeMin.minCols,
    Math.min(MAX_GRID_SIZE, Math.floor(nextCols)),
  );
  const targetRows = Math.max(
    allowCrop ? MIN_GRID_SIZE : safeMin.minRows,
    Math.min(MAX_GRID_SIZE, Math.floor(nextRows)),
  );

  if (targetCols === level.width && targetRows === level.height) {
    return level;
  }

  const bounds = computeUsedLevelBounds(level);
  if (!bounds) {
    return resizeLevelGrid(level, targetCols, targetRows);
  }

  const targetLeft = computeCenteredLeadingOffset(targetCols, bounds.cols);
  const targetTop = computeCenteredLeadingOffset(targetRows, bounds.rows);
  const dx = targetLeft - bounds.minX;
  const dy = targetTop - bounds.minY;

  const shifted =
    dx !== 0 || dy !== 0 ? shiftLevelCoordinates(level, dx, dy) : level;
  let updated = resizeLevelGrid(shifted, targetCols, targetRows);

  if (allowCrop) {
    const remBounds = computeUsedLevelBounds(updated);
    if (remBounds) {
      const remTargetLeft = computeCenteredLeadingOffset(
        updated.width,
        remBounds.cols,
      );
      const remTargetTop = computeCenteredLeadingOffset(
        updated.height,
        remBounds.rows,
      );
      const remDx = remTargetLeft - remBounds.minX;
      const remDy = remTargetTop - remBounds.minY;
      if (remDx !== 0 || remDy !== 0) {
        updated = shiftLevelCoordinates(
          updated,
          remDx,
          remDy,
          updated.width,
          updated.height,
        );
      }
    }
  }

  return updated;
}

/**
 * Гарантирует рабочую область конструктора не меньше `MIN_GRID_SIZE (4×4)` с запасом `+1` клетку
 * вокруг занятых элементов при сохранении карты комьюнити или импорте кода в локальную библиотеку.
 */
export function ensureEditorWorkspaceGrid(level: LevelData): LevelData {
  return normalizeLevelWithExpansionMargin(level, {
    expansionMargin: SAFE_GRID_EXPANSION_MARGIN,
    minGridSize: MIN_GRID_SIZE,
  });
}
