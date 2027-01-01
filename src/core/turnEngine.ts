import {
  BarrierEdge,
  CableSegment,
  CrateEntity,
  CrateMoveOption,
  DefeatReason,
  EdgeKey,
  EliminatedMonsterInfo,
  GameAction,
  GameSnapshot,
  GameState,
  GameStatus,
  GameStepEvent,
  GridDirection,
  GridPos,
  InvisibilityState,
  LevelData,
  MonsterEntity,
  PortalColor,
  PortalPair,
  RepeaterNode,
  ThreatAttackSource,
} from '../types/game';
import {
  ALL_DIRECTIONS,
  DIRECTION_VECTORS,
  addUniquePos,
  isInBounds,
  oppositeDirection,
  samePos,
} from './grid';
import { cropLevelToUsedBounds } from './gridBounds';
import {
  buildAdjacentThreatAlert,
  cloneMonster,
  initializeMonstersForPlay,
  stepMonstersPhase,
} from './monsterEngine';
import {
  MonsterNavContext,
  areAllRepeatersConnected,
  canDropSpool,
  canEliminateMonsterFromDirection,
  canUndoGame,
  findControlledAdjacentThreat,
  findCrateAt,
  getMonsterKind,
  getValidPortalTargets,
  hasCrateAt,
  hasMonsterAt,
  hasSurfaceCableAt,
  hasTile,
  hasWallAt,
  isCellBlockedForCrate,
  isEdgePassable,
  isExitChannelSatisfied,
  isExitServerEmerged,
  isExitUnlocked,
  isHardcoreBudgetActive,
  isTacticalThreatKind,
  normalizeMaxUndos,
} from './rules';

/**
 * Глубокое клонирование описания уровня с поддержанием инварианта `barriers ⊆ edges`:
 * любой управляемый барьер обязан опираться на мостик между соседними плитками.
 */
