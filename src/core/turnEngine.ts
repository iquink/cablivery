import {
  BarrierEdge,
  CableSegment,
  CrateEntity,
  DefeatReason,
  EdgeKey,
  GameAction,
  GameSnapshot,
  GameState,
  GameStatus,
  GameStepEvent,
  GridDirection,
  GridPos,
  LevelData,
  MonsterEntity,
  PortalColor,
  PortalPair,
  RepeaterNode,
} from '../types/game';
import {
  DIRECTION_VECTORS,
  addUniquePos,
  areOrthogonalNeighbors,
  isInBounds,
  oppositeDirection,
  samePos,
} from './grid';
import { cropLevelToUsedBounds } from './levelEditor';
import {
  HUNTER_DETECTION_RANGE,
  MonsterNavContext,
  areAllRepeatersConnected,
  canDropSpool,
  canMonsterStepTo,
  directionBetweenNeighbors,
  findCrateAt,
  findHunterDetectionPath,
  getMonsterKind,
  getValidPortalTargets,
  hasCableJackAt,
  hasCrateAt,
  hasEdge,
  hasMonsterAt,
  hasSurfaceCableAt,
  hasTile,
  hasWallAt,
  isCellBlockedForCrate,
  isEdgePassable,
  isExitChannelSatisfied,
  isExitCoveredByEntity,
  isExitServerEmerged,
  isExitUnlocked,
  isHardcoreBudgetActive,
} from './rules';

/** Глубокое клонирование монстра для снимков `Undo` и рабочих копий хода. */
function cloneMonster(m: MonsterEntity): MonsterEntity {
  const kind = getMonsterKind(m);
  return {
    id: m.id,
    dir: m.dir,
    pos: { x: m.pos.x, y: m.pos.y },
    ...(kind === 'HUNTER' ? { kind: 'HUNTER' as const } : {}),
    ...(m.isAlerted ? { isAlerted: true } : {}),
    ...(m.chaseTrail && m.chaseTrail.length > 0
      ? { chaseTrail: m.chaseTrail.map((p) => ({ x: p.x, y: p.y })) }
      : {}),
    ...(m.isStalled ? { isStalled: true } : {}),
  };
}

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
        ...(kind === 'HUNTER' ? { kind: 'HUNTER' as const } : {}),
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
    blockedExitPos: initialExitEmerged ? cloned.exitPos : null,
  };

  const initialMonsters: MonsterEntity[] = cloned.monsters.map((m, idx) => {
    const kind = getMonsterKind(m);
    if (kind === 'HUNTER') {
      const initPath = findHunterDetectionPath(
        m.pos,
        m.dir,
        initialPlayer,
        idx,
        initNavCtx,
        HUNTER_DETECTION_RANGE,
      );
      if (initPath && initPath.length >= 2) {
        return {
          id: m.id,
          pos: { x: m.pos.x, y: m.pos.y },
          dir: m.dir,
          kind: 'HUNTER',
          isAlerted: true,
          chaseTrail: initPath.slice(1).map((p) => ({ x: p.x, y: p.y })),
        };
      }
      return {
        id: m.id,
        pos: { x: m.pos.x, y: m.pos.y },
        dir: m.dir,
        kind: 'HUNTER',
      };
    }

    // Если обычный патрульный баг заблокирован на стартовой клетке с обеих сторон,
    // помечаем `isStalled: true`, чтобы он сохранял исходное направление без кружения на месте.
    const fVec = DIRECTION_VECTORS[m.dir];
    const bVec = DIRECTION_VECTORS[oppositeDirection(m.dir)];
    const canForward = canMonsterStepTo(
      m.pos,
      { x: m.pos.x + fVec.x, y: m.pos.y + fVec.y },
      idx,
      initNavCtx,
    );
    const canBackward = canMonsterStepTo(
      m.pos,
      { x: m.pos.x + bVec.x, y: m.pos.y + bVec.y },
      idx,
      initNavCtx,
    );
    return {
      id: m.id,
      pos: { x: m.pos.x, y: m.pos.y },
      dir: m.dir,
      ...(!canForward && !canBackward ? { isStalled: true } : {}),
    };
  });

  const caughtAtStart = hasMonsterAt(initialMonsters, initialPlayer);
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
    playerPos: initialPlayer,
    crates: cloned.crates,
    monsters: initialMonsters,
    repeaters: initialRepeaters,
    portals: { orange: null, blue: null },
    hasPortalGun: playerStartsOnGun,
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

/**
 * Кладёт катушку на текущую подходящую плитку поля (без требования стойки) или забирает её
 * обратно в руки при возврате на клетку с катушкой.
 * Операция не тратит ход монстров (`turnCount` не увеличивается), но записывается в `history`,
 * чтобы игрок мог полностью откатить сброс/подбор кнопкой `Undo`.
 */
