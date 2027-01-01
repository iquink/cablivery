import {
  BarrierEdge,
  CableSegment,
  CrateEntity,
  EdgeKey,
  EdgeState,
  GameState,
  GridDirection,
  GridPos,
  LevelData,
  LevelValidationResult,
  MonsterEntity,
  MonsterKind,
  PortalColor,
  PressurePlate,
  RepeaterNode,
  SignalChannel,
  TacticalThreatKind,
} from '../types/game';
import {
  ALL_DIRECTIONS,
  DIRECTION_VECTORS,
  areOrthogonalNeighbors,
  isInBounds,
  makeEdgeKey,
  oppositeDirection,
  samePos,
} from './grid';

// ============================================================================
// Базовые запросы к геометрии и объектам клетки
// ============================================================================

export function hasTile(tiles: readonly GridPos[], pos: GridPos): boolean {
  return tiles.some((t) => t.x === pos.x && t.y === pos.y);
}

export function hasEdge(edges: readonly EdgeKey[], a: GridPos, b: GridPos): boolean {
  if (!areOrthogonalNeighbors(a, b)) return false;
  return edges.includes(makeEdgeKey(a, b));
}

export function hasWallAt(walls: readonly GridPos[], pos: GridPos): boolean {
  return walls.some((w) => samePos(w, pos));
}

export function findCrateAt(
  crates: readonly CrateEntity[],
  pos: GridPos,
): CrateEntity | undefined {
  return crates.find((c) => samePos(c.pos, pos));
}

export function hasCrateAt(crates: readonly CrateEntity[], pos: GridPos): boolean {
  return crates.some((c) => samePos(c.pos, pos));
}

export function hasMonsterAt(
  monsters: readonly MonsterEntity[],
  pos: GridPos,
): boolean {
  return monsters.some((m) => samePos(m.pos, pos));
}

export function hasRepeaterNodeAt(
  repeaters: readonly RepeaterNode[],
  pos: GridPos,
): boolean {
  return repeaters.some((r) => samePos(r.pos, pos));
}

export function hasRepeaterPosAt(
  repeaters: readonly GridPos[],
  pos: GridPos,
): boolean {
  return repeaters.some((r) => samePos(r, pos));
}

export function hasSpoolStandAt(
  spoolStands: readonly GridPos[],
  pos: GridPos,
): boolean {
  return spoolStands.some((s) => samePos(s, pos));
}