export function cloneLevelData(level: LevelData): LevelData {
  const edgeSet = new Set<EdgeKey>(level.edges);
  const barriers: BarrierEdge[] = level.barriers.map((br) => {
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
    exitChannel: level.exitChannel,
    portalGunPos: level.portalGunPos
      ? { x: level.portalGunPos.x, y: level.portalGunPos.y }
      : null,
    hackRemotePos: level.hackRemotePos
      ? { x: level.hackRemotePos.x, y: level.hackRemotePos.y }
      : null,
    invisibilityPos: level.invisibilityPos
      ? { x: level.invisibilityPos.x, y: level.invisibilityPos.y }
      : null,
    crates: level.crates.map((c) => ({
      id: c.id,
      pos: { x: c.pos.x, y: c.pos.y },
    })),
    walls: level.walls.map((w) => ({ x: w.x, y: w.y })),
    monsters: level.monsters.map((m) => {
      const kind = getMonsterKind(m);
      return {
        id: m.id,
        dir: m.dir,
        pos: { x: m.pos.x, y: m.pos.y },
        ...(kind === 'HUNTER' || kind === 'SENTRY' ? { kind } : {}),
      };
    }),
    repeaters: level.repeaters.map((r) => ({ x: r.x, y: r.y })),
    spoolStands: level.spoolStands.map((s) => ({ x: s.x, y: s.y })),
    pressurePlates: level.pressurePlates.map((p) => ({
      pos: { x: p.pos.x, y: p.pos.y },
      channel: p.channel,
    })),
    maxCableLength:
      typeof level.maxCableLength === 'number' && level.maxCableLength > 0
        ? Math.floor(level.maxCableLength)
        : null,
    hardcoreMode: level.hardcoreMode,
    unlimitedUndos: Boolean(level.unlimitedUndos),
    maxUndos: normalizeMaxUndos(level.maxUndos),
  };
}

/**
 * Снимает глубокую копию изменяемой части игрового состояния для записи в стек `history`.
 * Благодаря полной изоляции ссылок последующие мутации локальных копий в `movePlayer`
 * никогда не портят прошлые снимки `Undo`.
 */
function extractSnapshot(state: GameState): GameSnapshot {
  return {
    playerPos: { x: state.playerPos.x, y: state.playerPos.y },
    crates: state.crates.map((c) => ({
      id: c.id,
      pos: { x: c.pos.x, y: c.pos.y },
    })),
    monsters: state.monsters.map(cloneMonster),
    repeaters: state.repeaters.map((r) => ({
      id: r.id,
      pos: { x: r.pos.x, y: r.pos.y },
      isConnected: r.isConnected,
    })),
    portals: {
      orange: state.portals.orange ? { ...state.portals.orange } : null,
      blue: state.portals.blue ? { ...state.portals.blue } : null,
    },
    hasPortalGun: state.hasPortalGun,
    portalGunPos: state.portalGunPos ? { ...state.portalGunPos } : null,
    hasHackRemote: state.hasHackRemote,
    hackRemotePos: state.hackRemotePos ? { ...state.hackRemotePos } : null,
    hasInvisibility: state.hasInvisibility,
    invisibilityPos: state.invisibilityPos
      ? { ...state.invisibilityPos }
      : null,
    invisibilityState: state.invisibilityState,
    invisibilityTurnsLeft: state.invisibilityTurnsLeft,
    hasSpool: state.hasSpool,
    spoolPos: state.spoolPos ? { ...state.spoolPos } : null,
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

/** Подключает репитер на клетке `pos`, если игрок пришёл на неё с катушкой в руках. */
function connectRepeaterAt(
  repeaters: RepeaterNode[],
  pos: GridPos,
): void {
  for (let i = 0; i < repeaters.length; i += 1) {
    if (samePos(repeaters[i].pos, pos) && !repeaters[i].isConnected) {
      repeaters[i] = { ...repeaters[i], isConnected: true };
    }
  }
}

/**
 * Создаёт начальное состояние раунда `PLAY` из описания уровня `LevelData`.
 * Игровая копия автоматически обрезается до реального используемого прямоугольника (`cropLevelToUsedBounds`)
 * со сдвигом координат к `(0, 0)`, чтобы пустые внешние поля сетки редактора не влияли на обзор и метрику размера.
 */
export function createGameStateFromLevel(level: LevelData): GameState {
  const cloned = cloneLevelData(cropLevelToUsedBounds(level));
  const fallbackPos: GridPos = cloned.tiles[0] ?? { x: 0, y: 0 };
  const initialPlayer: GridPos = cloned.playerStart ?? fallbackPos;

  const initialRepeaters: RepeaterNode[] = cloned.repeaters.map((pos, idx) => ({
    id: `rep-${idx}-${pos.x}-${pos.y}`,
    pos: { x: pos.x, y: pos.y },
    isConnected: samePos(pos, initialPlayer),
  }));

  const playerStartsOnGun =
    cloned.portalGunPos !== null &&
    hasTile(cloned.tiles, cloned.portalGunPos) &&
    samePos(cloned.portalGunPos, initialPlayer);

  const initialPortalGunPos: GridPos | null =
    cloned.portalGunPos &&
    hasTile(cloned.tiles, cloned.portalGunPos) &&
    !playerStartsOnGun
      ? { x: cloned.portalGunPos.x, y: cloned.portalGunPos.y }
      : null;

  const playerStartsOnHackRemote =
    cloned.hackRemotePos !== null &&
    cloned.hackRemotePos !== undefined &&
    hasTile(cloned.tiles, cloned.hackRemotePos) &&
    samePos(cloned.hackRemotePos, initialPlayer);

  const initialHackRemotePos: GridPos | null =
    cloned.hackRemotePos &&
    hasTile(cloned.tiles, cloned.hackRemotePos) &&
    !playerStartsOnHackRemote
      ? { x: cloned.hackRemotePos.x, y: cloned.hackRemotePos.y }
      : null;

  const playerStartsOnInvisibility =
    cloned.invisibilityPos !== null &&
    cloned.invisibilityPos !== undefined &&
    hasTile(cloned.tiles, cloned.invisibilityPos) &&
    samePos(cloned.invisibilityPos, initialPlayer);

  const initialInvisibilityPos: GridPos | null =
    cloned.invisibilityPos &&
    hasTile(cloned.tiles, cloned.invisibilityPos) &&
    !playerStartsOnInvisibility
      ? { x: cloned.invisibilityPos.x, y: cloned.invisibilityPos.y }
      : null;

  const initialExitEmerged = isExitServerEmerged(
    cloned.exitPos,
    initialRepeaters,
    cloned.exitChannel,
    cloned.pressurePlates,
    initialPlayer,
    cloned.crates,
    cloned.monsters,
  );

  const initNavCtx: MonsterNavContext = {
    width: cloned.width,
    height: cloned.height,
    tiles: cloned.tiles,
    edges: cloned.edges,
    barriers: cloned.barriers,
    walls: cloned.walls,
    pressurePlates: cloned.pressurePlates,
    playerPos: initialPlayer,
    crates: cloned.crates,
    monsters: cloned.monsters,
    cablePath: [],
    spoolPos: null,
    portalGunPos: initialPortalGunPos,
    hackRemotePos: initialHackRemotePos,
    invisibilityPos: initialInvisibilityPos,
    blockedExitPos: initialExitEmerged ? cloned.exitPos : null,
  };

  const initialMonsters = initializeMonstersForPlay(
    cloned.monsters,
    initialPlayer,
    initNavCtx,
  );

  // Если игрок стартует на контролируемой соседней клетке `SENTRY` или `HUNTER`,
  // запускаем единую реакцию `ALERT → ATTACK` сразу с начала раунда.
  let initialThreatAttack: ThreatAttackSource | null = null;
  for (let i = 0; i < initialMonsters.length; i += 1) {
    const m = initialMonsters[i];
    const kind = getMonsterKind(m);
    if (kind !== 'SENTRY' && kind !== 'HUNTER') continue;
    const hit = findControlledAdjacentThreat(m, initialPlayer, i, initNavCtx);
    if (hit && hit.length >= 2) {
      const reaction = buildAdjacentThreatAlert(m, kind, initialPlayer);
      initialMonsters[i] = reaction.alertedMonster;
      initialThreatAttack = reaction.attackSource;
      break;
    }
  }

  const caughtAtStart =
    hasMonsterAt(initialMonsters, initialPlayer) || initialThreatAttack !== null;
  const wonAtStart =
    !caughtAtStart &&
    cloned.exitPos !== null &&
    samePos(initialPlayer, cloned.exitPos) &&
    areAllRepeatersConnected(initialRepeaters) &&
    isExitChannelSatisfied(
      cloned.exitChannel,
      cloned.pressurePlates,
      initialPlayer,
      cloned.crates,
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
    barriers: cloned.barriers,
    walls: cloned.walls,
    spoolStands: cloned.spoolStands,
    pressurePlates: cloned.pressurePlates,
    playerStart: cloned.playerStart,
    exitPos: cloned.exitPos,
    exitChannel: cloned.exitChannel,
    maxCableLength: cloned.maxCableLength,
    hardcoreMode: cloned.hardcoreMode,
    unlimitedUndos: cloned.unlimitedUndos,
    maxUndos: cloned.maxUndos,
    undosUsed: 0,
    threatAttackSource: initialThreatAttack,
    lastEliminatedMonster: null,
    playerPos: initialPlayer,
    crates: cloned.crates,
    monsters: initialMonsters,
    repeaters: initialRepeaters,
    portals: { orange: null, blue: null },
    hasPortalGun: playerStartsOnGun,
    portalGunPos: initialPortalGunPos,
    hasHackRemote: playerStartsOnHackRemote,
    hackRemotePos: initialHackRemotePos,
    hasInvisibility: playerStartsOnInvisibility,
    invisibilityPos: initialInvisibilityPos,
    invisibilityState: 'NONE',
    invisibilityTurnsLeft: 0,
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

/**
 * Кладёт катушку на текущую подходящую плитку поля (без требования стойки) или забирает её
 * обратно в руки при возврате на клетку с катушкой.
 * Операция не тратит ход (`turnCount` не увеличивается) и не добавляет отдельных записей в `history`:
 * - до первого движения (`turnCount === 0`) `history` остаётся пустым (кнопка `Undo` неактивна);
 * - после движения (`turnCount > 0`) сброс/подбор привязаны к текущему ходу-движению (`MOVE`)
 *   и откатываются вместе с ним за 1 заряд `maxUndos`.
 */
export function toggleSpool(state: GameState): GameState {
  if (state.status !== 'PLAYING') {
    return state;
  }

  if (state.hasSpool) {
    if (!canDropSpool(state)) {
      return state;
    }

    return {
      ...state,
      hasSpool: false,
      spoolPos: {
        x: state.playerPos.x,
        y: state.playerPos.y,
      },
      threatAttackSource: null,
      lastEliminatedMonster: null,
      lastEvent: 'SPOOL_DROPPED',
    };
  }

  if (!state.spoolPos || !samePos(state.playerPos, state.spoolPos)) {
    return state;
  }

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
      state.crates,
      state.monsters,
    );

  return {
    ...state,
    hasSpool: true,
    spoolPos: null,
    repeaters: nextRepeaters,
    status: wonNow ? 'VICTORY' : 'PLAYING',
    threatAttackSource: null,
    lastEliminatedMonster: null,
    lastEvent: 'SPOOL_PICKED',
  };
}

/**
 * Выстрел оранжевым или синим порталом на клетку прямой видимости.
 * Сам выстрел не продвигает время и не создаёт отдельных записей в `history`
 * (порталы привязываются к текущему ходу-движению `MOVE` и не сжигают `maxUndos`).
 */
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

  const nextPortals: PortalPair =
    color === 'ORANGE'
      ? { orange: { x: target.x, y: target.y }, blue: state.portals.blue }
      : { orange: state.portals.orange, blue: { x: target.x, y: target.y } };

  return {
    ...state,
    portals: nextPortals,
    threatAttackSource: null,
    lastEliminatedMonster: null,
    lastEvent: 'PORTAL_PLACED',
  };
}

/**
 * Применяет одноразовый радиопульт взлома строго на одного монстра на клетке `target`:
 * работает по радиоканалу без линии видимости (`getValidHackTargets`), мгновенно устраняет
 * выбранного монстра и расходует заряд пульта (`hasHackRemote = false`).
 * Привязывается к текущему ходу-движению без сдвига `turnCount` и откатывается через `undoGame`.
 */
export function useHackRemote(state: GameState, target: GridPos): GameState {
  if (state.status !== 'PLAYING' || !state.hasHackRemote) {
    return state;
  }

  const targetIdx = state.monsters.findIndex((m) => samePos(m.pos, target));
  if (targetIdx < 0) {
    return state;
  }

  const targetMonster = state.monsters[targetIdx];
  const nextMonsters = state.monsters
    .filter((_, idx) => idx !== targetIdx)
    .map(cloneMonster);

  return {
    ...state,
    monsters: nextMonsters,
    hasHackRemote: false,
    threatAttackSource: null,
    lastEliminatedMonster: {
      id: targetMonster.id,
      pos: { x: targetMonster.pos.x, y: targetMonster.pos.y },
      dir: targetMonster.dir,
      kind: getMonsterKind(targetMonster),
      turn: state.turnCount,
    },
    lastEvent: 'MONSTER_HACKED',
  };
}

/**
 * Двушаговая активация бонуса невидимости («ниндзя»):
 * 1-е нажатие (`NONE -> ARMED`): включает чёрный контур вокруг игрока;
 * 2-е нажатие/тап (`ARMED -> ACTIVE`): переводит в режим «ниндзя» (объёмная маска на кубе)
 * с длительностью `invisibilityTurnsLeft = 2` (активен до завершения второго хода, чтобы игрок
 * успел проскочить мимо монстра без рассинхрона между видимостью и реакцией врагов);
 * повторный тап из `ACTIVE` до совершения первого хода снимает активацию (`ACTIVE -> NONE`).
 */
export function stepInvisibilityActivation(state: GameState): GameState {
  if (state.status !== 'PLAYING' || !state.hasInvisibility) {
    return state;
  }

  if (state.invisibilityState === 'NONE') {
    return {
      ...state,
      invisibilityState: 'ARMED',
      invisibilityTurnsLeft: 0,
      threatAttackSource: null,
      lastEliminatedMonster: null,
      lastEvent: 'INVISIBILITY_ARMED',
    };
  }

  if (state.invisibilityState === 'ARMED') {
    return {
      ...state,
      invisibilityState: 'ACTIVE',
      invisibilityTurnsLeft: 2,
      threatAttackSource: null,
      lastEliminatedMonster: null,
      lastEvent: 'INVISIBILITY_ACTIVATED',
    };
  }

  return {
    ...state,
    invisibilityState: 'NONE',
    invisibilityTurnsLeft: 0,
    threatAttackSource: null,
    lastEliminatedMonster: null,
  };
}

/** Возвращает парный выходной портал, если `pos` совпадает с одним из активных порталов. */
function getPairedPortalExit(
  portals: PortalPair,
  pos: GridPos,
): { entry: GridPos; exit: GridPos } | null {
  if (!portals.orange || !portals.blue) {
    return null;
  }
  if (samePos(pos, portals.orange)) {
    return { entry: portals.orange, exit: portals.blue };
  }
  if (samePos(pos, portals.blue)) {
    return { entry: portals.blue, exit: portals.orange };
  }
  return null;
}

/**
 * Единое правило для непарных порталов: если открыта ровно одна половинка портала
 * (вторая ещё не установлена) и на её клетку попадает сущность или прокладывается кабель,
 * непарный портал закрывается, чтобы не оставаться накрытым ящиком, кабелем, игроком или багом.
 * Парные порталы (`orange !== null && blue !== null`) эта функция не трогает.
 */
function clearUnpairedPortalAt(portals: PortalPair, pos: GridPos): PortalPair {
  const hasOrange = portals.orange !== null;
  const hasBlue = portals.blue !== null;
  if (hasOrange === hasBlue) {
    return portals;
  }
  if (portals.orange && samePos(portals.orange, pos)) {
    return { orange: null, blue: null };
  }
  if (portals.blue && samePos(portals.blue, pos)) {
    return { orange: null, blue: null };
  }
  return portals;
}

/**
 * Выполняет полный детерминированный цикл одного хода игрока (`MOVE`):
 *
 * Фаза 1 — Шаг игрока и толкание ящика:
 *   проверяются границы, мостик/барьер, запрет пересечения собственного наземного кабеля
 *   с катушкой в руках, лимит сметы (Hardcore) и возможность сдвинуть деревянный ящик.
 *   Если катушка в руках — укладывается сегмент кабеля (+1 м) и запитывается репитер.
 *   При входе на клетку с портальной пушкой она автоматически подбирается.
 *
 * Фаза 2 — Одноразовая пара порталов:
 *   сначала проверяется телепортация только что толкнутого ящика; если порталы не схлопнулись,
 *   проверяется телепортация самого игрока. При прыжке игрока с катушкой кабель уходит под
 *   фальшпол между двумя муфтами (`cableJacks`), расходуя +1 м бухты (с проверкой лимита сметы).
 *   После любого успешного переноса пара порталов закрывается (пушка остаётся многоразовой).
 *
 * Фаза 3 — Ход монстров-багов и проверка аварий:
 *   монстры ходят последовательно по своим векторам; упёршись в стену, ящик, закрытый барьер,
 *   неподобранную пушку, выехавший сервер, край плитки или другого монстра, патруль мгновенно
 *   разворачивается на 180° в тот же ход (при полном зажатии с обеих сторон переходит в `isStalled`).
 *   Затем проверяется перехват игрока (`MONSTER_CAUGHT`) и наезд бага на кабель/муфту/катушку (`CABLE_CUT`).
 *
 * Фаза 4 — Проверка терминала `EXIT`:
 *   победа засчитывается, только если все репитеры подключены, сигнальный канал выхода активен,
 *   а катушка находится в руках у игрока на клетке `EXIT`.
 */
/**
 * Внутренняя реализация полного детерминированного цикла одного хода вперёд (шаг игрока
 * либо явный толчок соседнего ящика по стрелке):
 * - при `allowCratePush === false` (`movePlayer`, обычный свайп/ход) заход на клетку с ящиком запрещён;
 * - при `allowCratePush === true` (`pushCrate`, клик по мигающей чёрной стрелке) выполняется толчок ящика.
 */
function executeForwardStep(
  state: GameState,
  direction: GridDirection,
  allowCratePush: boolean,
): GameState {
  if (state.status !== 'PLAYING') {
    return state;
  }

  const vec = DIRECTION_VECTORS[direction];
  const nextPos: GridPos = {
    x: state.playerPos.x + vec.x,
    y: state.playerPos.y + vec.y,
  };

  const hasCrateAhead = hasCrateAt(state.crates, nextPos);
  if (allowCratePush && !hasCrateAhead) {
    return state;
  }
  if (!allowCratePush && hasCrateAhead) {
    return state;
  }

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
      state.crates,
      state.monsters,
      state.cablePath,
    )
  ) {
    return state;
  }

  // С катушкой в руках нельзя наступать на уже уложенный открытый кабель (петли запрещены);
  // без катушки (оставленной на стойке) перешагивать через кабель разрешено.
  if (state.hasSpool && hasSurfaceCableAt(state.cablePath, nextPos)) {
    return state;
  }

  const budgetActive = isHardcoreBudgetActive(state);
  const budgetMax = state.maxCableLength ?? Infinity;

  if (hasWallAt(state.walls, nextPos)) {
    return state;
  }

  const exitEmergedBefore = isExitServerEmerged(
    state.exitPos,
    state.repeaters,
    state.exitChannel,
    state.pressurePlates,
    state.playerPos,
    state.crates,
    state.monsters,
  );
  const blockedExitBefore: GridPos | null = exitEmergedBefore
    ? state.exitPos
    : null;

  // Разблокированный и выехавший сервер работает как препятствие: без кабеля на него зайти нельзя.
  // Если же клетка EXIT накрыта ящиком (люк удерживается под ящиком), ящик можно сдвинуть по обычным правилам.
  if (!state.hasSpool && samePos(nextPos, blockedExitBefore)) {
    return state;
  }

  // Рабочие копии изменяемых коллекций для расчёта фаз текущего хода
  const nextCrates: CrateEntity[] = state.crates.map((c) => ({
    id: c.id,
    pos: { x: c.pos.x, y: c.pos.y },
  }));
  const nextMonsters: MonsterEntity[] = state.monsters.map(cloneMonster);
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
  let nextHasHackRemote = state.hasHackRemote;
  let nextHackRemotePos: GridPos | null = state.hackRemotePos
    ? { x: state.hackRemotePos.x, y: state.hackRemotePos.y }
    : null;
  const isNinjaStealth =
    state.invisibilityState === 'ACTIVE' && state.invisibilityTurnsLeft > 0;
  const nextInvisibilityTurnsLeft = isNinjaStealth
    ? Math.max(0, state.invisibilityTurnsLeft - 1)
    : 0;
  let nextHasInvisibility = isNinjaStealth ? false : state.hasInvisibility;
  let nextInvisibilityPos: GridPos | null = state.invisibilityPos
    ? { x: state.invisibilityPos.x, y: state.invisibilityPos.y }
    : null;
  const nextInvisibilityState: InvisibilityState =
    nextInvisibilityTurnsLeft > 0 ? 'ACTIVE' : 'NONE';
  const nextCablePath: CableSegment[] = state.cablePath.map((seg) => ({
    from: { x: seg.from.x, y: seg.from.y },
    to: { x: seg.to.x, y: seg.to.y },
  }));
  let nextCableJacks: GridPos[] = state.cableJacks.map((j) => ({
    x: j.x,
    y: j.y,
  }));
  let nextCableLength = state.cableLength;

  let pushedCrateId: string | null = null;
  let stepEvent: GameStepEvent = 'MOVED';

  // --- Фаза 1: перемещение игрока и толкание деревянного ящика ---
  const crateAtNext = findCrateAt(nextCrates, nextPos);
  if (crateAtNext) {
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
        nextCrates,
        nextMonsters,
        nextCablePath,
      ) &&
      !isCellBlockedForCrate(
        beyondPos,
        state.walls,
        nextCrates,
        nextMonsters,
        nextRepeaters,
        state.spoolStands,
        nextCablePath,
        state.spoolPos,
        nextPortalGunPos,
        undefined,
        blockedExitBefore,
        nextHackRemotePos,
        nextInvisibilityPos,
      );

    if (!canPush) {
      return state;
    }

    const idx = nextCrates.findIndex((c) => c.id === crateAtNext.id);
    nextCrates[idx] = { ...nextCrates[idx], pos: beyondPos };
    // Если ящик толкнули на непарный портал — закрываем его, не мешая самому сдвигу
    nextPortals = clearUnpairedPortalAt(nextPortals, beyondPos);
    pushedCrateId = crateAtNext.id;
    stepEvent = 'PUSHED_CRATE';
  }

  // Проверка взаимодействия с клеткой сервера EXIT:
  // - если ящик сдвигается с клетки EXIT и после сдвига (включая возможный телепорт ящика на кнопку)
  //   условия разблокировки сервера выполнены (`isExitUnlocked`), игрок НЕ заходит на EXIT, а остаётся
  //   на своей клетке перед сервером — сервер сразу выезжает (`isExitServerEmerged === true`) и становится
  //   препятствием (подключиться с катушкой можно отдельным ходом после выезда);
  // - если после сдвига ящика с EXIT сервер остаётся заблокированным: налегке (`!hasSpool`) игрок
  //   заходит на клетку, с катушкой шаг отклонён (через заблокированный сервер нельзя прокладывать кабель);
  // - при прямом шаге на свободную клетку EXIT без ящика: с катушкой разрешено только финальное
  //   подключение к разблокированному серверу; налегке вход на выехавший сервер запрещён.
  let stayBeforeEmergedExit = false;
  if (state.exitPos !== null && samePos(nextPos, state.exitPos)) {
    if (pushedCrateId !== null) {
      let cratesForExitCheck = nextCrates;
      const pushedIdx = nextCrates.findIndex((c) => c.id === pushedCrateId);
      const pushedCrate = nextCrates[pushedIdx];
      const previewJump = getPairedPortalExit(nextPortals, pushedCrate.pos);
      if (previewJump) {
        const previewExitOccupied =
          samePos(state.playerPos, previewJump.exit) ||
          isCellBlockedForCrate(
            previewJump.exit,
            state.walls,
            nextCrates,
            nextMonsters,
            nextRepeaters,
            state.spoolStands,
            nextCablePath,
            state.spoolPos,
            nextPortalGunPos,
            pushedCrate.id,
            blockedExitBefore,
            nextHackRemotePos,
            nextInvisibilityPos,
          );
        if (!previewExitOccupied) {
          cratesForExitCheck = nextCrates.map((c, idx) =>
            idx === pushedIdx
              ? { ...c, pos: { x: previewJump.exit.x, y: previewJump.exit.y } }
              : c,
          );
        }
      }

      const exitUnlockedAfterPush = isExitUnlocked(
        state.exitPos,
        nextRepeaters,
        state.exitChannel,
        state.pressurePlates,
        state.playerPos,
        cratesForExitCheck,
        nextMonsters,
      );
      if (exitUnlockedAfterPush) {
        stayBeforeEmergedExit = true;
      } else if (state.hasSpool) {
        return state;
      }
    } else if (state.hasSpool) {
      const exitUnlockedForStep = isExitUnlocked(
        state.exitPos,
        nextRepeaters,
        state.exitChannel,
        state.pressurePlates,
        nextPos,
        nextCrates,
        nextMonsters,
      );
      if (!exitUnlockedForStep) {
        return state;
      }
    } else if (exitEmergedBefore) {
      return state;
    }
  }

  // Лимит кабеля проверяем только если игрок действительно переходит на `nextPos` и укладывает сегмент
  if (
    !stayBeforeEmergedExit &&
    state.hasSpool &&
    budgetActive &&
    state.cableLength + 1 > budgetMax
  ) {
    return state;
  }

  const phase1PlayerPos: GridPos = stayBeforeEmergedExit
    ? { x: state.playerPos.x, y: state.playerPos.y }
    : nextPos;
  let nextPlayerPos: GridPos = phase1PlayerPos;
  let playerTeleported = false;
  let nextStatus: GameStatus = 'PLAYING';
  let nextDefeatReason: DefeatReason | null = null;
  let nextThreatAttackSource: ThreatAttackSource | null = null;
  let eliminatedMonster: EliminatedMonsterInfo | null = null;

  if (!stayBeforeEmergedExit) {
    if (state.hasSpool) {
      nextCablePath.push({
        from: { x: state.playerPos.x, y: state.playerPos.y },
        to: { x: nextPos.x, y: nextPos.y },
      });
      nextCableLength += 1;
      connectRepeaterAt(nextRepeaters, nextPlayerPos);
    }

    // Шаг игрока (и укладка наземного кабеля при наличии катушки) закрывает непарный портал на этой клетке
    nextPortals = clearUnpairedPortalAt(nextPortals, nextPlayerPos);

    if (
      !nextHasPortalGun &&
      nextPortalGunPos !== null &&
      samePos(nextPlayerPos, nextPortalGunPos)
    ) {
      nextHasPortalGun = true;
      nextPortalGunPos = null;
      stepEvent = 'PORTAL_GUN_PICKED';
    }

    if (
      !nextHasHackRemote &&
      nextHackRemotePos !== null &&
      samePos(nextPlayerPos, nextHackRemotePos)
    ) {
      nextHasHackRemote = true;
      nextHackRemotePos = null;
      stepEvent = 'HACK_REMOTE_PICKED';
    }

    if (
      !nextHasInvisibility &&
      nextInvisibilityPos !== null &&
      samePos(nextPlayerPos, nextInvisibilityPos)
    ) {
      nextHasInvisibility = true;
      nextInvisibilityPos = null;
      stepEvent = 'INVISIBILITY_PICKED';
    }

    const monsterAtNextIdx = nextMonsters.findIndex((m) =>
      samePos(m.pos, nextPlayerPos),
    );
    if (monsterAtNextIdx >= 0) {
      const targetMonster = nextMonsters[monsterAtNextIdx];
      // Заход сбоку или сзади (вне фронта атаки `dir`) уничтожает часового (`SENTRY`) и охотника (`HUNTER`):
      // игрок занимает их клетку, а UI проигрывает эффект растворения голограммы.
      const targetKind = getMonsterKind(targetMonster);
      if (
        isTacticalThreatKind(targetKind) &&
        canEliminateMonsterFromDirection(targetMonster, direction)
      ) {
        nextMonsters.splice(monsterAtNextIdx, 1);
        eliminatedMonster = {
          id: targetMonster.id,
          pos: { x: targetMonster.pos.x, y: targetMonster.pos.y },
          dir: targetMonster.dir,
          kind: targetKind,
          turn: state.turnCount + 1,
        };
        stepEvent = 'ENEMY_ELIMINATED';
      } else if (!isNinjaStealth) {
        nextStatus = 'DEFEAT';
        nextDefeatReason = 'MONSTER_CAUGHT';
      }
    }
  }

  // --- Фаза 2: срабатывание одноразовой пары порталов ---
  if (nextStatus === 'PLAYING') {
    if (pushedCrateId !== null) {
      const crateIdx = nextCrates.findIndex((c) => c.id === pushedCrateId);
      const pushedCrate = nextCrates[crateIdx];
      const crateJump = getPairedPortalExit(nextPortals, pushedCrate.pos);

      if (crateJump) {
        const exitOccupied =
          samePos(nextPlayerPos, crateJump.exit) ||
          isCellBlockedForCrate(
            crateJump.exit,
            state.walls,
            nextCrates,
            nextMonsters,
            nextRepeaters,
            state.spoolStands,
            nextCablePath,
            state.spoolPos,
            nextPortalGunPos,
            pushedCrate.id,
            blockedExitBefore,
            nextHackRemotePos,
            nextInvisibilityPos,
          );

        if (!exitOccupied) {
          nextCrates[crateIdx] = {
            ...pushedCrate,
            pos: { x: crateJump.exit.x, y: crateJump.exit.y },
          };
          nextPortals = { orange: null, blue: null };
          stepEvent = 'TELEPORTED_CRATE';
        }
      }
    }

    const playerJump = stayBeforeEmergedExit
      ? null
      : getPairedPortalExit(nextPortals, nextPlayerPos);
    if (playerJump) {
      const exitOccupied =
        hasWallAt(state.walls, playerJump.exit) ||
        hasCrateAt(nextCrates, playerJump.exit) ||
        hasMonsterAt(nextMonsters, playerJump.exit) ||
        (state.hasSpool && hasSurfaceCableAt(nextCablePath, playerJump.exit));

      if (!exitOccupied) {
        if (state.hasSpool) {
          // Нырок кабеля под фальшпол между входной и выходной муфтами расходует ещё 1 м бухты.
          // Если смета не покрывает этот метр, весь ход отклоняется целиком.
          if (budgetActive && nextCableLength + 1 > budgetMax) {
            return state;
          }
          nextCableJacks = addUniquePos(
            addUniquePos(nextCableJacks, playerJump.entry),
            playerJump.exit,
          );
          nextCableLength += 1;
        }

        nextPlayerPos = { x: playerJump.exit.x, y: playerJump.exit.y };
        playerTeleported = true;
        nextPortals = { orange: null, blue: null };
        stepEvent = 'TELEPORTED_PLAYER';

        if (state.hasSpool) {
          connectRepeaterAt(nextRepeaters, nextPlayerPos);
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

        if (
          !nextHasHackRemote &&
          nextHackRemotePos !== null &&
          samePos(nextPlayerPos, nextHackRemotePos)
        ) {
          nextHasHackRemote = true;
          nextHackRemotePos = null;
          stepEvent = 'HACK_REMOTE_PICKED';
        }

        if (
          !nextHasInvisibility &&
          nextInvisibilityPos !== null &&
          samePos(nextPlayerPos, nextInvisibilityPos)
        ) {
          nextHasInvisibility = true;
          nextInvisibilityPos = null;
          stepEvent = 'INVISIBILITY_PICKED';
        }
      }
    }
  }

  // --- Фаза 3: ход монстров-багов (патрульные + охотники) и проверка обрыва линии ---
  if (nextStatus === 'PLAYING') {
    const phase3 = stepMonstersPhase({
      state,
      prevPlayerPos: state.playerPos,
      phase1PlayerPos,
      nextPlayerPos,
      playerTeleported,
      nextCrates,
      nextMonsters,
      nextRepeaters,
      nextPortals,
      nextPortalGunPos,
      nextHackRemotePos,
      nextInvisibilityPos,
      playerInvisible: isNinjaStealth,
      nextCablePath,
      nextCableJacks,
      getPairedPortalExit,
      clearUnpairedPortalAt,
    });
    nextPortals = phase3.portals;
    nextStatus = phase3.status;
    nextDefeatReason = phase3.defeatReason;
    nextThreatAttackSource = phase3.threatAttackSource;
  }

  // --- Фаза 4: проверка условий завершения монтажа на терминале EXIT ---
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
        nextCrates,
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
    crates: nextCrates,
    monsters: nextMonsters,
    repeaters: nextRepeaters,
    portals: nextPortals,
    hasPortalGun: nextHasPortalGun,
    portalGunPos: nextPortalGunPos,
    hasHackRemote: nextHasHackRemote,
    hackRemotePos: nextHackRemotePos,
    hasInvisibility: nextHasInvisibility,
    invisibilityPos: nextInvisibilityPos,
    invisibilityState: nextInvisibilityState,
    invisibilityTurnsLeft: nextInvisibilityTurnsLeft,
    cablePath: nextCablePath,
    cableJacks: nextCableJacks,
    cableLength: nextCableLength,
    status: nextStatus,
    defeatReason: nextDefeatReason,
    threatAttackSource: nextThreatAttackSource,
    lastEliminatedMonster: eliminatedMonster,
    turnCount: state.turnCount + 1,
    lastEvent: stepEvent,
    history: [...state.history, snapshot],
  };
}

