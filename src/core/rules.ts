import {
  BarrierEdge,
  CableSegment,
  CrateEntity,
  EdgeKey,
  EdgeState,
  GameState,
  GridPos,
  LevelData,
  LevelValidationResult,
  MonsterEntity,
  PortalColor,
  PressurePlate,
  RepeaterNode,
  SignalChannel,
} from '../types/game';
import {
  ALL_DIRECTIONS,
  DIRECTION_VECTORS,
  areOrthogonalNeighbors,
  isInBounds,
  makeEdgeKey,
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
 * Сигнальный канал активен по логике «И» (AND):
 * на уровне должна быть хотя бы одна кнопка этого канала, и ВСЕ кнопки канала должны быть зажаты.
 * Это позволяет собирать головоломки, где одну кнопку держит ящик, а вторую — сам игрок.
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
  return channelPlates.every((p) =>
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
 * 2) поверх этого мостика уже проложен сегмент оптоволоконного кабеля — проложенный кабель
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
  return { valid: true };
}

// ============================================================================
// Трассировка лучей портальной пушки
// ============================================================================

/**
 * Проверяет, свободна ли клетка для приземления толкаемого деревянного ящика
 * (или выхода ящика из портала). Нажимная кнопка (`PressurePlate`) и розетка-репитер
 * (`RepeaterNode`) ящику НЕ мешают; проложенный кабель и сброшенная катушка — блокируют.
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
): boolean {
  return (
    hasWallAt(walls, pos) ||
    crates.some((c) => c.id !== ignoreCrateId && samePos(c.pos, pos)) ||
    hasMonsterAt(monsters, pos) ||
    hasSurfaceCableAt(cablePath, pos) ||
    samePos(spoolPos, pos) ||
    samePos(portalGunPos, pos)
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
 *   терминала `EXIT`, репитера, стойки, лежащей пушки, катушки, кабеля, муфты или другого портала.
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