export function getPressurePlateAt(
  pressurePlates: readonly PressurePlate[],
  pos: GridPos,
): PressurePlate | null {
  return pressurePlates.find((p) => samePos(p.pos, pos)) ?? null;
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

// ============================================================================
// Сигнальные каналы A / B / C, нажимные плиты и управляемые барьеры
// ============================================================================

/**
 * Нажимная плита считается нажатой, если на ней стоит игрок, деревянный ящик или монстр-баг.
 */
export function isPressurePlatePressed(
  platePos: GridPos,
  playerPos: GridPos | null,
  crates: readonly CrateEntity[],
  monsters: readonly MonsterEntity[],
): boolean {
  if (playerPos && samePos(playerPos, platePos)) {
    return true;
  }
  if (hasCrateAt(crates, platePos)) {
    return true;
  }
  if (hasMonsterAt(monsters, platePos)) {
    return true;
  }
  return false;
}

/**
 * Сигнальный канал активен по логике «ИЛИ» (OR):
 * на уровне должна быть хотя бы одна кнопка этого канала, и достаточно,
 * чтобы была нажата ХОТЯ БЫ ОДНА из привязанных к каналу кнопок.
 */
export function isChannelActive(
  channel: SignalChannel,
  pressurePlates: readonly PressurePlate[],
  playerPos: GridPos | null,
  crates: readonly CrateEntity[],
  monsters: readonly MonsterEntity[],
): boolean {
  const channelPlates = pressurePlates.filter((p) => p.channel === channel);
  if (channelPlates.length === 0) {
    return false;
  }
  return channelPlates.some((p) =>
    isPressurePlatePressed(p.pos, playerPos, crates, monsters),
  );
}

export function getActiveChannels(
  pressurePlates: readonly PressurePlate[],
  playerPos: GridPos | null,
  crates: readonly CrateEntity[],
  monsters: readonly MonsterEntity[],
): Record<SignalChannel, boolean> {
  return {
    A: isChannelActive('A', pressurePlates, playerPos, crates, monsters),
    B: isChannelActive('B', pressurePlates, playerPos, crates, monsters),
    C: isChannelActive('C', pressurePlates, playerPos, crates, monsters),
  };
}

export function isExitChannelSatisfied(
  exitChannel: SignalChannel | null,
  pressurePlates: readonly PressurePlate[],
  playerPos: GridPos | null,
  crates: readonly CrateEntity[],
  monsters: readonly MonsterEntity[],
): boolean {
  if (!exitChannel) {
    return true;
  }
  return isChannelActive(
    exitChannel,
    pressurePlates,
    playerPos,
    crates,
    monsters,
  );
}

/**
 * Проверяет, выполнены ли все условия разблокировки сервера выхода (`EXIT`):
 * все репитеры подключены и сигнальный канал выхода (если задан) активен.
 * Когда сервер разблокирован и выехал из-под пола, его клетка работает как препятствие
 * (для игрока без кабеля, ящиков и багов); пока заблокирован — клетка проходима без кабеля,
 * для ящиков и для багов, но прокладывать через неё кабель нельзя.
 */
export function isExitUnlocked(
  exitPos: GridPos | null,
  repeaters: readonly RepeaterNode[],
  exitChannel: SignalChannel | null,
  pressurePlates: readonly PressurePlate[],
  playerPos: GridPos | null,
  crates: readonly CrateEntity[],
  monsters: readonly MonsterEntity[],
): boolean {
  if (!exitPos) {
    return false;
  }
  return (
    areAllRepeatersConnected(repeaters) &&
    isExitChannelSatisfied(
      exitChannel,
      pressurePlates,
      playerPos,
      crates,
      monsters,
    )
  );
}

/**
 * Проверяет, накрыт ли люк сервера `EXIT` физическим объектом (ящиком, монстром или стоящим на нём игроком).
 * Пока клетка накрыта, сервер удерживается под полом и не может выехать сквозь объект.
 */
export function isExitCoveredByEntity(
  exitPos: GridPos | null,
  playerPos: GridPos | null,
  crates: readonly CrateEntity[],
  monsters: readonly MonsterEntity[],
): boolean {
  if (!exitPos) {
    return false;
  }
  return (
    samePos(playerPos, exitPos) ||
    hasCrateAt(crates, exitPos) ||
    hasMonsterAt(monsters, exitPos)
  );
}

/**
 * Проверяет, выехал ли сервер `EXIT` из-под пола и работает ли его клетка как препятствие:
 * выполнены условия разблокировки (`isExitUnlocked`) и сама клетка свободна от стоящих на ней сущностей.
 */
export function isExitServerEmerged(
  exitPos: GridPos | null,
  repeaters: readonly RepeaterNode[],
  exitChannel: SignalChannel | null,
  pressurePlates: readonly PressurePlate[],
  playerPos: GridPos | null,
  crates: readonly CrateEntity[],
  monsters: readonly MonsterEntity[],
): boolean {
  if (
    !isExitUnlocked(
      exitPos,
      repeaters,
      exitChannel,
      pressurePlates,
      playerPos,
      crates,
      monsters,
    )
  ) {
    return false;
  }
  return !isExitCoveredByEntity(exitPos, playerPos, crates, monsters);
}

export function getEdgeState(
  edges: readonly EdgeKey[],
  barriers: readonly BarrierEdge[],
  a: GridPos,
  b: GridPos,
): EdgeState {
  if (!areOrthogonalNeighbors(a, b)) {
    return { kind: 'NONE' };
  }
  const key = makeEdgeKey(a, b);
  const barrier = barriers.find((br) => br.key === key);
  if (barrier) {
    return { kind: 'BARRIER', channel: barrier.channel };
  }
  if (edges.includes(key)) {
    return { kind: 'BRIDGE' };
  }
  return { kind: 'NONE' };
}

/**
 * Барьер на ребре открыт в двух случаях:
 * 1) активен его сигнальный канал (`A/B/C`);
 * 2) поверх этого мостика уже проложен сегмент кабеля — проложенный кабель
 *    механически блокирует подъём заслонки и не даёт барьеру перерубить линию при отпускании кнопки.
 */
export function isBarrierOpen(
  channel: SignalChannel,
  a: GridPos,
  b: GridPos,
  pressurePlates: readonly PressurePlate[],
  playerPos: GridPos | null,
  crates: readonly CrateEntity[],
  monsters: readonly MonsterEntity[],
  cablePath: readonly CableSegment[],
): boolean {
  return (
    isChannelActive(channel, pressurePlates, playerPos, crates, monsters) ||
    hasCableAcrossEdge(cablePath, a, b)
  );
}

export function isEdgePassable(
  edges: readonly EdgeKey[],
  barriers: readonly BarrierEdge[],
  a: GridPos,
  b: GridPos,
  pressurePlates: readonly PressurePlate[],
  playerPos: GridPos | null,
  crates: readonly CrateEntity[],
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
    crates,
    monsters,
    cablePath,
  );
}