/**
 * Обычный шаг игрока (`MOVE` / свайп по полю):
 * сдвиг деревянных ящиков обычным свайпом отключён — для перемещения ящика вперёд/назад
 * используются явные команды `pushCrate` и `pullCrate` по клику на мигающие чёрные стрелки.
 */
export function movePlayer(state: GameState, direction: GridDirection): GameState {
  return executeForwardStep(state, direction, false);
}

/**
 * Явный толчок соседнего деревянного ящика вперёд по направлению `direction`
 * (вызывается по клику на мигающую чёрную стрелку направления `PUSH`).
 */
export function pushCrate(state: GameState, direction: GridDirection): GameState {
  return executeForwardStep(state, direction, true);
}

/**
 * Turn-anchored `Undo`: откатывает последний ход-движение `MOVE` вместе со всеми привязанными
 * к нему побочными действиями (катушка, порталы), включая выход из `DEFEAT` или `VICTORY`,
 * восстанавливая верхний якорь из `history`.
 *
 * - Стек `history` пополняется строго при `MOVE` (`history.length === turnCount`), поэтому
 *   до первого движения `Undo` недоступен, а каждый откат списывает ровно 1 заряд `undosUsed`.
 * - Всегда сбрасывает `threatAttackSource` и `lastEliminatedMonster`.
 */
