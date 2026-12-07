import AsyncStorage from '@react-native-async-storage/async-storage';
import { DIRECTION_VECTORS, samePos } from '../core';
import { GameSnapshot, GameState } from '../types/game';

/** Ключ хранения накопительных локальных счётчиков достижений в `AsyncStorage`. */
export const ACHIEVEMENTS_STATS_STORAGE_KEY = '@cablivery_achievements_stats';

export type TeleportedEntityKind = 'CRATE' | 'MONSTER';

export interface AchievementStats {
  /** Число побед на уровнях с Туннельной пушкой на поле без единого выстрела порталом. */
  readonly noTunnelGunWins: number;
  /** Число побед с укладыванием в заданный лимит длины кабеля (`maxCableLength`). */
  readonly withinCableLimitWins: number;
  /** Общее количество перемещений деревянных ящиков и монстров-багов через порталы. */
  readonly portalEntityTeleports: number;
  /** В том числе перемещений деревянных ящиков через порталы. */
  readonly portalCrateTeleports: number;
  /** В том числе перемещений монстров-багов через порталы. */
  readonly portalMonsterTeleports: number;
}

export const EMPTY_ACHIEVEMENT_STATS: AchievementStats = {
  noTunnelGunWins: 0,
  withinCableLimitWins: 0,
  portalEntityTeleports: 0,
  portalCrateTeleports: 0,
  portalMonsterTeleports: 0,
};

export interface VictoryAchievementEval {
  readonly wonWithoutTunnelGun: boolean;
  readonly wonWithinCableLimit: boolean;
}

let achievementsQueue: Promise<unknown> = Promise.resolve();

