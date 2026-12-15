import {
  CrateEntity,
  EdgeKey,
  EditorTool,
  GridPos,
  LevelData,
  MonsterEntity,
} from '../types/game';
import {
  ALL_DIRECTIONS,
  DIRECTION_VECTORS,
  MAX_GRID_SIZE,
  MIN_GRID_SIZE,
  areOrthogonalNeighbors,
  isInBounds,
  makeEdgeKey,
  parseEdgeKey,
  rotateDirectionClockwise,
  samePos,
} from './grid';
import {
  getEdgeState,
  getMonsterKind,
  getPressurePlateAt,
  hasCrateAt,
  hasMonsterAt,
  hasRepeaterPosAt,
  hasSpoolStandAt,
  hasTile,
  hasWallAt,
} from './rules';

export interface EditorTileTapResult {
  readonly level: LevelData;
  readonly shiftX: number;
  readonly shiftY: number;
}

/**
 * Изменяет размеры сетки уровня (вручную через модалку настроек), зажимая их в `[4..20]`
 * и аккуратно отсекая плитки, рёбра, барьеры и сущности, оказавшиеся за новым пределом.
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
    crates: level.crates.filter((c) => hasTile(tiles, c.pos)),
    walls: level.walls.filter((w) => hasTile(tiles, w)),
    monsters: level.monsters.filter((m) => hasTile(tiles, m.pos)),
    repeaters: level.repeaters.filter((r) => hasTile(tiles, r)),
    spoolStands: level.spoolStands.filter((s) => hasTile(tiles, s)),
    pressurePlates: level.pressurePlates.filter((p) => hasTile(tiles, p.pos)),
  };
}

/**
 * Гарантирует наличие плитки пола в клетке `pos`: если плитки ещё не было, создаёт её
 * и автоматически соединяет мостиками со всеми уже существующими соседними плитками.
 */
function ensureTileWithAutoEdges(level: LevelData, pos: GridPos): LevelData {
  if (!isInBounds(pos, level.width, level.height) || hasTile(level.tiles, pos)) {
    return level;
  }

  const nextTiles = [...level.tiles, { x: pos.x, y: pos.y }];
  const edgeSet = new Set<EdgeKey>(level.edges);

  for (const dir of ALL_DIRECTIONS) {
    const vec = DIRECTION_VECTORS[dir];
    const neighbor: GridPos = { x: pos.x + vec.x, y: pos.y + vec.y };
    if (hasTile(nextTiles, neighbor)) {
      edgeSet.add(makeEdgeKey(pos, neighbor));
    }
  }

  return {
    ...level,
    tiles: nextTiles,
    edges: Array.from(edgeSet),
  };
}

/**
 * Полностью очищает клетку `pos` от всех игровых объектов, сохраняя саму плитку пола.
 * Если на клетке не было ни одной сущности, возвращает исходную ссылку `level` без создания копии,
 * чтобы автосохранение срабатывало строго при реальном изменении уровня.
 */
export function removeEntitiesAt(level: LevelData, pos: GridPos): LevelData {
  const hasAnyEntity =
    samePos(level.playerStart, pos) ||
    samePos(level.exitPos, pos) ||
    samePos(level.portalGunPos, pos) ||
    hasCrateAt(level.crates, pos) ||
    hasWallAt(level.walls, pos) ||
    hasMonsterAt(level.monsters, pos) ||
    hasRepeaterPosAt(level.repeaters, pos) ||
    hasSpoolStandAt(level.spoolStands, pos) ||
    getPressurePlateAt(level.pressurePlates, pos) !== null;

  if (!hasAnyEntity) {
    return level;
  }

  return {
    ...level,
    playerStart: samePos(level.playerStart, pos) ? null : level.playerStart,
    exitPos: samePos(level.exitPos, pos) ? null : level.exitPos,
    portalGunPos: samePos(level.portalGunPos, pos) ? null : level.portalGunPos,
    crates: level.crates.filter((c) => !samePos(c.pos, pos)),
    walls: level.walls.filter((w) => !samePos(w, pos)),
    monsters: level.monsters.filter((m) => !samePos(m.pos, pos)),
    repeaters: level.repeaters.filter((r) => !samePos(r, pos)),
    spoolStands: level.spoolStands.filter((s) => !samePos(s, pos)),
    pressurePlates: level.pressurePlates.filter((p) => !samePos(p.pos, pos)),
  };
}