export function undoGame(state: GameState): GameState {
  if (!canUndoGame(state)) {
    return state;
  }

  const previous = state.history[state.history.length - 1];
  const nextHistory = state.history.slice(0, -1);

  return {
    ...state,
    playerPos: { ...previous.playerPos },
    crates: previous.crates.map((c) => ({ id: c.id, pos: { ...c.pos } })),
    monsters: previous.monsters.map(cloneMonster),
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
    hasHackRemote: previous.hasHackRemote,
    hackRemotePos: previous.hackRemotePos ? { ...previous.hackRemotePos } : null,
    hasInvisibility: previous.hasInvisibility,
    invisibilityPos: previous.invisibilityPos
      ? { ...previous.invisibilityPos }
      : null,
    invisibilityState: previous.invisibilityState,
    invisibilityTurnsLeft: previous.invisibilityTurnsLeft,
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
    threatAttackSource: null,
    lastEliminatedMonster: null,
    turnCount: previous.turnCount,
    lastEvent: 'UNDO',
    undosUsed: state.undosUsed + 1,
    history: nextHistory,
  };
}

/**
 * Выполняет откат (вытягивание) соседнего деревянного ящика назад в направлении `direction`:
 * игрок отступает на свободную клетку `behindPos = playerPos + vec(direction)`, а ящик с клетки
 * `cratePos = playerPos - vec(direction)` переносится на освободившуюся `playerPos`.
 *
 * Инварианты безопасности:
 * - если катушка в руках (`hasSpool === true`), шаг назад проложил бы кабель через `playerPos`,
 *   поэтому постановка ящика на `playerPos` запрещена (ящик нельзя ставить поверх `cablePath`);
 * - без катушки (`hasSpool === false`) клетка `playerPos` проверяется через `isCellBlockedForCrate`
 *   (запрещены существующий `cablePath`, сброшенная `spoolPos`, выехавший `EXIT` и лежащая `Tunnel Gun`;
 *   нажимные плиты, репитеры и заблокированный `EXIT` разрешены);
 * - после сдвига выполняются стандартные фазы 2–4 (порталы, ход багов, проверка `EXIT`) и запись
 *   снимка в стек `history` для полной обратимости `Undo`.
 */