function runAchievementsSerialized<T>(op: () => Promise<T>): Promise<T> {
  const next = achievementsQueue.then(op, op);
  achievementsQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function toSafeCounter(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.floor(num);
}

async function readRawAchievementStats(): Promise<AchievementStats> {
  try {
    const raw = await AsyncStorage.getItem(ACHIEVEMENTS_STATS_STORAGE_KEY);
    if (!raw) {
      return EMPTY_ACHIEVEMENT_STATS;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return EMPTY_ACHIEVEMENT_STATS;
    }
    const obj = parsed as Record<string, unknown>;
    const portalCrateTeleports = toSafeCounter(obj.portalCrateTeleports);
    const portalMonsterTeleports = toSafeCounter(obj.portalMonsterTeleports);
    const rawTotalTeleports = toSafeCounter(obj.portalEntityTeleports);
    const portalEntityTeleports = Math.max(
      rawTotalTeleports,
      portalCrateTeleports + portalMonsterTeleports,
    );

    return {
      noTunnelGunWins: toSafeCounter(obj.noTunnelGunWins),
      withinCableLimitWins: toSafeCounter(obj.withinCableLimitWins),
      portalEntityTeleports,
      portalCrateTeleports,
      portalMonsterTeleports,
    };
  } catch {
    return EMPTY_ACHIEVEMENT_STATS;
  }
}

async function writeRawAchievementStats(
  stats: AchievementStats,
): Promise<void> {
  await AsyncStorage.setItem(
    ACHIEVEMENTS_STATS_STORAGE_KEY,
    JSON.stringify(stats),
  );
}

/**
 * Чистый детектор телепортации неигровой сущности (деревянного ящика или монстра-бага)
 * на одном шаге `movePlayer(prev, dir) -> next`.
 *
 * Почему проверяется схлопывание пары `prev.portals -> next.portals` и точные координаты входа/выхода:
 * одноразовая пара порталов закрывается ровно при одном переносе за ход (в порядке Ящик -> Игрок -> Монстр),
 * а монстр-баг в фазе 3 не перезаписывает `lastEvent`, поэтому геометрическая сверка вектора шага
 * надёжно ловит телепортацию бага без вмешательства в детерминированное ядро `turnEngine`.
 */
export function detectStepEntityPortalTeleport(
  prev: GameSnapshot,
  next: GameSnapshot,
): TeleportedEntityKind | null {
  if (prev === next) {
    return null;
  }
  const orange = prev.portals.orange;
  const blue = prev.portals.blue;
  if (!orange || !blue) {
    return null;
  }
  if (next.portals.orange !== null || next.portals.blue !== null) {
    return null;
  }

  if (next.lastEvent === 'TELEPORTED_CRATE') {
    return 'CRATE';
  }

  const crateExitedPortal = next.crates.some((nc) => {
    const pc = prev.crates.find((c) => c.id === nc.id);
    if (!pc || samePos(pc.pos, nc.pos)) {
      return false;
    }
    return samePos(nc.pos, orange) || samePos(nc.pos, blue);
  });
  if (crateExitedPortal) {
    return 'CRATE';
  }

  if (next.lastEvent === 'TELEPORTED_PLAYER') {
    return null;
  }

  const monsterExitedPortal = next.monsters.some((nm) => {
    const pm = prev.monsters.find((m) => m.id === nm.id);
    if (!pm) {
      return false;
    }
    const vec = DIRECTION_VECTORS[pm.dir];
    const expectedStep = { x: pm.pos.x + vec.x, y: pm.pos.y + vec.y };
    const enteredOrange = samePos(expectedStep, orange) && samePos(nm.pos, blue);
    const enteredBlue = samePos(expectedStep, blue) && samePos(nm.pos, orange);
    return (enteredOrange || enteredBlue) && nm.dir === pm.dir;
  });

  return monsterExitedPortal ? 'MONSTER' : null;
}

/**
 * Оценивает условия победных достижений по финальному состоянию раунда (`status === 'VICTORY'`).
 *
 * Проверяет только актуальную ветку `state.history` (отменённые через `Undo` выстрелы порталами
 * из стека уже удалены и не штрафуют прохождение без `Tunnel Gun`).
 */
export function evaluateVictoryAchievements(
  state: GameState,
): VictoryAchievementEval {
  if (state.status !== 'VICTORY') {
    return {
      wonWithoutTunnelGun: false,
      wonWithinCableLimit: false,
    };
  }

  const initialPortalGunPos =
    state.history.length > 0
      ? state.history[0].portalGunPos
      : state.portalGunPos;
  const levelHadTunnelGun = initialPortalGunPos !== null;

  const usedTunnelGun =
    state.portals.orange !== null ||
    state.portals.blue !== null ||
    state.cableJacks.length > 0 ||
    state.history.some(
      (snap) =>
        snap.lastEvent === 'PORTAL_PLACED' ||
        snap.portals.orange !== null ||
        snap.portals.blue !== null ||
        snap.cableJacks.length > 0,
    );

  const wonWithoutTunnelGun = levelHadTunnelGun && !usedTunnelGun;
  const wonWithinCableLimit =
    typeof state.maxCableLength === 'number' &&
    state.maxCableLength > 0 &&
    state.cableLength <= state.maxCableLength;

  return {
    wonWithoutTunnelGun,
    wonWithinCableLimit,
  };
}

/** Читает накопленные локальные счётчики достижений из `AsyncStorage`. */
export async function loadAchievementStats(): Promise<AchievementStats> {
  return runAchievementsSerialized(() => readRawAchievementStats());
}

/** Увеличивает счётчик перемещений ящиков или монстров-багов через порталы. */
export async function recordEntityPortalTeleport(
  kind: TeleportedEntityKind,
): Promise<AchievementStats> {
  return runAchievementsSerialized(async () => {
    const current = await readRawAchievementStats();
    const portalCrateTeleports =
      current.portalCrateTeleports + (kind === 'CRATE' ? 1 : 0);
    const portalMonsterTeleports =
      current.portalMonsterTeleports + (kind === 'MONSTER' ? 1 : 0);
    const updated: AchievementStats = {
      ...current,
      portalCrateTeleports,
      portalMonsterTeleports,
      portalEntityTeleports: current.portalEntityTeleports + 1,
    };
    await writeRawAchievementStats(updated);
    return updated;
  });
}

/** Фиксирует победные счётчики (прохождение без `Tunnel Gun` и укладывание в `maxCableLength`). */
export async function recordVictoryAchievementStats(
  flags: VictoryAchievementEval,
): Promise<AchievementStats> {
  return runAchievementsSerialized(async () => {
    const current = await readRawAchievementStats();
    if (!flags.wonWithoutTunnelGun && !flags.wonWithinCableLimit) {
      return current;
    }
    const updated: AchievementStats = {
      ...current,
      noTunnelGunWins:
        current.noTunnelGunWins + (flags.wonWithoutTunnelGun ? 1 : 0),
      withinCableLimitWins:
        current.withinCableLimitWins + (flags.wonWithinCableLimit ? 1 : 0),
    };
    await writeRawAchievementStats(updated);
    return updated;
  });
}
