import {
  BoxEntity,
  BoxKind,
  CableSegment,
  DefeatReason,
  EdgeKey,
  EditorTool,
  GameAction,
  GameSnapshot,
  GameState,
  GameStatus,
  GameStepEvent,
  GridDirection,
  GridPos,
  LevelData,
  LevelValidationResult,
  MonsterEntity,
  PortalColor,
  PortalPair,
  RepeaterNode,
} from '../types/game';

export const MIN_GRID_SIZE = 4;
export const MAX_GRID_SIZE = 10;

export const DIRECTION_VECTORS: Readonly<Record<GridDirection, GridPos>> = {
  UP_LEFT: { x: -1, y: 0 },
  UP_RIGHT: { x: 0, y: -1 },
  DOWN_RIGHT: { x: 1, y: 0 },
  DOWN_LEFT: { x: 0, y: 1 },
};

export const ALL_DIRECTIONS: readonly GridDirection[] = [
  'UP_LEFT',
  'UP_RIGHT',
  'DOWN_RIGHT',
  'DOWN_LEFT',
];

export function rotateDirectionClockwise(dir: GridDirection): GridDirection {
  switch (dir) {
    case 'UP_LEFT':
      return 'UP_RIGHT';
    case 'UP_RIGHT':
      return 'DOWN_RIGHT';
    case 'DOWN_RIGHT':
      return 'DOWN_LEFT';
    case 'DOWN_LEFT':
      return 'UP_LEFT';
  }
}

export function oppositeDirection(dir: GridDirection): GridDirection {
  switch (dir) {
    case 'UP_LEFT':
      return 'DOWN_RIGHT';
    case 'DOWN_RIGHT':
      return 'UP_LEFT';
    case 'UP_RIGHT':
      return 'DOWN_LEFT';
    case 'DOWN_LEFT':
      return 'UP_RIGHT';
  }
}

export function samePos(
  a: GridPos | null | undefined,
  b: GridPos | null | undefined,
): boolean {
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y;
}

export function posKey(pos: GridPos): string {
  return `${pos.x},${pos.y}`;
}

export function isInBounds(pos: GridPos, width: number, height: number): boolean {
  return pos.x >= 0 && pos.x < width && pos.y >= 0 && pos.y < height;
}