export function pullCrate(
  state: GameState,
  direction: GridDirection,
): GameState {
  if (state.status !== 'PLAYING') {
    return state;
  }

  // С катушкой в руках отход назад проложил бы наземный кабель через `playerPos`,
  // что несовместимо с постановкой ящика на ту же клетку.
  if (state.hasSpool) {
    return state;
  }

  const vec = DIRECTION_VECTORS[direction];
  const crateDir = oppositeDirection(direction);
  const crateVec = DIRECTION_VECTORS[crateDir];
  const cratePos: GridPos = {
    x: state.playerPos.x + crateVec.x,
    y: state.playerPos.y + crateVec.y,
  };
  const behindPos: GridPos = {
    x: state.playerPos.x + vec.x,
    y: state.playerPos.y + vec.y,
  };

  const crateToPull = findCrateAt(state.crates, cratePos);
  if (!crateToPull) {
    return state;
  }

  // Проверяем проходимость обоих мостиков: от ящика к игроку и от игрока к клетке отхода `behindPos`
  if (
    !isEdgePassable(
      state.edges,
      state.barriers,
      cratePos,
      state.playerPos,
      state.pressurePlates,
      state.playerPos,
      state.crates,
      state.monsters,
      state.cablePath,
    ) ||
    !isInBounds(behindPos, state.width, state.height) ||
    !hasTile(state.tiles, behindPos) ||
    !isEdgePassable(
      state.edges,
      state.barriers,
      state.playerPos,
      behindPos,
      state.pressurePlates,
      state.playerPos,
      state.crates,
      state.monsters,
      state.cablePath,
    )
  ) {
    return state;
  }

  const exitEmergedBefore = isExitServerEmerged(
    state.exitPos,
    state.repeaters,
    state.exitChannel,
    state.pressurePlates,
    state.playerPos,
    state.crates,
    state.monsters,
  );
  const blockedExitBefore: GridPos | null = exitEmergedBefore
    ? state.exitPos
    : null;

  // Клетка отхода игрока `behindPos` должна быть свободной от стен, других ящиков, монстров и выехавшего EXIT
  if (
    hasWallAt(state.walls, behindPos) ||
    hasCrateAt(state.crates, behindPos) ||
    hasMonsterAt(state.monsters, behindPos) ||
    samePos(behindPos, blockedExitBefore)
  ) {
    return state;
  }

  // Клетка `playerPos`, куда встанет ящик, обязана проходить все ограничения для ящиков (`cablePath`, `spoolPos`, `EXIT`, `Tunnel Gun`)
  if (
    isCellBlockedForCrate(
      state.playerPos,
      state.walls,
      state.crates,
      state.monsters,
      state.repeaters,
      state.spoolStands,
      state.cablePath,
      state.spoolPos,
      state.portalGunPos,
      crateToPull.id,
      blockedExitBefore,
      state.hackRemotePos,
      state.invisibilityPos,
    )
  ) {
    return state;
  }

  const nextCrates: CrateEntity[] = state.crates.map((c) =>
    c.id === crateToPull.id
      ? { id: c.id, pos: { x: state.playerPos.x, y: state.playerPos.y } }
      : { id: c.id, pos: { x: c.pos.x, y: c.pos.y } },
  );
  const nextMonsters: MonsterEntity[] = state.monsters.map(cloneMonster);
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
  let nextHasHackRemote = state.hasHackRemote;
  let nextHackRemotePos: GridPos | null = state.hackRemotePos
    ? { x: state.hackRemotePos.x, y: state.hackRemotePos.y }
    : null;
  const isNinjaStealth =
    state.invisibilityState === 'ACTIVE' && state.invisibilityTurnsLeft > 0;
  const nextInvisibilityTurnsLeft = isNinjaStealth
    ? Math.max(0, state.invisibilityTurnsLeft - 1)
    : 0;
  let nextHasInvisibility = isNinjaStealth ? false : state.hasInvisibility;
  let nextInvisibilityPos: GridPos | null = state.invisibilityPos
    ? { x: state.invisibilityPos.x, y: state.invisibilityPos.y }
    : null;
  const nextInvisibilityState: InvisibilityState =
    nextInvisibilityTurnsLeft > 0 ? 'ACTIVE' : 'NONE';
  const nextCablePath: CableSegment[] = state.cablePath.map((seg) => ({
    from: { x: seg.from.x, y: seg.from.y },
    to: { x: seg.to.x, y: seg.to.y },
  }));
  const nextCableJacks: GridPos[] = state.cableJacks.map((j) => ({
    x: j.x,
    y: j.y,
  }));

  const phase1PlayerPos: GridPos = { x: behindPos.x, y: behindPos.y };
  let nextPlayerPos: GridPos = phase1PlayerPos;
  let playerTeleported = false;
  let stepEvent: GameStepEvent = 'PULLED_CRATE';

  // Закрываем непарные порталы на клетках приземления ящика и игрока
  nextPortals = clearUnpairedPortalAt(nextPortals, state.playerPos);
  nextPortals = clearUnpairedPortalAt(nextPortals, nextPlayerPos);

  if (
    !nextHasPortalGun &&
    nextPortalGunPos !== null &&
    samePos(nextPlayerPos, nextPortalGunPos)
  ) {
    nextHasPortalGun = true;
    nextPortalGunPos = null;
    stepEvent = 'PORTAL_GUN_PICKED';
  }

  if (
    !nextHasHackRemote &&
    nextHackRemotePos !== null &&
    samePos(nextPlayerPos, nextHackRemotePos)
  ) {
    nextHasHackRemote = true;
    nextHackRemotePos = null;
    stepEvent = 'HACK_REMOTE_PICKED';
  }

  if (
    !nextHasInvisibility &&
    nextInvisibilityPos !== null &&
    samePos(nextPlayerPos, nextInvisibilityPos)
  ) {
    nextHasInvisibility = true;
    nextInvisibilityPos = null;
    stepEvent = 'INVISIBILITY_PICKED';
  }

  // --- Фаза 2: парные порталы для вытянутого ящика и затем для игрока ---
  const pulledIdx = nextCrates.findIndex((c) => c.id === crateToPull.id);
  const pulledCrate = nextCrates[pulledIdx];
  const crateJump = getPairedPortalExit(nextPortals, pulledCrate.pos);
  if (crateJump) {
    const exitOccupied =
      samePos(nextPlayerPos, crateJump.exit) ||
      isCellBlockedForCrate(
        crateJump.exit,
        state.walls,
        nextCrates,
        nextMonsters,
        nextRepeaters,
        state.spoolStands,
        nextCablePath,
        state.spoolPos,
        nextPortalGunPos,
        pulledCrate.id,
        blockedExitBefore,
        nextHackRemotePos,
        nextInvisibilityPos,
      );
    if (!exitOccupied) {
      nextCrates[pulledIdx] = {
        ...pulledCrate,
        pos: { x: crateJump.exit.x, y: crateJump.exit.y },
      };
      nextPortals = { orange: null, blue: null };
      stepEvent = 'TELEPORTED_CRATE';
    }
  }

  const playerJump = getPairedPortalExit(nextPortals, nextPlayerPos);
  if (playerJump) {
    const exitOccupied =
      hasWallAt(state.walls, playerJump.exit) ||
      hasCrateAt(nextCrates, playerJump.exit) ||
      hasMonsterAt(nextMonsters, playerJump.exit);
    if (!exitOccupied) {
      nextPlayerPos = { x: playerJump.exit.x, y: playerJump.exit.y };
      playerTeleported = true;
      nextPortals = { orange: null, blue: null };
      stepEvent = 'TELEPORTED_PLAYER';

      if (
        !nextHasPortalGun &&
        nextPortalGunPos !== null &&
        samePos(nextPlayerPos, nextPortalGunPos)
      ) {
        nextHasPortalGun = true;
        nextPortalGunPos = null;
        stepEvent = 'PORTAL_GUN_PICKED';
      }

      if (
        !nextHasHackRemote &&
        nextHackRemotePos !== null &&
        samePos(nextPlayerPos, nextHackRemotePos)
      ) {
        nextHasHackRemote = true;
        nextHackRemotePos = null;
        stepEvent = 'HACK_REMOTE_PICKED';
      }

      if (
        !nextHasInvisibility &&
        nextInvisibilityPos !== null &&
        samePos(nextPlayerPos, nextInvisibilityPos)
      ) {
        nextHasInvisibility = true;
        nextInvisibilityPos = null;
        stepEvent = 'INVISIBILITY_PICKED';
      }
    }
  }

  // --- Фаза 3: ход монстров-багов и проверка аварий ---
  const phase3 = stepMonstersPhase({
    state,
    prevPlayerPos: state.playerPos,
    phase1PlayerPos,
    nextPlayerPos,
    playerTeleported,
    nextCrates,
    nextMonsters,
    nextRepeaters,
    nextPortals,
    nextPortalGunPos,
    nextHackRemotePos,
    nextInvisibilityPos,
    playerInvisible: isNinjaStealth,
    nextCablePath,
    nextCableJacks,
    getPairedPortalExit,
    clearUnpairedPortalAt,
  });

  const nextStatus = phase3.status;
  const nextDefeatReason = phase3.defeatReason;
  const nextThreatAttackSource = phase3.threatAttackSource;
  nextPortals = phase3.portals;

  // --- Фаза 4: информационный статус, если игрок налегке отступил на EXIT ---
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
        nextCrates,
        nextMonsters,
      )
    ) {
      stepEvent = 'EXIT_LOCKED_CHANNEL';
    } else {
      stepEvent = 'EXIT_WITHOUT_SPOOL';
    }
  }

  const snapshot = extractSnapshot(state);

  return {
    ...state,
    playerPos: nextPlayerPos,
    crates: nextCrates,
    monsters: nextMonsters,
    repeaters: nextRepeaters,
    portals: nextPortals,
    hasPortalGun: nextHasPortalGun,
    portalGunPos: nextPortalGunPos,
    hasHackRemote: nextHasHackRemote,
    hackRemotePos: nextHackRemotePos,
    hasInvisibility: nextHasInvisibility,
    invisibilityPos: nextInvisibilityPos,
    invisibilityState: nextInvisibilityState,
    invisibilityTurnsLeft: nextInvisibilityTurnsLeft,
    cablePath: nextCablePath,
    cableJacks: nextCableJacks,
    status: nextStatus,
    defeatReason: nextDefeatReason,
    threatAttackSource: nextThreatAttackSource,
    lastEliminatedMonster: null,
    turnCount: state.turnCount + 1,
    lastEvent: stepEvent,
    history: [...state.history, snapshot],
  };
}