/**
 * Очищает клетку под сущности, которые имеют право стоять поверх нажимной кнопки
 * (старт игрока, подвижный деревянный ящик, монстр-баг).
 */
function removeEntitiesKeepPlate(level: LevelData, pos: GridPos): LevelData {
  return {
    ...removeEntitiesAt(level, pos),
    pressurePlates: level.pressurePlates,
  };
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
 * Сдвигает все координаты плиток, рёбер, барьеров и объектов уровня на `(dx, dy)`.
 * Используется при авторасширении сетки через левую (`x === 0`) или верхнюю (`y === 0`) границу,
 * чтобы освободить новый ряд/столбец с индексом `0`.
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

export interface UsedLevelBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly cols: number;
  readonly rows: number;
}

/**
 * Вычисляет плотный ограничивающий прямоугольник всех реально задействованных элементов уровня:
 * плиток пола, мостиков, управляемых барьеров, старта, выхода, портальной пушки, ящиков, стен,
 * монстров-багов, репитеров, монтажных стоек и нажимных кнопок.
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
 * Для полностью пустого черновика (0 плиток и объектов) возвращает текущий размер сетки редактора.
 */
export function getUsedLevelDimensions(level: LevelData): {
  readonly cols: number;
  readonly rows: number;
} {
  const bounds = computeUsedLevelBounds(level);
  if (!bounds) {
    return { cols: level.width, rows: level.height };
  }
  return { cols: bounds.cols, rows: bounds.rows };
}

/**
 * Обрезает копию уровня под фактические границы задействованных клеток и пересчитывает
 * все координаты в диапазон `[0..cols-1] × [0..rows-1]` для режима `PLAY` и публикации в комьюнити,
 * не затрагивая рабочую сетку конструктора `EDIT`.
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

/** Запас в 1 свободную клетку для экспансии у краёв сетки при безопасной обрезке и нормализации. */
export const SAFE_GRID_EXPANSION_MARGIN = 1;

function clampGridInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Единая формула целевого отступа слева/сверху для центрирования занятой области `usedSpan`
 * внутри сетки размера `targetSize`:
 * - на каждом чётном суммарном запасе (`targetSize - usedSpan`) отступы с обеих сторон равны;
 * - при пошаговом расширении на `+1` лишняя клетка чередуется между нижним и верхним краем
 *   (`Math.abs(leading - trailing) <= 1`), не давая постройке сползать в угол.
 */
function computeCenteredLeadingOffset(
  targetSize: number,
  usedSpan: number,
): number {
  return Math.max(0, Math.floor((targetSize - usedSpan) / 2));
}