export function areOrthogonalNeighbors(a: GridPos, b: GridPos): boolean {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

export function makeEdgeKey(a: GridPos, b: GridPos): EdgeKey {
  if (a.x < b.x || (a.x === b.x && a.y <= b.y)) {
    return `${a.x},${a.y}-${b.x},${b.y}`;
  }
  return `${b.x},${b.y}-${a.x},${a.y}`;
}

export function parseEdgeKey(key: EdgeKey): [GridPos, GridPos] | null {
  const parts = key.split('-');
  if (parts.length !== 2) return null;
  const [left, right] = parts;
  const [x1, y1] = left.split(',').map(Number);
  const [x2, y2] = right.split(',').map(Number);
  if ([x1, y1, x2, y2].some((n) => !Number.isInteger(n))) return null;
  return [
    { x: x1, y: y1 },
    { x: x2, y: y2 },
  ];
}

export function hasTile(tiles: readonly GridPos[], pos: GridPos): boolean {
  return tiles.some((t) => t.x === pos.x && t.y === pos.y);
}

export function hasEdge(edges: readonly EdgeKey[], a: GridPos, b: GridPos): boolean {
  if (!areOrthogonalNeighbors(a, b)) return false;
  const key = makeEdgeKey(a, b);
  return edges.includes(key);
}

export function hasSurfaceCableAt(
  cablePath: readonly CableSegment[],
  pos: GridPos,
): boolean {
  return cablePath.some(
    (seg) => samePos(seg.from, pos) || samePos(seg.to, pos),
  );
}

export function hasCableJackAt(
  cableJacks: readonly GridPos[],
  pos: GridPos,
): boolean {
  return cableJacks.some((jack) => samePos(jack, pos));
}

export function hasRepeaterNodeAt(
  repeaters: readonly RepeaterNode[],
  pos: GridPos,
): boolean {
  return repeaters.some((r) => samePos(r.pos, pos));
}

export function hasRepeaterPosAt(
  repeaters: readonly GridPos[] | undefined,
  pos: GridPos,
): boolean {
  return (repeaters ?? []).some((r) => samePos(r, pos));
}

export function countConnectedRepeaters(
  repeaters: readonly RepeaterNode[],
): number {
  return repeaters.filter((r) => r.isConnected).length;
}

export function areAllRepeatersConnected(
  repeaters: readonly RepeaterNode[],
): boolean {
  return repeaters.every((r) => r.isConnected);
}

function addUniquePos(list: readonly GridPos[], pos: GridPos): GridPos[] {
  if (list.some((item) => samePos(item, pos))) {
    return list.map((item) => ({ x: item.x, y: item.y }));
  }
  return [...list.map((item) => ({ x: item.x, y: item.y })), { x: pos.x, y: pos.y }];
}

export function isHardcoreBudgetActive(
  state: Pick<GameState, 'hardcoreMode' | 'maxCableLength'>,
): boolean {
  return Boolean(
    state.hardcoreMode &&
      typeof state.maxCableLength === 'number' &&
      state.maxCableLength > 0,
  );
}

export function cloneLevelData(level: LevelData): LevelData {
  return {
    width: level.width,
    height: level.height,
    tiles: level.tiles.map((t) => ({ x: t.x, y: t.y })),
    edges: [...level.edges],
    playerStart: level.playerStart
      ? { x: level.playerStart.x, y: level.playerStart.y }
      : null,
    exitPos: level.exitPos ? { x: level.exitPos.x, y: level.exitPos.y } : null,
    portalGunPos: level.portalGunPos
      ? { x: level.portalGunPos.x, y: level.portalGunPos.y }
      : null,
    boxes: level.boxes.map((b) => ({
      id: b.id,
      kind: b.kind,
      pos: { x: b.pos.x, y: b.pos.y },
    })),
    monsters: level.monsters.map((m) => ({
      id: m.id,
      dir: m.dir,
      pos: { x: m.pos.x, y: m.pos.y },
    })),
    repeaters: (level.repeaters ?? []).map((r) => ({ x: r.x, y: r.y })),
    ...(typeof level.maxCableLength === 'number' && level.maxCableLength > 0
      ? { maxCableLength: Math.floor(level.maxCableLength) }
      : {}),
    ...(typeof level.hardcoreMode === 'boolean'
      ? { hardcoreMode: level.hardcoreMode }
      : {}),
  };
}

function extractSnapshot(state: GameState): GameSnapshot {
  return {
    playerPos: { x: state.playerPos.x, y: state.playerPos.y },
    boxes: state.boxes.map((b) => ({
      id: b.id,
      kind: b.kind,
      pos: { x: b.pos.x, y: b.pos.y },
    })),
    monsters: state.monsters.map((m) => ({
      id: m.id,
      dir: m.dir,
      pos: { x: m.pos.x, y: m.pos.y },
    })),
    repeaters: state.repeaters.map((r) => ({
      id: r.id,
      pos: { x: r.pos.x, y: r.pos.y },
      isConnected: r.isConnected,
    })),
    portals: {
      orange: state.portals.orange
        ? { x: state.portals.orange.x, y: state.portals.orange.y }
        : null,
      blue: state.portals.blue
        ? { x: state.portals.blue.x, y: state.portals.blue.y }
        : null,
    },
    hasPortalGun: state.hasPortalGun,
    portalGunPos: state.portalGunPos
      ? { x: state.portalGunPos.x, y: state.portalGunPos.y }
      : null,
    hasSpool: state.hasSpool,
    spoolPos: state.spoolPos
      ? { x: state.spoolPos.x, y: state.spoolPos.y }
      : null,
    cablePath: state.cablePath.map((seg) => ({
      from: { x: seg.from.x, y: seg.from.y },
      to: { x: seg.to.x, y: seg.to.y },
    })),
    cableJacks: state.cableJacks.map((j) => ({ x: j.x, y: j.y })),
    cableLength: state.cableLength,
    status: state.status,
    defeatReason: state.defeatReason,
    turnCount: state.turnCount,
    lastEvent: state.lastEvent,
  };
}

export function validateLevelForPlay(level: LevelData): LevelValidationResult {
  if (level.tiles.length === 0) {
    return { valid: false, reason: 'Добавьте хотя бы одну плитку пола' };
  }
  if (!level.playerStart || !hasTile(level.tiles, level.playerStart)) {
    return { valid: false, reason: 'Установите стартовую позицию игрока (Player)' };
  }
  if (!level.exitPos || !hasTile(level.tiles, level.exitPos)) {
    return { valid: false, reason: 'Установите клетку выхода (Exit)' };
  }
  return { valid: true };
}

export function createGameStateFromLevel(level: LevelData): GameState {
  const cloned = cloneLevelData(level);
  const fallbackPos: GridPos = cloned.tiles[0] ?? { x: 0, y: 0 };
  const initialPlayer: GridPos = cloned.playerStart ?? fallbackPos;

  const initialRepeaters: RepeaterNode[] = (cloned.repeaters ?? []).map(
    (pos, idx) => ({
      id: `rep-${idx}-${pos.x}-${pos.y}`,
      pos: { x: pos.x, y: pos.y },
      isConnected: samePos(pos, initialPlayer),
    }),
  );

  const initialPortalGunPos: GridPos | null =
    cloned.portalGunPos &&
    hasTile(cloned.tiles, cloned.portalGunPos) &&
    !samePos(cloned.portalGunPos, initialPlayer)
      ? { x: cloned.portalGunPos.x, y: cloned.portalGunPos.y }
      : null;

  const initialMonsters = cloned.monsters;
  const caughtAtStart = initialMonsters.some((m) => samePos(m.pos, initialPlayer));
  const wonAtStart =
    !caughtAtStart &&
    cloned.exitPos !== null &&
    samePos(initialPlayer, cloned.exitPos) &&
    areAllRepeatersConnected(initialRepeaters);

  const initialStatus: GameStatus = caughtAtStart
    ? 'DEFEAT'
    : wonAtStart
      ? 'VICTORY'
      : 'PLAYING';

  return {
    width: cloned.width,
    height: cloned.height,
    tiles: cloned.tiles,
    edges: cloned.edges,
    playerStart: cloned.playerStart,
    exitPos: cloned.exitPos,
    maxCableLength: cloned.maxCableLength,
    hardcoreMode: Boolean(cloned.hardcoreMode),
    playerPos: initialPlayer,
    boxes: cloned.boxes,
    monsters: initialMonsters,
    repeaters: initialRepeaters,
    portals: { orange: null, blue: null },
    hasPortalGun: false,
    portalGunPos: initialPortalGunPos,
    hasSpool: true,
    spoolPos: null,
    cablePath: [],
    cableJacks: [],
    cableLength: 0,
    status: initialStatus,
    defeatReason: caughtAtStart ? 'MONSTER_CAUGHT' : null,
    turnCount: 0,
    lastEvent: 'INIT',
    history: [],
  };
}

export function toggleSpool(state: GameState): GameState {
  if (state.status !== 'PLAYING') {
    return state;
  }

  if (state.hasSpool) {
    const snapshot = extractSnapshot(state);
    return {
      ...state,
      hasSpool: false,
      spoolPos: { x: state.playerPos.x, y: state.playerPos.y },
      lastEvent: 'SPOOL_DROPPED',
      history: [...state.history, snapshot],
    };
  }

  if (!state.spoolPos || !samePos(state.playerPos, state.spoolPos)) {
    return state;
  }

  const snapshot = extractSnapshot(state);
  const nextRepeaters = state.repeaters.map((r) =>
    samePos(r.pos, state.playerPos) ? { ...r, isConnected: true } : r,
  );
  const wonNow =
    state.exitPos !== null &&
    samePos(state.playerPos, state.exitPos) &&
    areAllRepeatersConnected(nextRepeaters);

  return {
    ...state,
    hasSpool: true,
    spoolPos: null,
    repeaters: nextRepeaters,
    status: wonNow ? 'VICTORY' : 'PLAYING',
    lastEvent: 'SPOOL_PICKED',
    history: [...state.history, snapshot],
  };
}

/**
 * Вычисляет все доступные для выстрела порталом плитки по 4 ортогональным лучам
 * от текущей позиции игрока. Требует подобранной портальной пушки (hasPortalGun === true).
 */
export function getValidPortalTargets(
  state: GameState,
  color: PortalColor,
): GridPos[] {
  if (state.status !== 'PLAYING' || !state.hasPortalGun) {
    return [];
  }

  const targets: GridPos[] = [];
  const sameColorPortal =
    color === 'ORANGE' ? state.portals.orange : state.portals.blue;
  const otherColorPortal =
    color === 'ORANGE' ? state.portals.blue : state.portals.orange;

  for (const dir of ALL_DIRECTIONS) {
    const vec = DIRECTION_VECTORS[dir];
    let step = 1;
    while (true) {
      const candidate: GridPos = {
        x: state.playerPos.x + vec.x * step,
        y: state.playerPos.y + vec.y * step,
      };

      if (!isInBounds(candidate, state.width, state.height)) {
        break;
      }

      const blockedByBox = state.boxes.some((b) => samePos(b.pos, candidate));
      const blockedByMonster = state.monsters.some((m) =>
        samePos(m.pos, candidate),
      );
      if (blockedByBox || blockedByMonster) {
        break;
      }

      if (hasTile(state.tiles, candidate)) {
        const isExit = samePos(candidate, state.exitPos);
        const isRepeater = hasRepeaterNodeAt(state.repeaters, candidate);
        const isPortalGunItem =
          state.portalGunPos !== null && samePos(candidate, state.portalGunPos);
        const isOtherPortal = samePos(candidate, otherColorPortal);
        const isSamePortal = samePos(candidate, sameColorPortal);
        const hasSpoolOnFloor =
          state.spoolPos !== null && samePos(candidate, state.spoolPos);
        const hasCable = hasSurfaceCableAt(state.cablePath, candidate);
        const hasJack = hasCableJackAt(state.cableJacks, candidate);

        if (
          !isExit &&
          !isRepeater &&
          !isPortalGunItem &&
          !isOtherPortal &&
          !isSamePortal &&
          !hasSpoolOnFloor &&
          !hasCable &&
          !hasJack
        ) {
          targets.push(candidate);
        }
      }

      step += 1;
    }
  }

  return targets;
}

export function placePortal(
  state: GameState,
  color: PortalColor,
  target: GridPos,
): GameState {
  if (state.status !== 'PLAYING' || !state.hasPortalGun) {
    return state;
  }

  const validTargets = getValidPortalTargets(state, color);
  if (!validTargets.some((t) => samePos(t, target))) {
    return state;
  }

  const snapshot = extractSnapshot(state);
  const nextPortals: PortalPair =
    color === 'ORANGE'
      ? { orange: { x: target.x, y: target.y }, blue: state.portals.blue }
      : { orange: state.portals.orange, blue: { x: target.x, y: target.y } };

  return {
    ...state,
    portals: nextPortals,
    lastEvent: 'PORTAL_PLACED',
    history: [...state.history, snapshot],
  };
}

/**
 * Выполняет один пошаговый цикл хода игрока:
 * 1. Перемещение игрока (прокладка кабеля, подключение репитера, автоматический подбор PORTAL_GUN)
 * 2. Срабатывание одноразовой пары порталов
 * 3. Шаг монстров (телепортация монстров и проверка повреждения открытого кабеля)
 * 4. Проверка разблокировки репитеров и победы на EXIT с катушкой в руках
 */
export function movePlayer(state: GameState, direction: GridDirection): GameState {
  if (state.status !== 'PLAYING') {
    return state;
  }

  const vec = DIRECTION_VECTORS[direction];
  const nextPos: GridPos = {
    x: state.playerPos.x + vec.x,
    y: state.playerPos.y + vec.y,
  };

  if (
    !isInBounds(nextPos, state.width, state.height) ||
    !hasTile(state.tiles, nextPos) ||
    !hasEdge(state.edges, state.playerPos, nextPos)
  ) {
    return state;
  }

  if (state.hasSpool && hasSurfaceCableAt(state.cablePath, nextPos)) {
    return state;
  }

  const budgetActive = isHardcoreBudgetActive(state);
  const budgetMax = state.maxCableLength ?? Infinity;
  if (state.hasSpool && budgetActive && state.cableLength + 1 > budgetMax) {
    return state;
  }

  const boxAtNext = state.boxes.find((b) => samePos(b.pos, nextPos));
  if (boxAtNext?.kind === 'RED') {
    return state;
  }

  const nextBoxes: BoxEntity[] = state.boxes.map((b) => ({
    ...b,
    pos: { ...b.pos },
  }));
  const nextMonsters: MonsterEntity[] = state.monsters.map((m) => ({
    ...m,
    pos: { ...m.pos },
  }));
  const nextRepeaters: RepeaterNode[] = state.repeaters.map((r) => ({
    id: r.id,
    pos: { x: r.pos.x, y: r.pos.y },
    isConnected: r.isConnected,
  }));
  let nextPortals: PortalPair = {
    orange: state.portals.orange ? { ...state.portals.orange } : null,
    blue: state.portals.blue ? { ...state.portals.blue } : null,
  };
  let nextHasPortalGun = state.hasPortalGun;
  let nextPortalGunPos: GridPos | null = state.portalGunPos
    ? { x: state.portalGunPos.x, y: state.portalGunPos.y }
    : null;
  const nextCablePath: CableSegment[] = state.cablePath.map((seg) => ({
    from: { x: seg.from.x, y: seg.from.y },
    to: { x: seg.to.x, y: seg.to.y },
  }));
  let nextCableJacks: GridPos[] = state.cableJacks.map((j) => ({
    x: j.x,
    y: j.y,
  }));
  let nextCableLength = state.cableLength;

  let pushedBoxId: string | null = null;
  let stepEvent: GameStepEvent = 'MOVED';

  // 1. Действие игрока и толкание зелёного ящика
  if (boxAtNext?.kind === 'GREEN') {
    const beyondPos: GridPos = {
      x: nextPos.x + vec.x,
      y: nextPos.y + vec.y,
    };

    const canPush =
      isInBounds(beyondPos, state.width, state.height) &&
      hasTile(state.tiles, beyondPos) &&
      hasEdge(state.edges, nextPos, beyondPos) &&
      !nextBoxes.some((b) => samePos(b.pos, beyondPos)) &&
      !nextMonsters.some((m) => samePos(m.pos, beyondPos)) &&
      !hasRepeaterNodeAt(nextRepeaters, beyondPos) &&
      !hasSurfaceCableAt(nextCablePath, beyondPos) &&
      !(state.spoolPos && samePos(state.spoolPos, beyondPos)) &&
      !(nextPortalGunPos && samePos(nextPortalGunPos, beyondPos));

    if (!canPush) {
      return state;
    }

    const idx = nextBoxes.findIndex((b) => b.id === boxAtNext.id);
    nextBoxes[idx] = {
      ...nextBoxes[idx],
      pos: beyondPos,
    };
    pushedBoxId = boxAtNext.id;
    stepEvent = 'PUSHED_BOX';
  }

  let nextPlayerPos: GridPos = nextPos;
  let nextStatus: GameStatus = 'PLAYING';
  let nextDefeatReason: DefeatReason | null = null;

  if (state.hasSpool) {
    nextCablePath.push({
      from: { x: state.playerPos.x, y: state.playerPos.y },
      to: { x: nextPos.x, y: nextPos.y },
    });
    nextCableLength += 1;

    for (let i = 0; i < nextRepeaters.length; i += 1) {
      if (samePos(nextRepeaters[i].pos, nextPlayerPos)) {
        nextRepeaters[i] = { ...nextRepeaters[i], isConnected: true };
      }
    }
  }

  // Автоматический подбор портальной пушки при наступлении на её клетку
  if (
    !nextHasPortalGun &&
    nextPortalGunPos !== null &&
    samePos(nextPlayerPos, nextPortalGunPos)
  ) {
    nextHasPortalGun = true;
    nextPortalGunPos = null;
    stepEvent = 'PORTAL_GUN_PICKED';
  }

  if (nextMonsters.some((m) => samePos(m.pos, nextPlayerPos))) {
    nextStatus = 'DEFEAT';
    nextDefeatReason = 'MONSTER_CAUGHT';
  }

  // 2. Срабатывание одноразового портала
  if (
    nextStatus === 'PLAYING' &&
    nextPortals.orange !== null &&
    nextPortals.blue !== null
  ) {
    if (pushedBoxId !== null) {
      const boxIndex = nextBoxes.findIndex((b) => b.id === pushedBoxId);
      const pushedBox = nextBoxes[boxIndex];
      const boxExitPortal = samePos(pushedBox.pos, nextPortals.orange)
        ? nextPortals.blue
        : samePos(pushedBox.pos, nextPortals.blue)
          ? nextPortals.orange
          : null;

      if (boxExitPortal !== null) {
        const exitOccupied =
          samePos(nextPlayerPos, boxExitPortal) ||
          nextBoxes.some(
            (b) => b.id !== pushedBox.id && samePos(b.pos, boxExitPortal),
          ) ||
          nextMonsters.some((m) => samePos(m.pos, boxExitPortal)) ||
          hasRepeaterNodeAt(nextRepeaters, boxExitPortal) ||
          hasSurfaceCableAt(nextCablePath, boxExitPortal) ||
          Boolean(state.spoolPos && samePos(state.spoolPos, boxExitPortal)) ||
          Boolean(nextPortalGunPos && samePos(nextPortalGunPos, boxExitPortal));

        if (!exitOccupied) {
          nextBoxes[boxIndex] = {
            ...pushedBox,
            pos: { x: boxExitPortal.x, y: boxExitPortal.y },
          };
          nextPortals = { orange: null, blue: null };
          stepEvent = 'TELEPORTED_BOX';
        }
      }
    }

    if (nextPortals.orange !== null && nextPortals.blue !== null) {
      const entryPortal = samePos(nextPlayerPos, nextPortals.orange)
        ? nextPortals.orange
        : samePos(nextPlayerPos, nextPortals.blue)
          ? nextPortals.blue
          : null;
      const playerExitPortal = samePos(nextPlayerPos, nextPortals.orange)
        ? nextPortals.blue
        : samePos(nextPlayerPos, nextPortals.blue)
          ? nextPortals.orange
          : null;

      if (entryPortal !== null && playerExitPortal !== null) {
        const exitOccupied =
          nextBoxes.some((b) => samePos(b.pos, playerExitPortal)) ||
          nextMonsters.some((m) => samePos(m.pos, playerExitPortal)) ||
          (state.hasSpool && hasSurfaceCableAt(nextCablePath, playerExitPortal));

        if (!exitOccupied) {
          if (state.hasSpool) {
            if (budgetActive && nextCableLength + 1 > budgetMax) {
              return state;
            }
            nextCableJacks = addUniquePos(
              addUniquePos(nextCableJacks, entryPortal),
              playerExitPortal,
            );
            nextCableLength += 1;
          }

          nextPlayerPos = { x: playerExitPortal.x, y: playerExitPortal.y };
          nextPortals = { orange: null, blue: null };
          stepEvent = 'TELEPORTED_PLAYER';

          if (state.hasSpool) {
            for (let i = 0; i < nextRepeaters.length; i += 1) {
              if (samePos(nextRepeaters[i].pos, nextPlayerPos)) {
                nextRepeaters[i] = { ...nextRepeaters[i], isConnected: true };
              }
            }
          }

          if (
            !nextHasPortalGun &&
            nextPortalGunPos !== null &&
            samePos(nextPlayerPos, nextPortalGunPos)
          ) {
            nextHasPortalGun = true;
            nextPortalGunPos = null;
            stepEvent = 'PORTAL_GUN_PICKED';
          }
        }
      }
    }
  }

  // 3. Ход монстров, телепортация монстров и проверка повреждения открытого кабеля
  if (nextStatus === 'PLAYING') {
    for (let i = 0; i < nextMonsters.length; i += 1) {
      const monster = nextMonsters[i];
      const mVec = DIRECTION_VECTORS[monster.dir];
      const mTarget: GridPos = {
        x: monster.pos.x + mVec.x,
        y: monster.pos.y + mVec.y,
      };

      const isBlocked =
        !isInBounds(mTarget, state.width, state.height) ||
        !hasTile(state.tiles, mTarget) ||
        !hasEdge(state.edges, monster.pos, mTarget) ||
        nextBoxes.some((b) => samePos(b.pos, mTarget)) ||
        nextMonsters.some((other, idx) => idx !== i && samePos(other.pos, mTarget));

      if (isBlocked) {
        nextMonsters[i] = {
          ...monster,
          dir: oppositeDirection(monster.dir),
        };
      } else {
        let finalMonsterPos: GridPos = mTarget;

        if (nextPortals.orange !== null && nextPortals.blue !== null) {
          const mExitPortal = samePos(mTarget, nextPortals.orange)
            ? nextPortals.blue
            : samePos(mTarget, nextPortals.blue)
              ? nextPortals.orange
              : null;

          if (mExitPortal !== null) {
            const exitBusy =
              samePos(nextPlayerPos, mExitPortal) ||
              nextBoxes.some((b) => samePos(b.pos, mExitPortal)) ||
              nextMonsters.some(
                (other, idx) => idx !== i && samePos(other.pos, mExitPortal),
              );

            if (!exitBusy) {
              finalMonsterPos = { x: mExitPortal.x, y: mExitPortal.y };
              nextPortals = { orange: null, blue: null };
            }
          }
        }

        nextMonsters[i] = {
          ...monster,
          pos: finalMonsterPos,
        };
      }
    }

    if (nextMonsters.some((m) => samePos(m.pos, nextPlayerPos))) {
      nextStatus = 'DEFEAT';
      nextDefeatReason = 'MONSTER_CAUGHT';
    }

    if (nextStatus === 'PLAYING') {
      const cableDamaged = nextMonsters.some((m) => {
        if (hasCableJackAt(nextCableJacks, m.pos)) {
          return false;
        }
        const steppedOnCable = hasSurfaceCableAt(nextCablePath, m.pos);
        const steppedOnSpool =
          state.spoolPos !== null && samePos(m.pos, state.spoolPos);
        return steppedOnCable || steppedOnSpool;
      });

      if (cableDamaged) {
        nextStatus = 'DEFEAT';
        nextDefeatReason = 'CABLE_CUT';
      }
    }
  }

  // 4. Проверка победы
  if (
    nextStatus === 'PLAYING' &&
    state.exitPos !== null &&
    samePos(nextPlayerPos, state.exitPos)
  ) {
    if (!areAllRepeatersConnected(nextRepeaters)) {
      stepEvent = 'EXIT_LOCKED_REPEATERS';
    } else if (!state.hasSpool) {
      stepEvent = 'EXIT_WITHOUT_SPOOL';
    } else {
      nextStatus = 'VICTORY';
    }
  }

  const snapshot = extractSnapshot(state);

  return {
    ...state,
    playerPos: nextPlayerPos,
    boxes: nextBoxes,
    monsters: nextMonsters,
    repeaters: nextRepeaters,
    portals: nextPortals,
    hasPortalGun: nextHasPortalGun,
    portalGunPos: nextPortalGunPos,
    cablePath: nextCablePath,
    cableJacks: nextCableJacks,
    cableLength: nextCableLength,
    status: nextStatus,
    defeatReason: nextDefeatReason,
    turnCount: state.turnCount + 1,
    lastEvent: stepEvent,
    history: [...state.history, snapshot],
  };
}

export function undoGame(state: GameState): GameState {
  if (state.history.length === 0) {
    return state;
  }

  const previous = state.history[state.history.length - 1];
  const nextHistory = state.history.slice(0, -1);

  return {
    ...state,
    playerPos: { ...previous.playerPos },
    boxes: previous.boxes.map((b) => ({ ...b, pos: { ...b.pos } })),
    monsters: previous.monsters.map((m) => ({ ...m, pos: { ...m.pos } })),
    repeaters: previous.repeaters.map((r) => ({
      id: r.id,
      pos: { x: r.pos.x, y: r.pos.y },
      isConnected: r.isConnected,
    })),
    portals: {
      orange: previous.portals.orange ? { ...previous.portals.orange } : null,
      blue: previous.portals.blue ? { ...previous.portals.blue } : null,
    },
    hasPortalGun: previous.hasPortalGun,
    portalGunPos: previous.portalGunPos ? { ...previous.portalGunPos } : null,
    hasSpool: previous.hasSpool,
    spoolPos: previous.spoolPos ? { ...previous.spoolPos } : null,
    cablePath: previous.cablePath.map((seg) => ({
      from: { x: seg.from.x, y: seg.from.y },
      to: { x: seg.to.x, y: seg.to.y },
    })),
    cableJacks: previous.cableJacks.map((j) => ({ x: j.x, y: j.y })),
    cableLength: previous.cableLength,
    status: previous.status,
    defeatReason: previous.defeatReason,
    turnCount: previous.turnCount,
    lastEvent: 'UNDO',
    history: nextHistory,
  };
}

export function applyGameAction(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'MOVE':
      return movePlayer(state, action.direction);
    case 'PLACE_PORTAL':
      return placePortal(state, action.color, action.target);
    case 'TOGGLE_SPOOL':
      return toggleSpool(state);
    case 'UNDO':
      return undoGame(state);
    case 'RESTART':
      return createGameStateFromLevel(action.level);
  }
}

