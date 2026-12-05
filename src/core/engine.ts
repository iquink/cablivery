import {
  BarrierEdge,
  BoxEntity,
  BoxKind,
  CableSegment,
  DefeatReason,
  EdgeKey,
  EdgeState,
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
  PressurePlate,
  RepeaterNode,
  SignalChannel,
} from '../types/game';

export const MIN_GRID_SIZE = 4;
export const MAX_GRID_SIZE = 10;

export const ALL_SIGNAL_CHANNELS: readonly SignalChannel[] = ['A', 'B', 'C'];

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

export function hasSpoolStandAt(
  spoolStands: readonly GridPos[] | undefined,
  pos: GridPos,
): boolean {
  return (spoolStands ?? []).some((s) => samePos(s, pos));
}

export function getPressurePlateAt(
  pressurePlates: readonly PressurePlate[] | undefined,
  pos: GridPos,
): PressurePlate | null {
  return (pressurePlates ?? []).find((p) => samePos(p.pos, pos)) ?? null;
}

export function isPressurePlatePressed(
  platePos: GridPos,
  playerPos: GridPos | null,
  boxes: readonly BoxEntity[],
  monsters: readonly MonsterEntity[],
): boolean {
  if (playerPos && samePos(playerPos, platePos)) {
    return true;
  }
  if (boxes.some((b) => b.kind === 'GREEN' && samePos(b.pos, platePos))) {
    return true;
  }
  if (monsters.some((m) => samePos(m.pos, platePos))) {
    return true;
  }
  return false;
}

export function isChannelActive(
  channel: SignalChannel,
  pressurePlates: readonly PressurePlate[] | undefined,
  playerPos: GridPos | null,
  boxes: readonly BoxEntity[],
  monsters: readonly MonsterEntity[],
): boolean {
  const plates = (pressurePlates ?? []).filter((p) => p.channel === channel);
  if (plates.length === 0) {
    return false;
  }
  return plates.every((p) =>
    isPressurePlatePressed(p.pos, playerPos, boxes, monsters),
  );
}

export function getActiveChannels(
  pressurePlates: readonly PressurePlate[] | undefined,
  playerPos: GridPos | null,
  boxes: readonly BoxEntity[],
  monsters: readonly MonsterEntity[],
): Record<SignalChannel, boolean> {
  return {
    A: isChannelActive('A', pressurePlates, playerPos, boxes, monsters),
    B: isChannelActive('B', pressurePlates, playerPos, boxes, monsters),
    C: isChannelActive('C', pressurePlates, playerPos, boxes, monsters),
  };
}

export function isExitChannelSatisfied(
  exitChannel: SignalChannel | null | undefined,
  pressurePlates: readonly PressurePlate[] | undefined,
  playerPos: GridPos | null,
  boxes: readonly BoxEntity[],
  monsters: readonly MonsterEntity[],
): boolean {
  if (!exitChannel) {
    return true;
  }
  return isChannelActive(
    exitChannel,
    pressurePlates,
    playerPos,
    boxes,
    monsters,
  );
}

export function hasCableAcrossEdge(
  cablePath: readonly CableSegment[],
  a: GridPos,
  b: GridPos,
): boolean {
  return cablePath.some(
    (seg) =>
      (samePos(seg.from, a) && samePos(seg.to, b)) ||
      (samePos(seg.from, b) && samePos(seg.to, a)),
  );
}

export function getEdgeState(
  edges: readonly EdgeKey[],
  barriers: readonly BarrierEdge[] | undefined,
  a: GridPos,
  b: GridPos,
): EdgeState {
  if (!areOrthogonalNeighbors(a, b)) {
    return { kind: 'NONE' };
  }
  const key = makeEdgeKey(a, b);
  const barrier = (barriers ?? []).find((br) => br.key === key);
  if (barrier) {
    return { kind: 'BARRIER', channel: barrier.channel };
  }
  if (edges.includes(key)) {
    return { kind: 'BRIDGE' };
  }
  return { kind: 'NONE' };
}

export function isBarrierOpen(
  channel: SignalChannel,
  a: GridPos,
  b: GridPos,
  pressurePlates: readonly PressurePlate[] | undefined,
  playerPos: GridPos | null,
  boxes: readonly BoxEntity[],
  monsters: readonly MonsterEntity[],
  cablePath: readonly CableSegment[],
): boolean {
  return (
    isChannelActive(channel, pressurePlates, playerPos, boxes, monsters) ||
    hasCableAcrossEdge(cablePath, a, b)
  );
}

