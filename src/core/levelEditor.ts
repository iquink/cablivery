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
  normalizeMaxUndos,
} from './rules';
import { shiftLevelCoordinates } from './gridBounds';

export {
  SAFE_GRID_EXPANSION_MARGIN,
  UsedLevelBounds,
  computeSafeMinGridBounds,
  computeUsedLevelBounds,
  cropLevelToUsedBounds,
  ensureEditorWorkspaceGrid,
  getUsedLevelDimensions,
  normalizeLevelWithExpansionMargin,
  resizeLevelGrid,
  resizeLevelGridSafe,
  shiftLevelCoordinates,
} from './gridBounds';

export interface EditorTileTapResult {
  readonly level: LevelData;
  readonly shiftX: number;
  readonly shiftY: number;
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
    samePos(level.hackRemotePos, pos) ||
    samePos(level.invisibilityPos, pos) ||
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
    hackRemotePos: samePos(level.hackRemotePos, pos)
      ? null
      : level.hackRemotePos,
    invisibilityPos: samePos(level.invisibilityPos, pos)
      ? null
      : level.invisibilityPos,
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
      samePos(level.hackRemotePos, pos) ||
      samePos(level.invisibilityPos, pos) ||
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

  // Одноразовый радиопульт взлома размещается только на существующей и свободной плитке пола
  if (tool === 'HACK_REMOTE') {
    if (samePos(level.hackRemotePos, pos)) {
      return { ...level, hackRemotePos: null };
    }
    if (!hasTile(level.tiles, pos)) {
      return level;
    }

    const occupied =
      samePos(level.playerStart, pos) ||
      samePos(level.exitPos, pos) ||
      samePos(level.portalGunPos, pos) ||
      samePos(level.invisibilityPos, pos) ||
      hasCrateAt(level.crates, pos) ||
      hasWallAt(level.walls, pos) ||
      hasMonsterAt(level.monsters, pos) ||
      hasRepeaterPosAt(level.repeaters, pos) ||
      getPressurePlateAt(level.pressurePlates, pos) !== null;

    if (occupied) {
      return level;
    }

    return { ...level, hackRemotePos: { x: pos.x, y: pos.y } };
  }

  // Бонус невидимости на 1 ход («ниндзя») размещается только на свободной плитке пола
  if (tool === 'INVISIBILITY') {
    if (samePos(level.invisibilityPos, pos)) {
      return { ...level, invisibilityPos: null };
    }
    if (!hasTile(level.tiles, pos)) {
      return level;
    }

    const occupied =
      samePos(level.playerStart, pos) ||
      samePos(level.exitPos, pos) ||
      samePos(level.portalGunPos, pos) ||
      samePos(level.hackRemotePos, pos) ||
      hasCrateAt(level.crates, pos) ||
      hasWallAt(level.walls, pos) ||
      hasMonsterAt(level.monsters, pos) ||
      hasRepeaterPosAt(level.repeaters, pos) ||
      getPressurePlateAt(level.pressurePlates, pos) !== null;

    if (occupied) {
      return level;
    }

    return { ...level, invisibilityPos: { x: pos.x, y: pos.y } };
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
        hackRemotePos: samePos(withTile.hackRemotePos, pos)
          ? null
          : withTile.hackRemotePos,
        invisibilityPos: samePos(withTile.invisibilityPos, pos)
          ? null
          : withTile.invisibilityPos,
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
      // Запрещено ставить деревянный ящик поверх неподобранной Tunnel Gun, радиопульта или бонуса невидимости
      if (
        samePos(withTile.portalGunPos, pos) ||
        samePos(withTile.hackRemotePos, pos) ||
        samePos(withTile.invisibilityPos, pos)
      ) {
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

    case 'SENTRY': {
      const existingMonster = withTile.monsters.find((m) => samePos(m.pos, pos));
      if (existingMonster && getMonsterKind(existingMonster) === 'SENTRY') {
        // Повторный тап поворачивает направление контроля часового на 90° (удаление — долгим тапом)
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
      const newSentry: MonsterEntity = {
        id: `sentry-${pos.x}-${pos.y}-${Date.now().toString(36)}`,
        pos: { x: pos.x, y: pos.y },
        dir: 'DOWN_LEFT',
        kind: 'SENTRY',
      };
      return {
        ...cleared,
        monsters: [...cleared.monsters, newSentry],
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
 * `BRIDGE (мостик) -> NONE (пропасть) -> BARRIER A -> BARRIER B -> BARRIER C -> BRIDGE`.
 *
 * Первый тап по установленному мостику сразу ставит пропасть (`NONE`), а последующие тапы
 * последовательно переключают управляемые барьеры `A / B / C` (с автоматическим соблюдением
 * инварианта `barriers ⊆ edges`) и затем возвращают обычный мостик.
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

  if (currentState.kind === 'BRIDGE') {
    return {
      ...level,
      edges: level.edges.filter((k) => k !== key),
      barriers: level.barriers.filter((br) => br.key !== key),
    };
  }

  if (currentState.kind === 'NONE') {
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
    edges: ensureBridgeEdges,
    barriers: level.barriers.filter((br) => br.key !== key),
  };
}

/**
 * Переключает режим безлимитных отмен ходов (`unlimitedUndos`) в параметрах уровня конструктора `EDIT`.
 * Если значение не изменилось, возвращает исходную ссылку `level` (чтобы не запускать лишнее автосохранение).
 */
export function setLevelUnlimitedUndos(
  level: LevelData,
  unlimitedUndos: boolean,
): LevelData {
  if (level.unlimitedUndos === unlimitedUndos) {
    return level;
  }
  return {
    ...level,
    unlimitedUndos,
    maxUndos: normalizeMaxUndos(level.maxUndos),
  };
}

/**
 * Устанавливает число доступных отмен ходов (`maxUndos`, `0..999`), действующее при `unlimitedUndos === false`.
 * Возвращает исходную ссылку `level`, если нормализованное значение не изменилось.
 */
export function setLevelMaxUndos(level: LevelData, rawMaxUndos: number): LevelData {
  const normalized = normalizeMaxUndos(rawMaxUndos, level.maxUndos);
  if (level.maxUndos === normalized) {
    return level;
  }
  return {
    ...level,
    maxUndos: normalized,
  };
}