// ============================================================================
// Чистые функции конструктора уровней (EDIT mode)
// ============================================================================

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

  const playerStart =
    level.playerStart && hasTile(tiles, level.playerStart)
      ? { ...level.playerStart }
      : null;
  const exitPos =
    level.exitPos && hasTile(tiles, level.exitPos)
      ? { ...level.exitPos }
      : null;
  const portalGunPos =
    level.portalGunPos && hasTile(tiles, level.portalGunPos)
      ? { ...level.portalGunPos }
      : null;
  const boxes = level.boxes.filter((b) => hasTile(tiles, b.pos));
  const monsters = level.monsters.filter((m) => hasTile(tiles, m.pos));
  const repeaters = (level.repeaters ?? []).filter((r) => hasTile(tiles, r));

  return {
    ...level,
    width,
    height,
    tiles,
    edges,
    playerStart,
    exitPos,
    portalGunPos,
    boxes,
    monsters,
    repeaters,
  };
}

function ensureTileWithAutoEdges(level: LevelData, pos: GridPos): LevelData {
  if (!isInBounds(pos, level.width, level.height)) {
    return level;
  }
  if (hasTile(level.tiles, pos)) {
    return level;
  }

  const nextTiles = [...level.tiles, { x: pos.x, y: pos.y }];
  const edgeSet = new Set(level.edges);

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

export function removeEntitiesAt(level: LevelData, pos: GridPos): LevelData {
  return {
    ...level,
    playerStart: samePos(level.playerStart, pos) ? null : level.playerStart,
    exitPos: samePos(level.exitPos, pos) ? null : level.exitPos,
    portalGunPos: samePos(level.portalGunPos, pos)
      ? null
      : (level.portalGunPos ?? null),
    boxes: level.boxes.filter((b) => !samePos(b.pos, pos)),
    monsters: level.monsters.filter((m) => !samePos(m.pos, pos)),
    repeaters: (level.repeaters ?? []).filter((r) => !samePos(r, pos)),
  };
}

export function applyEditorTileTap(
  level: LevelData,
  tool: EditorTool,
  pos: GridPos,
): LevelData {
  if (!isInBounds(pos, level.width, level.height)) {
    return level;
  }

  if (tool === 'EDGE') {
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
      return {
        ...cleaned,
        tiles: nextTiles,
        edges: nextEdges,
      };
    }

    return ensureTileWithAutoEdges(level, pos);
  }

  // Портальная пушка ставится только на существующую свободную плитку пола
  if (tool === 'PORTAL_GUN') {
    if (samePos(level.portalGunPos, pos)) {
      return {
        ...level,
        portalGunPos: null,
      };
    }

    if (!hasTile(level.tiles, pos)) {
      return level;
    }

    const occupied =
      samePos(level.playerStart, pos) ||
      samePos(level.exitPos, pos) ||
      level.boxes.some((b) => samePos(b.pos, pos)) ||
      level.monsters.some((m) => samePos(m.pos, pos)) ||
      hasRepeaterPosAt(level.repeaters, pos);

    if (occupied) {
      return level;
    }

    return {
      ...level,
      portalGunPos: { x: pos.x, y: pos.y },
    };
  }

  const withTile = ensureTileWithAutoEdges(level, pos);

  switch (tool) {
    case 'PLAYER': {
      if (samePos(withTile.playerStart, pos)) {
        return { ...withTile, playerStart: null };
      }
      const cleared = removeEntitiesAt(withTile, pos);
      return { ...cleared, playerStart: { x: pos.x, y: pos.y } };
    }

    case 'EXIT': {
      if (samePos(withTile.exitPos, pos)) {
        return { ...withTile, exitPos: null };
      }
      const cleared = removeEntitiesAt(withTile, pos);
      return { ...cleared, exitPos: { x: pos.x, y: pos.y } };
    }

    case 'REPEATER': {
      if (hasRepeaterPosAt(withTile.repeaters, pos)) {
        return {
          ...withTile,
          repeaters: (withTile.repeaters ?? []).filter((r) => !samePos(r, pos)),
        };
      }
      const cleared = removeEntitiesAt(withTile, pos);
      return {
        ...cleared,
        repeaters: [...(cleared.repeaters ?? []), { x: pos.x, y: pos.y }],
      };
    }

    case 'GREEN_BOX':
    case 'RED_BOX': {
      const targetKind: BoxKind = tool === 'GREEN_BOX' ? 'GREEN' : 'RED';
      const existingBox = withTile.boxes.find((b) => samePos(b.pos, pos));
      if (existingBox && existingBox.kind === targetKind) {
        return {
          ...withTile,
          boxes: withTile.boxes.filter((b) => !samePos(b.pos, pos)),
        };
      }
      const cleared = removeEntitiesAt(withTile, pos);
      const newBox: BoxEntity = {
        id: `box-${pos.x}-${pos.y}-${Date.now().toString(36)}`,
        pos: { x: pos.x, y: pos.y },
        kind: targetKind,
      };
      return {
        ...cleared,
        boxes: [...cleared.boxes, newBox],
      };
    }

    case 'MONSTER': {
      const existingMonster = withTile.monsters.find((m) => samePos(m.pos, pos));
      if (existingMonster) {
        return {
          ...withTile,
          monsters: withTile.monsters.map((m) =>
            samePos(m.pos, pos)
              ? { ...m, dir: rotateDirectionClockwise(m.dir) }
              : m,
          ),
        };
      }
      const cleared = removeEntitiesAt(withTile, pos);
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
  }
}

export function applyEditorEdgeToggle(
  level: LevelData,
  a: GridPos,
  b: GridPos,
): LevelData {
  if (!areOrthogonalNeighbors(a, b)) {
    return level;
  }
  if (!hasTile(level.tiles, a) || !hasTile(level.tiles, b)) {
    return level;
  }

  const key = makeEdgeKey(a, b);
  const exists = level.edges.includes(key);
  return {
    ...level,
    edges: exists
      ? level.edges.filter((k) => k !== key)
      : [...level.edges, key],
  };
}

export function createBlankLevel(width = 6, height = 6): LevelData {
  const clampedW = Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, width));
  const clampedH = Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, height));
  return {
    width: clampedW,
    height: clampedH,
    tiles: [],
    edges: [],
    playerStart: null,
    exitPos: null,
    portalGunPos: null,
    boxes: [],
    monsters: [],
    repeaters: [],
    hardcoreMode: false,
  };
}