/**
 * Вычисляет минимально допустимые ширину (`minCols`) и высоту (`minRows`) сетки
 * с буфером `expansionMargin` (+1 клетка со всех сторон ромба: `used + margin * 2`),
 * ограничивая результат снизу `MIN_GRID_SIZE`, а сверху текущими размерами сетки и `MAX_GRID_SIZE`.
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
 * Единая функция нормализации и обрезки уровня с буферным запасом `expansionMargin` (+1 клетка по умолчанию):
 * отсекает лишние пустые поля, центрирует занятую область внутри `[minGridSize .. MAX_GRID_SIZE]`
 * по формуле `Math.floor((size - used) / 2)` и синхронно пересчитывает координаты всех элементов
 * (плитки, мостики/барьеры, старт, выход, пушка, ящики, стены, баги, репитеры, стойки, кнопки).
 *
 * Идемпотентна: повторный вызов на уже нормализованном уровне сохраняет размеры и координаты.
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
 * Единый механизм изменения размеров сетки (расширение и обрезка) с пошаговым центрированием:
 * - при `allowCrop === false` (по умолчанию) ограничивает `nextCols`/`nextRows` снизу через
 *   `computeSafeMinGridBounds` (сохраняя буфер `+1` клетку по всем 4 сторонам ромба);
 * - при любом изменении размеров центрирует занятую область в новой сетке через
 *   `targetLeft = Math.floor((targetCols - usedWidth) / 2)` и `targetTop = Math.floor((targetRows - usedHeight) / 2)`,
 *   поэтому пошаговое расширение (`+1`) чередует стороны, а каждые `+2` возвращает строгую симметрию;
 * - при `allowCrop === true` допускает сжатие вплоть до `MIN_GRID_SIZE`, отсекает элементы вне новых границ
 *   и заново центрирует оставшуюся постройку внутри `targetCols × targetRows`.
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

  // Если принудительная обрезка отсекла краевые элементы и уменьшила габариты оставшейся постройки,
  // выравниваем остаток по центру новой сетки по той же формуле `targetLeft / targetTop`.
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
 * вокруг занятых элементов при сохранении уровня комьюнити или импорте кода в локальную библиотеку.
 */
export function ensureEditorWorkspaceGrid(level: LevelData): LevelData {
  return normalizeLevelWithExpansionMargin(level, {
    expansionMargin: SAFE_GRID_EXPANSION_MARGIN,
    minGridSize: MIN_GRID_SIZE,
  });
}

/**
 * Автоматически наращивает сетку до `MAX_GRID_SIZE (20x20)`, если в результате тапа
 * на край или угол рабочей области появилась новая плитка пола.
 *
 * Почему оси и края проверяются независимо:
 * - если тап пришёлся в угол (например, `(0, 0)` или `(width - 1, 0)`), сетка расширяется
 *   сразу по обеим осям за один шаг;
 * - при расширении со стороны `x === 0` или `y === 0` все существующие координаты сдвигаются
 *   на `(+1, 0)` / `(0, +1)`, а возвращаемые `shiftX` и `shiftY` передаются в `IsoBoard`,
 *   где камера синхронно компенсирует этот сдвиг в мировых координатах без визуального скачка.
 */
function autoExpandGridAfterTilePlacement(
  beforeLevel: LevelData,
  nextLevel: LevelData,
  placedPos: GridPos,
): EditorTileTapResult {
  const tileWasAdded =
    !hasTile(beforeLevel.tiles, placedPos) &&
    hasTile(nextLevel.tiles, placedPos);

  if (!tileWasAdded) {
    return { level: nextLevel, shiftX: 0, shiftY: 0 };
  }

  const origCols = beforeLevel.width;
  const origRows = beforeLevel.height;
  let nextCols = origCols;
  let nextRows = origRows;
  let shiftX = 0;
  let shiftY = 0;

  if (placedPos.x === origCols - 1 && nextCols < MAX_GRID_SIZE) {
    nextCols += 1;
  }
  if (placedPos.x === 0 && nextCols < MAX_GRID_SIZE) {
    nextCols += 1;
    shiftX += 1;
  }

  if (placedPos.y === origRows - 1 && nextRows < MAX_GRID_SIZE) {
    nextRows += 1;
  }
  if (placedPos.y === 0 && nextRows < MAX_GRID_SIZE) {
    nextRows += 1;
    shiftY += 1;
  }

  if (nextCols === origCols && nextRows === origRows) {
    return { level: nextLevel, shiftX: 0, shiftY: 0 };
  }

  return {
    level: shiftLevelCoordinates(nextLevel, shiftX, shiftY, nextCols, nextRows),
    shiftX,
    shiftY,
  };
}