export function isEdgePassable(
  edges: readonly EdgeKey[],
  barriers: readonly BarrierEdge[] | undefined,
  a: GridPos,
  b: GridPos,
  pressurePlates: readonly PressurePlate[] | undefined,
  playerPos: GridPos | null,
  boxes: readonly BoxEntity[],
  monsters: readonly MonsterEntity[],
  cablePath: readonly CableSegment[],
): boolean {
  const edgeState = getEdgeState(edges, barriers, a, b);
  if (edgeState.kind === 'NONE') {
    return false;
  }
  if (edgeState.kind === 'BRIDGE') {
    return true;
  }
  return isBarrierOpen(
    edgeState.channel,
    a,
    b,
    pressurePlates,
    playerPos,
    boxes,
    monsters,
    cablePath,
  );
}

export function canDropSpool(state: GameState): boolean {
  return (
    state.status === 'PLAYING' &&
    state.hasSpool &&
    hasSpoolStandAt(state.spoolStands, state.playerPos)
  );
}

export function canPickUpSpool(state: GameState): boolean {
  return (
    state.status === 'PLAYING' &&
    !state.hasSpool &&
    state.spoolPos !== null &&
    samePos(state.playerPos, state.spoolPos)
  );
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
  const edgeSet = new Set<EdgeKey>(level.edges);
  const barriers: BarrierEdge[] = (level.barriers ?? []).map((br) => {
    edgeSet.add(br.key);
    return { key: br.key, channel: br.channel };
  });

  return {
    width: level.width,
    height: level.height,
    tiles: level.tiles.map((t) => ({ x: t.x, y: t.y })),
    edges: Array.from(edgeSet),
    barriers,
    playerStart: level.playerStart
      ? { x: level.playerStart.x, y: level.playerStart.y }
      : null,
    exitPos: level.exitPos ? { x: level.exitPos.x, y: level.exitPos.y } : null,
    exitChannel: level.exitChannel ?? null,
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
    spoolStands: (level.spoolStands ?? []).map((s) => ({ x: s.x, y: s.y })),
    pressurePlates: (level.pressurePlates ?? []).map((p) => ({
      pos: { x: p.pos.x, y: p.pos.y },
      channel: p.channel,
    })),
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
  const initialPlates = cloned.pressurePlates ?? [];
  const initialExitChannel = cloned.exitChannel ?? null;
  const caughtAtStart = initialMonsters.some((m) => samePos(m.pos, initialPlayer));
  const wonAtStart =
    !caughtAtStart &&
    cloned.exitPos !== null &&
    samePos(initialPlayer, cloned.exitPos) &&
    areAllRepeatersConnected(initialRepeaters) &&
    isExitChannelSatisfied(
      initialExitChannel,
      initialPlates,
      initialPlayer,
      cloned.boxes,
      initialMonsters,
    );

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
    barriers: cloned.barriers ?? [],
    spoolStands: cloned.spoolStands ?? [],
    pressurePlates: initialPlates,
    playerStart: cloned.playerStart,
    exitPos: cloned.exitPos,
    exitChannel: initialExitChannel,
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
    // Оставить катушку можно только на плитке с монтажной стойкой (SPOOL_STAND)
    if (!hasSpoolStandAt(state.spoolStands, state.playerPos)) {
      return state;
    }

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
    areAllRepeatersConnected(nextRepeaters) &&
    isExitChannelSatisfied(
      state.exitChannel,
      state.pressurePlates,
      state.playerPos,
      state.boxes,
      state.monsters,
    );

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

      // Низкие заграждения (BARRIER) и нажимные плиты (PRESSURE_PLATE) НЕ блокируют луч
      // портальной пушки; устанавливать портал прямо на нажимную кнопку разрешено.
      if (hasTile(state.tiles, candidate)) {
        const isPlayerStart =
          state.playerStart !== null && samePos(candidate, state.playerStart);
        const isExit = samePos(candidate, state.exitPos);
        const isRepeater = hasRepeaterNodeAt(state.repeaters, candidate);
        const isSpoolStand = hasSpoolStandAt(state.spoolStands, candidate);
        const isPortalGunItem =
          state.portalGunPos !== null && samePos(candidate, state.portalGunPos);
        const isOtherPortal = samePos(candidate, otherColorPortal);
        const isSamePortal = samePos(candidate, sameColorPortal);
        const hasSpoolOnFloor =
          state.spoolPos !== null && samePos(candidate, state.spoolPos);
        const hasCable = hasSurfaceCableAt(state.cablePath, candidate);
        const hasJack = hasCableJackAt(state.cableJacks, candidate);

        if (
          !isPlayerStart &&
          !isExit &&
          !isRepeater &&
          !isSpoolStand &&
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
    !isEdgePassable(
      state.edges,
      state.barriers,
      state.playerPos,
      nextPos,
      state.pressurePlates,
      state.playerPos,
      state.boxes,
      state.monsters,
      state.cablePath,
    )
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
      isEdgePassable(
        state.edges,
        state.barriers,
        nextPos,
        beyondPos,
        state.pressurePlates,
        state.playerPos,
        nextBoxes,
        nextMonsters,
        nextCablePath,
      ) &&
      !nextBoxes.some((b) => samePos(b.pos, beyondPos)) &&
      !nextMonsters.some((m) => samePos(m.pos, beyondPos)) &&
      !hasRepeaterNodeAt(nextRepeaters, beyondPos) &&
      !hasSpoolStandAt(state.spoolStands, beyondPos) &&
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
          hasSpoolStandAt(state.spoolStands, boxExitPortal) ||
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
        !isEdgePassable(
          state.edges,
          state.barriers,
          monster.pos,
          mTarget,
          state.pressurePlates,
          nextPlayerPos,
          nextBoxes,
          nextMonsters,
          nextCablePath,
        ) ||
        Boolean(state.spoolPos && samePos(state.spoolPos, mTarget)) ||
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
    } else if (
      !isExitChannelSatisfied(
        state.exitChannel,
        state.pressurePlates,
        nextPlayerPos,
        nextBoxes,
        nextMonsters,
      )
    ) {
      stepEvent = 'EXIT_LOCKED_CHANNEL';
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
  const validEdgeSet = new Set<EdgeKey>(edges);
  const barriers = (level.barriers ?? []).filter((br) =>
    validEdgeSet.has(br.key),
  );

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
  const spoolStands = (level.spoolStands ?? []).filter((s) =>
    hasTile(tiles, s),
  );
  const pressurePlates = (level.pressurePlates ?? []).filter((p) =>
    hasTile(tiles, p.pos),
  );

  return {
    ...level,
    width,
    height,
    tiles,
    edges,
    barriers,
    playerStart,
    exitPos,
    portalGunPos,
    boxes,
    monsters,
    repeaters,
    spoolStands,
    pressurePlates,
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
    spoolStands: (level.spoolStands ?? []).filter((s) => !samePos(s, pos)),
    pressurePlates: (level.pressurePlates ?? []).filter(
      (p) => !samePos(p.pos, pos),
    ),
  };
}

function removeEntitiesKeepPlate(level: LevelData, pos: GridPos): LevelData {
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
    spoolStands: (level.spoolStands ?? []).filter((s) => !samePos(s, pos)),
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
    barriers: (level.barriers ?? []).map((br) => ({
      key: shiftEdgeKey(br.key, dx, dy),
      channel: br.channel,
    })),
    playerStart: level.playerStart
      ? shiftPos(level.playerStart, dx, dy)
      : null,
    exitPos: level.exitPos ? shiftPos(level.exitPos, dx, dy) : null,
    portalGunPos: level.portalGunPos
      ? shiftPos(level.portalGunPos, dx, dy)
      : null,
    boxes: level.boxes.map((b) => ({
      ...b,
      pos: shiftPos(b.pos, dx, dy),
    })),
    monsters: level.monsters.map((m) => ({
      ...m,
      pos: shiftPos(m.pos, dx, dy),
    })),
    repeaters: (level.repeaters ?? []).map((r) => shiftPos(r, dx, dy)),
    spoolStands: (level.spoolStands ?? []).map((s) => shiftPos(s, dx, dy)),
    pressurePlates: (level.pressurePlates ?? []).map((p) => ({
      ...p,
      pos: shiftPos(p.pos, dx, dy),
    })),
  };
}

export interface EditorTileTapResult {
  readonly level: LevelData;
  readonly shiftX: number;
  readonly shiftY: number;
}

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

  // Независимые проверки по оси X (правый и левый край)
  if (placedPos.x === origCols - 1 && nextCols < MAX_GRID_SIZE) {
    nextCols += 1;
  }
  if (placedPos.x === 0 && nextCols < MAX_GRID_SIZE) {
    nextCols += 1;
    shiftX += 1;
  }

  // Независимые проверки по оси Y (нижний и верхний край)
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
      const validEdgeSet = new Set<EdgeKey>(nextEdges);
      const nextBarriers = (cleaned.barriers ?? []).filter((br) =>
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
      hasRepeaterPosAt(level.repeaters, pos) ||
      hasSpoolStandAt(level.spoolStands, pos) ||
      getPressurePlateAt(level.pressurePlates, pos) !== null;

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
      const cleared = removeEntitiesKeepPlate(withTile, pos);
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

    case 'SPOOL_STAND': {
      if (hasSpoolStandAt(withTile.spoolStands, pos)) {
        return {
          ...withTile,
          spoolStands: (withTile.spoolStands ?? []).filter(
            (s) => !samePos(s, pos),
          ),
        };
      }
      const cleared = removeEntitiesAt(withTile, pos);
      return {
        ...cleared,
        spoolStands: [...(cleared.spoolStands ?? []), { x: pos.x, y: pos.y }],
      };
    }

    case 'BUTTON': {
      const existingPlate = getPressurePlateAt(withTile.pressurePlates, pos);
      if (existingPlate) {
        if (existingPlate.channel === 'A') {
          return {
            ...withTile,
            pressurePlates: (withTile.pressurePlates ?? []).map((p) =>
              samePos(p.pos, pos) ? { ...p, channel: 'B' } : p,
            ),
          };
        }
        if (existingPlate.channel === 'B') {
          return {
            ...withTile,
            pressurePlates: (withTile.pressurePlates ?? []).map((p) =>
              samePos(p.pos, pos) ? { ...p, channel: 'C' } : p,
            ),
          };
        }
        return {
          ...withTile,
          pressurePlates: (withTile.pressurePlates ?? []).filter(
            (p) => !samePos(p.pos, pos),
          ),
        };
      }

      const clearedForPlate: LevelData = {
        ...withTile,
        exitPos: samePos(withTile.exitPos, pos) ? null : withTile.exitPos,
        portalGunPos: samePos(withTile.portalGunPos, pos)
          ? null
          : (withTile.portalGunPos ?? null),
        boxes: withTile.boxes.filter(
          (b) => !(b.kind === 'RED' && samePos(b.pos, pos)),
        ),
        repeaters: (withTile.repeaters ?? []).filter((r) => !samePos(r, pos)),
        spoolStands: (withTile.spoolStands ?? []).filter(
          (s) => !samePos(s, pos),
        ),
      };

      return {
        ...clearedForPlate,
        pressurePlates: [
          ...(clearedForPlate.pressurePlates ?? []),
          { pos: { x: pos.x, y: pos.y }, channel: 'A' },
        ],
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
      const cleared =
        targetKind === 'GREEN'
          ? removeEntitiesKeepPlate(withTile, pos)
          : removeEntitiesAt(withTile, pos);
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
  }
}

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

export function applyEditorTileTap(
  level: LevelData,
  tool: EditorTool,
  pos: GridPos,
): LevelData {
  return applyEditorTileTapWithShift(level, tool, pos).level;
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
  const currentState = getEdgeState(level.edges, level.barriers, a, b);
  const curBarriers = level.barriers ?? [];

  if (currentState.kind === 'NONE') {
    return {
      ...level,
      edges: level.edges.includes(key) ? level.edges : [...level.edges, key],
      barriers: curBarriers.filter((br) => br.key !== key),
    };
  }

  if (currentState.kind === 'BRIDGE') {
    return {
      ...level,
      edges: level.edges.includes(key) ? level.edges : [...level.edges, key],
      barriers: [
        ...curBarriers.filter((br) => br.key !== key),
        { key, channel: 'A' },
      ],
    };
  }

  if (currentState.channel === 'A') {
    return {
      ...level,
      edges: level.edges.includes(key) ? level.edges : [...level.edges, key],
      barriers: curBarriers.map((br) =>
        br.key === key ? { key, channel: 'B' } : br,
      ),
    };
  }

  if (currentState.channel === 'B') {
    return {
      ...level,
      edges: level.edges.includes(key) ? level.edges : [...level.edges, key],
      barriers: curBarriers.map((br) =>
        br.key === key ? { key, channel: 'C' } : br,
      ),
    };
  }

  // BARRIER C -> NONE (Пусто)
  return {
    ...level,
    edges: level.edges.filter((k) => k !== key),
    barriers: curBarriers.filter((br) => br.key !== key),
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
    barriers: [],
    playerStart: null,
    exitPos: null,
    exitChannel: null,
    portalGunPos: null,
    boxes: [],
    monsters: [],
    repeaters: [],
    spoolStands: [],
    pressurePlates: [],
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