/**
 * Встроенный стартовый уровень Cablivery (6x6):
 * Игрок толкает зелёный ящик, подключает репитер на (1,2), подбирает портальную пушку
 * на (1,3) и перебрасывает оптоволокно под фальшпол через портал к EXIT (5,4).
 */
export function createStarterLevel(): LevelData {
  const tiles: GridPos[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 1, y: 2 },
    { x: 1, y: 3 },
    { x: 1, y: 4 },
    { x: 4, y: 1 },
    { x: 4, y: 2 },
    { x: 4, y: 3 },
    { x: 4, y: 4 },
    { x: 5, y: 3 },
    { x: 5, y: 4 },
  ];

  const pairs: [GridPos, GridPos][] = [
    [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }],
    [{ x: 0, y: 0 }, { x: 0, y: 1 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }],
    [{ x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 1 }, { x: 1, y: 2 }],
    [{ x: 1, y: 2 }, { x: 1, y: 3 }],
    [{ x: 1, y: 3 }, { x: 1, y: 4 }],
    [{ x: 4, y: 1 }, { x: 4, y: 2 }],
    [{ x: 4, y: 2 }, { x: 4, y: 3 }],
    [{ x: 4, y: 3 }, { x: 4, y: 4 }],
    [{ x: 4, y: 4 }, { x: 5, y: 4 }],
    [{ x: 5, y: 3 }, { x: 5, y: 4 }],
  ];

  const edges = pairs.map(([a, b]) => makeEdgeKey(a, b));

  return {
    width: 6,
    height: 6,
    tiles,
    edges,
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 5, y: 4 },
    portalGunPos: { x: 1, y: 3 },
    boxes: [
      { id: 'starter-red-1', pos: { x: 1, y: 0 }, kind: 'RED' },
      { id: 'starter-green-1', pos: { x: 1, y: 1 }, kind: 'GREEN' },
    ],
    monsters: [
      { id: 'starter-mon-1', pos: { x: 4, y: 1 }, dir: 'DOWN_LEFT' },
    ],
    repeaters: [{ x: 1, y: 2 }],
    maxCableLength: 8,
    hardcoreMode: false,
  };
}