// ============================================================================
// Катушка, репитеры, лимит кабеля (Hardcore) и валидация уровня
// ============================================================================

/**
 * Сбросить катушку можно на любую свободную плитку пола под игроком без привязки к стойке,
 * кроме клетки с активным порталом, чтобы катушка не накладывалась на портальное кольцо.
 */
export function canDropSpool(state: GameState): boolean {
  return (
    state.status === 'PLAYING' &&
    state.hasSpool &&
    hasTile(state.tiles, state.playerPos) &&
    !samePos(state.playerPos, state.portals.orange) &&
    !samePos(state.playerPos, state.portals.blue)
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

/** Значения по умолчанию и границы лимита отмен ходов (`Undo`) в модели уровня. */
export const DEFAULT_MAX_UNDOS = 3;
export const MIN_MAX_UNDOS = 0;
export const MAX_MAX_UNDOS = 999;

/** Приводит произвольное значение лимита отмен к безопасному целому числу в `[0..999]`. */
export function normalizeMaxUndos(
  value: unknown,
  fallback = DEFAULT_MAX_UNDOS,
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(MIN_MAX_UNDOS, Math.min(MAX_MAX_UNDOS, Math.floor(parsed)));
}

/**
 * Возвращает оставшееся число отмен ходов в раунде (`null`, если включён безлимитный `Undo`).
 */
export function getRemainingUndos(
  state: Pick<GameState, 'unlimitedUndos' | 'maxUndos' | 'undosUsed'>,
): number | null {
  if (state.unlimitedUndos) {
    return null;
  }
  return Math.max(0, state.maxUndos - state.undosUsed);
}

/** Проверяет, исчерпан ли лимит отмен ходов в текущем раунде. */
export function isUndoLimitExhausted(
  state: Pick<GameState, 'unlimitedUndos' | 'maxUndos' | 'undosUsed'>,
): boolean {
  return !state.unlimitedUndos && state.undosUsed >= state.maxUndos;
}

/**
 * Единая проверка доступности отката хода `Undo`:
 * - требуется хотя бы одно совершённое движение (`history.length > 0`);
 * - при `unlimitedUndos === false` требуется остаток попыток `undosUsed < maxUndos`.
 *
 * До первого движения `MOVE` стек `history` пуст, поэтому кнопка `Undo` остаётся неактивной
 * и не создаёт «пустой» откат после сброса катушки.
 */
export function canUndoGame(
  state: Pick<GameState, 'history' | 'unlimitedUndos' | 'maxUndos' | 'undosUsed'>,
): boolean {
  if (state.history.length === 0) {
    return false;
  }
  if (state.unlimitedUndos) {
    return true;
  }
  return state.undosUsed < state.maxUndos;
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

export function validateLevelForPlay(level: LevelData): LevelValidationResult {
  if (level.tiles.length === 0) {
    return {
      valid: false,
      reasonCode: 'NO_TILES',
      reason: 'Добавьте хотя бы одну плитку пола',
    };
  }
  if (!level.playerStart || !hasTile(level.tiles, level.playerStart)) {
    return {
      valid: false,
      reasonCode: 'NO_PLAYER_START',
      reason: 'Установите стартовую позицию игрока',
    };
  }
  if (!level.exitPos || !hasTile(level.tiles, level.exitPos)) {
    return {
      valid: false,
      reasonCode: 'NO_EXIT',
      reason: 'Установите клетку выхода',
    };
  }
  if (
    !level.unlimitedUndos &&
    (!Number.isInteger(level.maxUndos) ||
      level.maxUndos < MIN_MAX_UNDOS ||
      level.maxUndos > MAX_MAX_UNDOS)
  ) {
    return {
      valid: false,
      reasonCode: 'INVALID_MAX_UNDOS',
      reason: 'Укажите корректный лимит отмен ходов (0..999)',
    };
  }
  return { valid: true };
}

// ============================================================================
// Трассировка лучей портальной пушки
// ============================================================================

/**
 * Проверяет, свободна ли клетка для приземления толкаемого деревянного ящика
 * (или выхода ящика из портала). Нажимная кнопка (`PressurePlate`), розетка-репитер
 * (`RepeaterNode`) и заблокированный (скрытый под полом) сервер `EXIT` ящику НЕ мешают;
 * проложенный кабель, сброшенная катушка, неподобранная `Tunnel Gun` (`portalGunPos !== null`)
 * и разблокированный выехавший сервер (`blockedExitPos !== null`) — блокируют ящик.
 */
export function isCellBlockedForCrate(
  pos: GridPos,
  walls: readonly GridPos[],
  crates: readonly CrateEntity[],
  monsters: readonly MonsterEntity[],
  _repeaters: readonly RepeaterNode[],
  _spoolStands: readonly GridPos[],
  cablePath: readonly CableSegment[],
  spoolPos: GridPos | null,
  portalGunPos: GridPos | null,
  ignoreCrateId?: string,
  blockedExitPos: GridPos | null = null,
  hackRemotePos: GridPos | null = null,
  invisibilityPos: GridPos | null = null,
): boolean {
  return (
    hasWallAt(walls, pos) ||
    crates.some((c) => c.id !== ignoreCrateId && samePos(c.pos, pos)) ||
    hasMonsterAt(monsters, pos) ||
    hasSurfaceCableAt(cablePath, pos) ||
    samePos(spoolPos, pos) ||
    samePos(portalGunPos, pos) ||
    samePos(hackRemotePos, pos) ||
    samePos(invisibilityPos, pos) ||
    samePos(blockedExitPos, pos)
  );
}

/**
 * Вычисляет все доступные для выстрела порталом плитки по 4 ортогональным лучам
 * от текущей позиции игрока.
 *
 * Правила баллистики луча:
 * - Луч летит над пропастями (отсутствующими плитками), мостиками, низкими шлагбаумами (`BARRIER`)
 *   и нажимными кнопками, но останавливается о границы карты, высокие стены (`walls`),
 *   деревянные ящики (`crates`) и монстров-багов (`monsters`).
 * - Поставить сам портал можно только на «чистую» существующую плитку пола без стартового щитка,
 *   терминала `EXIT`, репитера, лежащей пушки, сброшенной катушки, кабеля, муфты или другого портала.
 *   Установка портала поверх нажимной кнопки разрешена (позволяет телепортировать ящик прямо на кнопку).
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

      if (
        hasWallAt(state.walls, candidate) ||
        hasCrateAt(state.crates, candidate) ||
        hasMonsterAt(state.monsters, candidate)
      ) {
        break;
      }

      if (hasTile(state.tiles, candidate)) {
        const occupiedOnSurface =
          samePos(candidate, state.playerStart) ||
          samePos(candidate, state.exitPos) ||
          hasRepeaterNodeAt(state.repeaters, candidate) ||
          samePos(candidate, state.portalGunPos) ||
          samePos(candidate, state.hackRemotePos) ||
          samePos(candidate, state.invisibilityPos) ||
          samePos(candidate, otherColorPortal) ||
          samePos(candidate, sameColorPortal) ||
          samePos(candidate, state.spoolPos) ||
          hasSurfaceCableAt(state.cablePath, candidate) ||
          hasCableJackAt(state.cableJacks, candidate);

        if (!occupiedOnSurface) {
          targets.push(candidate);
        }
      }

      step += 1;
    }
  }

  return targets;
}

/**
 * Возвращает список всех доступных целей одноразового радиопульта взлома:
 * радиоканал работает без привязки к оптике/линии видимости — доступны все живые монстры на карте,
 * но использовать пульт можно только после подбора (`hasHackRemote === true`) и строго на одного монстра.
 */
export function getValidHackTargets(state: GameState): MonsterEntity[] {
  if (state.status !== 'PLAYING' || !state.hasHackRemote) {
    return [];
  }
  return state.monsters;
}

// ============================================================================
// Правила перемещения монстров-багов и поиск маршрута бага-охотника (GO-серия)
// ============================================================================

/** Радиус активации бага-охотника (в проходимых шагах по графу плиток и мостиков). */
export const HUNTER_DETECTION_RANGE = 2;

/** Радиус контроля соседней фронтальной клетки для единой атаки `ALERT → ATTACK` (`SENTRY` и `HUNTER`). */
export const CONTROLLED_ADJACENT_RANGE = 1;

/** Нормализует тип монстра (старые записи без поля `kind` считаются патрульными `PATROL`). */
export function getMonsterKind(monster: MonsterEntity): MonsterKind {
  if (monster.kind === 'HUNTER') return 'HUNTER';
  if (monster.kind === 'SENTRY') return 'SENTRY';
  return 'PATROL';
}

/** Тайпгард для врагов с единой фронтальной атакой и устранением сбоку/сзади (`HUNTER` / `SENTRY`). */
export function isTacticalThreatKind(
  kind: MonsterKind,
): kind is TacticalThreatKind {
  return kind === 'HUNTER' || kind === 'SENTRY';
}

/**
 * Проверяет, может ли игрок уничтожить монстра, зайдя на его клетку движением `moveDir`:
 * работает для часового (`SENTRY`) и охотника (`HUNTER`) при подходе сбоку или сзади
 * (т.е. НЕ со стороны контролируемого фронта `monster.dir`).
 */
export function canEliminateMonsterFromDirection(
  monster: MonsterEntity,
  moveDir: GridDirection,
): boolean {
  const kind = getMonsterKind(monster);
  if (!isTacticalThreatKind(kind)) {
    return false;
  }
  return oppositeDirection(moveDir) !== monster.dir;
}

/**
 * Единая проверка контролируемой соседней фронтальной клетки (`dist === 1`) для `SENTRY` и `HUNTER`:
 * возвращает `[monster.pos, targetPos]`, если `targetPos` находится строго перед фронтом `monster.dir`
 * и переход на неё не перекрыт стеной, ящиком, закрытым барьером, пушкой или выехавшим сервером.
 */
export function findControlledAdjacentThreat(
  monster: MonsterEntity,
  targetPos: GridPos,
  selfMonsterIndex: number,
  ctx: MonsterNavContext,
): GridPos[] | null {
  const kind = getMonsterKind(monster);
  if (kind !== 'SENTRY' && kind !== 'HUNTER') {
    return null;
  }
  return findHunterDetectionPath(
    monster.pos,
    monster.dir,
    targetPos,
    selfMonsterIndex,
    ctx,
    CONTROLLED_ADJACENT_RANGE,
  );
}

/** Определяет ортогональное направление шага от клетки `from` к соседней клетке `to`. */
export function directionBetweenNeighbors(
  from: GridPos,
  to: GridPos,
  fallback: GridDirection = 'UP_LEFT',
): GridDirection {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx < 0 && dy === 0) return 'UP_LEFT';
  if (dx === 0 && dy < 0) return 'UP_RIGHT';
  if (dx > 0 && dy === 0) return 'DOWN_RIGHT';
  if (dx === 0 && dy > 0) return 'DOWN_LEFT';
  return fallback;
}

/** Срез состояния поля, необходимый для проверки шага и зоны слежки монстров-багов. */
export interface MonsterNavContext {
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly GridPos[];
  readonly edges: readonly EdgeKey[];
  readonly barriers: readonly BarrierEdge[];
  readonly walls: readonly GridPos[];
  readonly pressurePlates: readonly PressurePlate[];
  readonly playerPos: GridPos | null;
  readonly crates: readonly CrateEntity[];
  readonly monsters: readonly MonsterEntity[];
  readonly cablePath: readonly CableSegment[];
  /** Координата сброшенной катушки (для совместимости контекста; катушка не блокирует шаг/обзор багов, наезд даёт `CABLE_CUT`). */
  readonly spoolPos?: GridPos | null;
  /** Клетка с неподобранной `Tunnel Gun` (пока не подобрана — непроходимое препятствие для багов). */
  readonly portalGunPos?: GridPos | null;
  /** Клетка с неподобранным радиопультом взлома (непроходимое препятствие для багов до подбора). */
  readonly hackRemotePos?: GridPos | null;
  /** Клетка с неподобранным бонусом невидимости «ниндзя» (непроходимое препятствие для багов до подбора). */
  readonly invisibilityPos?: GridPos | null;
  /** Клетка разблокированного (выехавшего) сервера `EXIT` (`null`, пока сервер скрыт под полом). */
  readonly blockedExitPos?: GridPos | null;
}

/**
 * Единая проверка проходимости одного шага монстра-бага `from -> to`:
 * учитывает границы поля, наличие плитки, проходимость мостика/барьера, стены,
 * ящики, неподобранную `Tunnel Gun`, выехавший сервер `EXIT`
 * и других монстров (исключая самого монстра `selfMonsterIndex`).
 * Наземный кабель и сброшенная катушка НЕ блокируют шаг и линию слежки —
 * наезд на кабель, муфту или катушку обрабатывается в Фазе 3 как `CABLE_CUT`.
 */
export function canMonsterStepTo(
  from: GridPos,
  to: GridPos,
  selfMonsterIndex: number,
  ctx: MonsterNavContext,
): boolean {
  if (!isInBounds(to, ctx.width, ctx.height) || !hasTile(ctx.tiles, to)) {
    return false;
  }
  if (
    !isEdgePassable(
      ctx.edges,
      ctx.barriers,
      from,
      to,
      ctx.pressurePlates,
      ctx.playerPos,
      ctx.crates,
      ctx.monsters,
      ctx.cablePath,
    )
  ) {
    return false;
  }
  if (
    samePos(ctx.portalGunPos, to) ||
    samePos(ctx.hackRemotePos, to) ||
    samePos(ctx.invisibilityPos, to) ||
    samePos(ctx.blockedExitPos, to) ||
    hasWallAt(ctx.walls, to) ||
    hasCrateAt(ctx.crates, to)
  ) {
    return false;
  }
  if (
    ctx.monsters.some(
      (other, idx) => idx !== selfMonsterIndex && samePos(other.pos, to),
    )
  ) {
    return false;
  }
  return true;
}

/**
 * Проверяет прямую линию слежки бага-охотника строго в одном заданном направлении `watchDir`
 * на глубину до `range` (по умолчанию `HUNTER_DETECTION_RANGE = 2`) проходимых клеток.
 *
 * Возвращает `[startPos, step1, ..., targetPos]`, если игрок находится строго на этом луче
 * и ни один шаг до него не перекрыт стеной, ящиком, пушкой, выехавшим сервером, закрытым
 * барьером, пропастью или другим монстром; иначе `null`.
 */
export function findHunterDetectionPath(
  startPos: GridPos,
  watchDir: GridDirection,
  targetPos: GridPos,
  selfMonsterIndex: number,
  ctx: MonsterNavContext,
  range = HUNTER_DETECTION_RANGE,
): GridPos[] | null {
  if (samePos(startPos, targetPos)) {
    return null;
  }

  const vec = DIRECTION_VECTORS[watchDir];
  const path: GridPos[] = [{ x: startPos.x, y: startPos.y }];
  let cursor = startPos;

  for (let step = 1; step <= range; step += 1) {
    const next: GridPos = { x: cursor.x + vec.x, y: cursor.y + vec.y };
    if (!canMonsterStepTo(cursor, next, selfMonsterIndex, ctx)) {
      return null;
    }
    path.push(next);
    if (samePos(next, targetPos)) {
      return path;
    }
    cursor = next;
  }

  return null;
}

/**
 * Возвращает проходимый префикс следа преследования охотника `[startPos, ...passableSteps]`
 * с учётом текущих препятствий, мостиков и барьеров на поле.
 * Используется для детерминированной подсветки красной трассы преследования в `IsoBoard`.
 */
export function getVisibleHunterTrail(
  startPos: GridPos,
  chaseTrail: readonly GridPos[] | undefined,
  selfMonsterIndex: number,
  ctx: MonsterNavContext,
): GridPos[] {
  if (!chaseTrail || chaseTrail.length === 0) {
    return [];
  }

  const route: GridPos[] = [{ x: startPos.x, y: startPos.y }];
  let cursor = startPos;

  for (const next of chaseTrail) {
    if (
      !areOrthogonalNeighbors(cursor, next) ||
      !canMonsterStepTo(cursor, next, selfMonsterIndex, ctx)
    ) {
      break;
    }
    route.push({ x: next.x, y: next.y });
    cursor = next;
  }

  return route.length >= 2 ? route : [];
}