function applyEditorTileTapCore(
  level: LevelData,
  tool: EditorTool,
  pos: GridPos,
): LevelData {
  if (!isInBounds(pos, level.width, level.height) || tool === 'EDGE') {
    return level;
  }

  if (tool === 'TILE') {
    if (hasTile(level.tiles, pos)) {
      const cleaned = removeEntitiesAt(level, pos);
      const nextTiles = cleaned.tiles.filter((t) => !samePos(t, pos));
      const nextEdges = cleaned.edges.filter((edgeKey) => {
        const parsed = parseEdgeKey(edgeKey);
        if (!parsed) return false;
        return !samePos(parsed[0], pos) && !samePos(parsed[1], pos);
      });
      const validEdgeSet = new Set<EdgeKey>(nextEdges);
      const nextBarriers = cleaned.barriers.filter((br) =>
        validEdgeSet.has(br.key),
      );
      return {
        ...cleaned,
        tiles: nextTiles,
        edges: nextEdges,
        barriers: nextBarriers,
      };
    }

    return ensureTileWithAutoEdges(level, pos);
  }

  // Портальная пушка размещается только на уже существующей и полностью свободной плитке пола
  if (tool === 'PORTAL_GUN') {
    if (samePos(level.portalGunPos, pos)) {
      return { ...level, portalGunPos: null };
    }
    if (!hasTile(level.tiles, pos)) {
      return level;
    }

    const occupied =
      samePos(level.playerStart, pos) ||
      samePos(level.exitPos, pos) ||
      hasCrateAt(level.crates, pos) ||
      hasWallAt(level.walls, pos) ||
      hasMonsterAt(level.monsters, pos) ||
      hasRepeaterPosAt(level.repeaters, pos) ||
      getPressurePlateAt(level.pressurePlates, pos) !== null;

    if (occupied) {
      return level;
    }

    return { ...level, portalGunPos: { x: pos.x, y: pos.y } };
  }

  // Все остальные инструменты при тапе по пустому слоту автоматически укладывают плитку пола
  const withTile = ensureTileWithAutoEdges(level, pos);

  switch (tool) {
    case 'PLAYER': {
      if (samePos(withTile.playerStart, pos)) {
        return { ...withTile, playerStart: null };
      }
      const cleared = removeEntitiesKeepPlate(withTile, pos);
      return { ...cleared, playerStart: { x: pos.x, y: pos.y } };
    }

    case 'EXIT': {
      if (samePos(withTile.exitPos, pos)) {
        return { ...withTile, exitPos: null };
      }
      // Сервер EXIT можно размещать под уже стоящим ящиком (в игре сервер может быть скрыт под ящиком)
      const cleared: LevelData = {
        ...removeEntitiesAt(withTile, pos),
        crates: withTile.crates,
      };
      return { ...cleared, exitPos: { x: pos.x, y: pos.y } };
    }

    case 'REPEATER': {
      if (hasRepeaterPosAt(withTile.repeaters, pos)) {
        return {
          ...withTile,
          repeaters: withTile.repeaters.filter((r) => !samePos(r, pos)),
        };
      }
      // Репитер можно подкладывать под уже стоящий ящик (ящик в игре проходит сквозь репитер)
      const cleared: LevelData = {
        ...removeEntitiesAt(withTile, pos),
        crates: withTile.crates,
      };
      return {
        ...cleared,
        repeaters: [...cleared.repeaters, { x: pos.x, y: pos.y }],
      };
    }

    case 'SPOOL_STAND': {
      if (hasSpoolStandAt(withTile.spoolStands, pos)) {
        return {
          ...withTile,
          spoolStands: withTile.spoolStands.filter((s) => !samePos(s, pos)),
        };
      }
      const cleared = removeEntitiesAt(withTile, pos);
      return {
        ...cleared,
        spoolStands: [...cleared.spoolStands, { x: pos.x, y: pos.y }],
      };
    }

    case 'BUTTON': {
      // Циклическое переключение канала кнопки: A -> B -> C -> удаление
      const existingPlate = getPressurePlateAt(withTile.pressurePlates, pos);
      if (existingPlate) {
        if (existingPlate.channel === 'A') {
          return {
            ...withTile,
            pressurePlates: withTile.pressurePlates.map((p) =>
              samePos(p.pos, pos) ? { ...p, channel: 'B' } : p,
            ),
          };
        }
        if (existingPlate.channel === 'B') {
          return {
            ...withTile,
            pressurePlates: withTile.pressurePlates.map((p) =>
              samePos(p.pos, pos) ? { ...p, channel: 'C' } : p,
            ),
          };
        }
        return {
          ...withTile,
          pressurePlates: withTile.pressurePlates.filter(
            (p) => !samePos(p.pos, pos),
          ),
        };
      }

      // Кнопку разрешено подкладывать прямо под стоящего игрока, деревянный ящик или монстра,
      // но статичные преграды и терминалы на этой клетке очищаются.
      const clearedForPlate: LevelData = {
        ...withTile,
        exitPos: samePos(withTile.exitPos, pos) ? null : withTile.exitPos,
        portalGunPos: samePos(withTile.portalGunPos, pos)
          ? null
          : withTile.portalGunPos,
        walls: withTile.walls.filter((w) => !samePos(w, pos)),
        repeaters: withTile.repeaters.filter((r) => !samePos(r, pos)),
        spoolStands: withTile.spoolStands.filter((s) => !samePos(s, pos)),
      };

      return {
        ...clearedForPlate,
        pressurePlates: [
          ...clearedForPlate.pressurePlates,
          { pos: { x: pos.x, y: pos.y }, channel: 'A' },
        ],
      };
    }

    case 'CRATE': {
      if (hasCrateAt(withTile.crates, pos)) {
        return {
          ...withTile,
          crates: withTile.crates.filter((c) => !samePos(c.pos, pos)),
        };
      }
      // Запрещено ставить деревянный ящик поверх неподобранной Tunnel Gun
      if (samePos(withTile.portalGunPos, pos)) {
        return level;
      }
      // Ящик может располагаться поверх нажимной плиты, розетки-репитера или сервера EXIT
      const cleared: LevelData = {
        ...removeEntitiesKeepPlate(withTile, pos),
        repeaters: withTile.repeaters,
        exitPos: withTile.exitPos,
      };
      const newCrate: CrateEntity = {
        id: `crate-${pos.x}-${pos.y}-${Date.now().toString(36)}`,
        pos: { x: pos.x, y: pos.y },
      };
      return {
        ...cleared,
        crates: [...cleared.crates, newCrate],
      };
    }

    case 'WALL': {
      if (hasWallAt(withTile.walls, pos)) {
        return {
          ...withTile,
          walls: withTile.walls.filter((w) => !samePos(w, pos)),
        };
      }
      const cleared = removeEntitiesAt(withTile, pos);
      return {
        ...cleared,
        walls: [...cleared.walls, { x: pos.x, y: pos.y }],
      };
    }

    case 'MONSTER': {
      const existingMonster = withTile.monsters.find((m) => samePos(m.pos, pos));
      if (existingMonster && getMonsterKind(existingMonster) === 'PATROL') {
        return {
          ...withTile,
          monsters: withTile.monsters.map((m) =>
            samePos(m.pos, pos)
              ? { ...m, dir: rotateDirectionClockwise(m.dir) }
              : m,
          ),
        };
      }
      const cleared = removeEntitiesKeepPlate(withTile, pos);
      const newMonster: MonsterEntity = {
        id: `mon-${pos.x}-${pos.y}-${Date.now().toString(36)}`,
        pos: { x: pos.x, y: pos.y },
        dir: 'UP_LEFT',
      };
      return {
        ...cleared,
        monsters: [...cleared.monsters, newMonster],
      };
    }

    case 'HUNTER': {
      const existingMonster = withTile.monsters.find((m) => samePos(m.pos, pos));
      if (existingMonster && getMonsterKind(existingMonster) === 'HUNTER') {
        // Повторный тап поворачивает направление слежки охотника на 90° (удаление — долгим тапом, как у MONSTER)
        return {
          ...withTile,
          monsters: withTile.monsters.map((m) =>
            samePos(m.pos, pos)
              ? { ...m, dir: rotateDirectionClockwise(m.dir) }
              : m,
          ),
        };
      }
      const cleared = removeEntitiesKeepPlate(withTile, pos);
      const newHunter: MonsterEntity = {
        id: `hunter-${pos.x}-${pos.y}-${Date.now().toString(36)}`,
        pos: { x: pos.x, y: pos.y },
        dir: 'DOWN_LEFT',
        kind: 'HUNTER',
      };
      return {
        ...cleared,
        monsters: [...cleared.monsters, newHunter],
      };
    }
  }
}