export function toggleSpool(state: GameState): GameState {
  if (state.status !== 'PLAYING') {
    return state;
  }

  if (state.hasSpool) {
    if (!canDropSpool(state)) {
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
      state.crates,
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
 * Выстрел оранжевым или синим порталом на клетку прямой видимости.
 * Сам выстрел не продвигает время для монстров, но сохраняется в `history` для `Undo`.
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
 *   сброшенную катушку, край плитки или другого монстра, баг разворачивается на 180° на месте.
 *   Затем проверяется перехват игрока (`MONSTER_CAUGHT`) и наезд бага на кабель/муфту/катушку (`CABLE_CUT`).
 *
 * Фаза 4 — Проверка терминала `EXIT`:
 *   победа засчитывается, только если все репитеры подключены, сигнальный канал выхода активен,
 *   а катушка находится в руках у игрока на клетке `EXIT`.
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

    if (hasMonsterAt(nextMonsters, nextPlayerPos)) {
      nextStatus = 'DEFEAT';
      nextDefeatReason = 'MONSTER_CAUGHT';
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
      }
    }
  }

  // --- Фаза 3: ход монстров-багов (патрульные + охотники) и проверка обрыва линии ---
  if (nextStatus === 'PLAYING') {
    const buildNavCtx = (): MonsterNavContext => {
      const exitUnlockedNow = isExitUnlocked(
        state.exitPos,
        nextRepeaters,
        state.exitChannel,
        state.pressurePlates,
        nextPlayerPos,
        nextCrates,
        nextMonsters,
      );
      // При финальном подключении кабеля к разблокированному EXIT сервер уже выехал и перекрывает клетку,
      // а если на клетке EXIT остаётся игрок без катушки, ящик или монстр — люк ещё удерживается под объектом.
      const playerPluggingExit =
        state.hasSpool &&
        state.exitPos !== null &&
        samePos(nextPlayerPos, state.exitPos) &&
        exitUnlockedNow;
      const exitEmergedNow =
        exitUnlockedNow &&
        (playerPluggingExit ||
          !isExitCoveredByEntity(
            state.exitPos,
            nextPlayerPos,
            nextCrates,
            nextMonsters,
          ));
      return {
        width: state.width,
        height: state.height,
        tiles: state.tiles,
        edges: state.edges,
        barriers: state.barriers,
        walls: state.walls,
        pressurePlates: state.pressurePlates,
        playerPos: nextPlayerPos,
        crates: nextCrates,
        monsters: nextMonsters,
        cablePath: nextCablePath,
        spoolPos: state.spoolPos,
        portalGunPos: nextPortalGunPos,
        blockedExitPos: exitEmergedNow ? state.exitPos : null,
      };
    };

    const resolveMonsterMoveTarget = (
      monsterIdx: number,
      targetPos: GridPos,
      blockedExitPos: GridPos | null,
    ): { readonly pos: GridPos; readonly teleported: boolean } => {
      let finalPos: GridPos = targetPos;
      let teleported = false;
      const monsterJump = getPairedPortalExit(nextPortals, targetPos);

      if (monsterJump) {
        const exitBusy =
          samePos(nextPlayerPos, monsterJump.exit) ||
          samePos(nextPortalGunPos, monsterJump.exit) ||
          samePos(blockedExitPos, monsterJump.exit) ||
          hasWallAt(state.walls, monsterJump.exit) ||
          hasCrateAt(nextCrates, monsterJump.exit) ||
          nextMonsters.some(
            (other, idx) =>
              idx !== monsterIdx && samePos(other.pos, monsterJump.exit),
          );

        if (!exitBusy) {
          finalPos = {
            x: monsterJump.exit.x,
            y: monsterJump.exit.y,
          };
          nextPortals = { orange: null, blue: null };
          teleported = true;
        }
      } else {
        // Заход монстра-бага на непарный портал закрывает его; сам баг продолжает ход
        nextPortals = clearUnpairedPortalAt(nextPortals, finalPos);
      }

      return { pos: finalPos, teleported };
    };

    for (let i = 0; i < nextMonsters.length; i += 1) {
      const monster = nextMonsters[i];
      const navCtx = buildNavCtx();
      const kind = getMonsterKind(monster);

      if (kind === 'HUNTER') {
        // 1) Спокойный охотник следит строго в одном направлении `monster.dir` на 1..2 клетки.
        //    При обнаружении игрока в этот ход происходит ТОЛЬКО активация (без мгновенного шага).
        if (!monster.isAlerted) {
          const detectPath = findHunterDetectionPath(
            monster.pos,
            monster.dir,
            nextPlayerPos,
            i,
            navCtx,
            HUNTER_DETECTION_RANGE,
          );
          if (detectPath && detectPath.length >= 2) {
            nextMonsters[i] = {
              id: monster.id,
              pos: { x: monster.pos.x, y: monster.pos.y },
              dir: monster.dir,
              kind: 'HUNTER',
              isAlerted: true,
              chaseTrail: detectPath.slice(1).map((p) => ({ x: p.x, y: p.y })),
            };
          } else {
            nextMonsters[i] = {
              id: monster.id,
              pos: { x: monster.pos.x, y: monster.pos.y },
              dir: monster.dir,
              kind: 'HUNTER',
            };
          }
          continue;
        }

        // 2) Уже активированный охотник дописывает шаг игрока (до телепортации) в конец следа
        //    и делает 1 шаг строго по следу без непредсказуемого разворота по кратчайшему BFS.
        let trail: GridPos[] = (monster.chaseTrail ?? []).map((p) => ({
          x: p.x,
          y: p.y,
        }));
        const trailTip =
          trail.length > 0 ? trail[trail.length - 1] : monster.pos;

        if (samePos(state.playerPos, trailTip)) {
          const existingIdx = trail.findIndex((p) =>
            samePos(p, phase1PlayerPos),
          );
          if (existingIdx >= 0) {
            trail = trail.slice(0, existingIdx + 1);
          } else {
            trail = [
              ...trail,
              { x: phase1PlayerPos.x, y: phase1PlayerPos.y },
            ];
          }
        } else if (!playerTeleported) {
          // Если след был оборван телепортацией, но игрок сам вернулся на одну из клеток следа —
          // укорачиваем след до текущей позиции игрока.
          const rejoinIdx = trail.findIndex((p) => samePos(p, nextPlayerPos));
          if (rejoinIdx >= 0) {
            trail = trail.slice(0, rejoinIdx + 1);
          }
        }

        const stepTarget = trail[0];
        if (
          !stepTarget ||
          !areOrthogonalNeighbors(monster.pos, stepTarget) ||
          !canMonsterStepTo(monster.pos, stepTarget, i, navCtx)
        ) {
          nextMonsters[i] = {
            id: monster.id,
            pos: { x: monster.pos.x, y: monster.pos.y },
            dir: monster.dir,
            kind: 'HUNTER',
          };
          continue;
        }

        const stepDir = directionBetweenNeighbors(
          monster.pos,
          stepTarget,
          monster.dir,
        );
        const moved = resolveMonsterMoveTarget(
          i,
          stepTarget,
          navCtx.blockedExitPos ?? null,
        );
        const remainingTrail = trail.slice(1);

        nextMonsters[i] = {
          id: monster.id,
          pos: moved.pos,
          dir: stepDir,
          kind: 'HUNTER',
          isAlerted: true,
        };

        if (samePos(moved.pos, nextPlayerPos)) {
          continue;
        }

        const postNavCtx = buildNavCtx();

        if (moved.teleported) {
          // После телепортации самого охотника старый след оторван; остаётся активным,
          // только если игрок оказался прямо на его линии слежки с новой позиции.
          const postDetect = findHunterDetectionPath(
            moved.pos,
            stepDir,
            nextPlayerPos,
            i,
            postNavCtx,
            HUNTER_DETECTION_RANGE,
          );
          if (postDetect && postDetect.length >= 2) {
            nextMonsters[i] = {
              id: monster.id,
              pos: moved.pos,
              dir: stepDir,
              kind: 'HUNTER',
              isAlerted: true,
              chaseTrail: postDetect.slice(1).map((p) => ({ x: p.x, y: p.y })),
            };
          } else {
            nextMonsters[i] = {
              id: monster.id,
              pos: moved.pos,
              dir: stepDir,
              kind: 'HUNTER',
            };
          }
          continue;
        }

        if (remainingTrail.length > 0) {
          const nextStep = remainingTrail[0];
          const nextDir = directionBetweenNeighbors(
            moved.pos,
            nextStep,
            stepDir,
          );
          if (
            areOrthogonalNeighbors(moved.pos, nextStep) &&
            canMonsterStepTo(moved.pos, nextStep, i, postNavCtx)
          ) {
            nextMonsters[i] = {
              id: monster.id,
              pos: moved.pos,
              dir: nextDir,
              kind: 'HUNTER',
              isAlerted: true,
              chaseTrail: remainingTrail,
            };
          } else {
            nextMonsters[i] = {
              id: monster.id,
              pos: moved.pos,
              dir: nextDir,
              kind: 'HUNTER',
            };
          }
        } else {
          // Охотник дошёл до конца следа (например, до клетки входа игрока в портал).
          const postDetect = findHunterDetectionPath(
            moved.pos,
            stepDir,
            nextPlayerPos,
            i,
            postNavCtx,
            HUNTER_DETECTION_RANGE,
          );
          if (postDetect && postDetect.length >= 2) {
            nextMonsters[i] = {
              id: monster.id,
              pos: moved.pos,
              dir: stepDir,
              kind: 'HUNTER',
              isAlerted: true,
              chaseTrail: postDetect.slice(1).map((p) => ({ x: p.x, y: p.y })),
            };
          } else {
            nextMonsters[i] = {
              id: monster.id,
              pos: moved.pos,
              dir: stepDir,
              kind: 'HUNTER',
            };
          }
        }
        continue;
      }

      // Обычный патрульный баг (`PATROL`):
      // - если ранее был заблокирован (`isStalled === true`) и проход вперёд открылся —
      //   в этот ход только снимает блокировку, а первый шаг делает на следующий ход;
      // - если впереди свободно и не был заблокирован — шагает вперёд;
      // - если впереди преграда, но сзади свободно — разворачивается на 180° (шаг со следующего хода);
      // - если заперт с обеих сторон — замирает (`isStalled: true`) без кружения на месте.
      const fVec = DIRECTION_VECTORS[monster.dir];
      const mTarget: GridPos = {
        x: monster.pos.x + fVec.x,
        y: monster.pos.y + fVec.y,
      };
      const canForward = canMonsterStepTo(monster.pos, mTarget, i, navCtx);

      if (canForward) {
        if (monster.isStalled) {
          nextMonsters[i] = {
            id: monster.id,
            pos: { x: monster.pos.x, y: monster.pos.y },
            dir: monster.dir,
          };
        } else {
          const moved = resolveMonsterMoveTarget(
            i,
            mTarget,
            navCtx.blockedExitPos ?? null,
          );
          nextMonsters[i] = {
            id: monster.id,
            pos: moved.pos,
            dir: monster.dir,
          };
        }
      } else {
        const backDir = oppositeDirection(monster.dir);
        const bVec = DIRECTION_VECTORS[backDir];
        const backTarget: GridPos = {
          x: monster.pos.x + bVec.x,
          y: monster.pos.y + bVec.y,
        };
        const canBackward = canMonsterStepTo(
          monster.pos,
          backTarget,
          i,
          navCtx,
        );

        if (canBackward) {
          nextMonsters[i] = {
            id: monster.id,
            pos: { x: monster.pos.x, y: monster.pos.y },
            dir: backDir,
          };
        } else if (monster.isStalled) {
          nextMonsters[i] = {
            id: monster.id,
            pos: { x: monster.pos.x, y: monster.pos.y },
            dir: monster.dir,
            isStalled: true,
          };
        } else {
          // Если впереди есть мостик с временным препятствием (барьер/ящик/пушка), а сзади
          // постоянный край/стена — сохраняем направление, чтобы баг не отворачивался в тупик.
          const forwardHasDynamicPassage =
            isInBounds(mTarget, state.width, state.height) &&
            hasTile(state.tiles, mTarget) &&
            hasEdge(state.edges, monster.pos, mTarget) &&
            !hasWallAt(state.walls, mTarget);
          const backwardHasPassage =
            isInBounds(backTarget, state.width, state.height) &&
            hasTile(state.tiles, backTarget) &&
            hasEdge(state.edges, monster.pos, backTarget) &&
            !hasWallAt(state.walls, backTarget);
          const stalledDir =
            forwardHasDynamicPassage && !backwardHasPassage
              ? monster.dir
              : backDir;
          nextMonsters[i] = {
            id: monster.id,
            pos: { x: monster.pos.x, y: monster.pos.y },
            dir: stalledDir,
            isStalled: true,
          };
        }
      }
    }

    if (hasMonsterAt(nextMonsters, nextPlayerPos)) {
      nextStatus = 'DEFEAT';
      nextDefeatReason = 'MONSTER_CAUGHT';
    } else {
      const cableDamaged = nextMonsters.some(
        (m) =>
          hasSurfaceCableAt(nextCablePath, m.pos) ||
          hasCableJackAt(nextCableJacks, m.pos) ||
          samePos(m.pos, state.spoolPos),
      );

      if (cableDamaged) {
        nextStatus = 'DEFEAT';
        nextDefeatReason = 'CABLE_CUT';
      }
    }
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

/**
 * Откатывает последнее действие игрока (`MOVE`, `PLACE_PORTAL`, `TOGGLE_SPOOL`),
 * включая выход из состояния `DEFEAT` или `VICTORY`, восстанавливая верхний снимок из `history`.
 */
export function undoGame(state: GameState): GameState {
  if (state.history.length === 0) {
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

/** Единая редьюсерная точка входа для всех игровых команд режима `PLAY`. */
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