/**
 * Возвращает список всех доступных перемещений соседних с игроком деревянных ящиков
 * (толчок вперёд `PUSH` и откат назад `PULL`) с гарантированно уникальными координатами
 * `arrowPos` (расстояние `2` для `PUSH` и `1` для `PULL`), проверенными через реальное ядро.
 */
export function getAvailableCrateMoves(state: GameState): CrateMoveOption[] {
  if (state.status !== 'PLAYING' || state.crates.length === 0) {
    return [];
  }

  const options: CrateMoveOption[] = [];

  for (const dir of ALL_DIRECTIONS) {
    const vec = DIRECTION_VECTORS[dir];
    const adjPos: GridPos = {
      x: state.playerPos.x + vec.x,
      y: state.playerPos.y + vec.y,
    };
    const crate = findCrateAt(state.crates, adjPos);
    if (!crate) continue;

    // 1. Толчок ящика вперёд по `dir` (только через явную команду `pushCrate` по стрелке)
    if (pushCrate(state, dir) !== state) {
      options.push({
        kind: 'PUSH',
        crateId: crate.id,
        cratePos: crate.pos,
        direction: dir,
        arrowPos: {
          x: adjPos.x + vec.x,
          y: adjPos.y + vec.y,
        },
      });
    }

    // 2. Вытягивание ящика назад в сторону `pullDir = oppositeDirection(dir)`
    const pullDir = oppositeDirection(dir);
    if (pullCrate(state, pullDir) !== state) {
      const pullVec = DIRECTION_VECTORS[pullDir];
      options.push({
        kind: 'PULL',
        crateId: crate.id,
        cratePos: crate.pos,
        direction: pullDir,
        arrowPos: {
          x: state.playerPos.x + pullVec.x,
          y: state.playerPos.y + pullVec.y,
        },
      });
    }
  }

  return options;
}

/** Единая редьюсерная точка входа для всех игровых команд режима `PLAY`. */
export function applyGameAction(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'MOVE':
      return movePlayer(state, action.direction);
    case 'PUSH_CRATE':
      return pushCrate(state, action.direction);
    case 'PULL_CRATE':
      return pullCrate(state, action.direction);
    case 'PLACE_PORTAL':
      return placePortal(state, action.color, action.target);
    case 'USE_HACK_REMOTE':
      return useHackRemote(state, action.target);
    case 'STEP_INVISIBILITY':
      return stepInvisibilityActivation(state);
    case 'TOGGLE_SPOOL':
      return toggleSpool(state);
    case 'UNDO':
      return undoGame(state);
    case 'RESTART':
      return createGameStateFromLevel(action.level);
  }
}