/** Применяет инструмент конструктора к клетке `pos` и возвращает обновлённый уровень вместе со сдвигом сетки. */
export function applyEditorTileTapWithShift(
  level: LevelData,
  tool: EditorTool,
  pos: GridPos,
): EditorTileTapResult {
  const nextLevel = applyEditorTileTapCore(level, tool, pos);
  if (nextLevel === level) {
    return { level, shiftX: 0, shiftY: 0 };
  }
  return autoExpandGridAfterTilePlacement(level, nextLevel, pos);
}

/** Упрощённая обёртка над `applyEditorTileTapWithShift`, когда сдвиг камеры не требуется. */
export function applyEditorTileTap(
  level: LevelData,
  tool: EditorTool,
  pos: GridPos,
): LevelData {
  return applyEditorTileTapWithShift(level, tool, pos).level;
}

/**
 * Циклическое переключение ребра между соседними плитками `a` и `b` (инструмент `EDGE` / `Bridge`):
 * `NONE (пропасть) -> BRIDGE (мостик) -> BARRIER A -> BARRIER B -> BARRIER C -> NONE`.
 */
export function applyEditorEdgeToggle(
  level: LevelData,
  a: GridPos,
  b: GridPos,
): LevelData {
  if (
    !areOrthogonalNeighbors(a, b) ||
    !hasTile(level.tiles, a) ||
    !hasTile(level.tiles, b)
  ) {
    return level;
  }

  const key = makeEdgeKey(a, b);
  const currentState = getEdgeState(level.edges, level.barriers, a, b);
  const ensureBridgeEdges = level.edges.includes(key)
    ? level.edges
    : [...level.edges, key];

  if (currentState.kind === 'NONE') {
    return {
      ...level,
      edges: ensureBridgeEdges,
      barriers: level.barriers.filter((br) => br.key !== key),
    };
  }

  if (currentState.kind === 'BRIDGE') {
    return {
      ...level,
      edges: ensureBridgeEdges,
      barriers: [
        ...level.barriers.filter((br) => br.key !== key),
        { key, channel: 'A' },
      ],
    };
  }

  if (currentState.channel === 'A') {
    return {
      ...level,
      edges: ensureBridgeEdges,
      barriers: level.barriers.map((br) =>
        br.key === key ? { key, channel: 'B' } : br,
      ),
    };
  }

  if (currentState.channel === 'B') {
    return {
      ...level,
      edges: ensureBridgeEdges,
      barriers: level.barriers.map((br) =>
        br.key === key ? { key, channel: 'C' } : br,
      ),
    };
  }

  return {
    ...level,
    edges: level.edges.filter((k) => k !== key),
    barriers: level.barriers.filter((br) => br.key !== key),
  };
}

