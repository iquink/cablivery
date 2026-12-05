import AsyncStorage from '@react-native-async-storage/async-storage';
import { LevelData, StoredLevel } from '../types/game';
import {
  cloneLevelData,
  createBlankLevel,
  createStarterLevel,
} from '../core/engine';

export const LEVELS_STORAGE_KEY = '@swiss_puzzle_levels';

export interface SaveLevelInput {
  readonly id?: string;
  readonly title?: string;
  readonly createdAt?: number;
  readonly updatedAt?: number;
  readonly data: LevelData;
}

let storageQueue: Promise<unknown> = Promise.resolve();

function runSerialized<T>(operation: () => Promise<T>): Promise<T> {
  const next = storageQueue.then(operation, operation);
  storageQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function generateLevelId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `lvl-${Date.now().toString(36)}-${rand}`;
}

function computeNextDefaultTitle(existing: readonly StoredLevel[]): string {
  let maxNum = existing.length;
  for (const item of existing) {
    const match = item.title.match(/^Level\s*#(\d+)$/i);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `Level #${maxNum + 1}`;
}

async function readRawLevels(): Promise<StoredLevel[] | null> {
  const raw = await AsyncStorage.getItem(LEVELS_STORAGE_KEY);
  if (raw === null) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (item): item is StoredLevel =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof (item as StoredLevel).id === 'string' &&
              typeof (item as StoredLevel).title === 'string' &&
              typeof (item as StoredLevel).data === 'object' &&
              (item as StoredLevel).data !== null,
          ),
      )
      .map((item) => {
        // Автоматическая миграция встроенного стартового уровня из прошлых итераций
        if (
          item.id === 'starter-level-1' &&
          item.data.portalGunPos === undefined
        ) {
          const defaultGunSpot = { x: 1, y: 3 };
          const hasSpotTile = item.data.tiles.some(
            (t) => t.x === defaultGunSpot.x && t.y === defaultGunSpot.y,
          );
          const spotBusy =
            (item.data.playerStart?.x === defaultGunSpot.x &&
              item.data.playerStart?.y === defaultGunSpot.y) ||
            (item.data.exitPos?.x === defaultGunSpot.x &&
              item.data.exitPos?.y === defaultGunSpot.y) ||
            item.data.boxes.some(
              (b) => b.pos.x === defaultGunSpot.x && b.pos.y === defaultGunSpot.y,
            ) ||
            item.data.monsters.some(
              (m) => m.pos.x === defaultGunSpot.x && m.pos.y === defaultGunSpot.y,
            ) ||
            (item.data.repeaters ?? []).some(
              (r) => r.x === defaultGunSpot.x && r.y === defaultGunSpot.y,
            );
          if (hasSpotTile && !spotBusy) {
            return {
              ...item,
              data: {
                ...item.data,
                portalGunPos: defaultGunSpot,
              },
            };
          }
        }
        return item;
      });
  } catch {
    return [];
  }
}

async function writeRawLevels(levels: readonly StoredLevel[]): Promise<void> {
  await AsyncStorage.setItem(LEVELS_STORAGE_KEY, JSON.stringify(levels));
}

/**
 * Возвращает список всех сохранённых уровней пользователя.
 * При самом первом запуске приложения инициализирует хранилище встроенным стартовым уровнем.
 */
export async function getAllLevels(): Promise<StoredLevel[]> {
  return runSerialized(async () => {
    const existing = await readRawLevels();
    if (existing !== null && existing.length > 0) {
      return existing;
    }

    if (existing === null) {
      const now = Date.now();
      const starter: StoredLevel = {
        id: 'starter-level-1',
        title: 'Level #1',
        createdAt: now,
        updatedAt: now,
        data: createStarterLevel(),
      };
      await writeRawLevels([starter]);
      return [starter];
    }

    return existing;
  });
}

/**
 * Сохраняет новый или обновляет существующий уровень в локальном хранилище.
 */
export async function saveLevel(input: SaveLevelInput): Promise<StoredLevel> {
  return runSerialized(async () => {
    const current = (await readRawLevels()) ?? [];
    const now = Date.now();
    const existingIndex = input.id
      ? current.findIndex((item) => item.id === input.id)
      : -1;

    if (existingIndex >= 0) {
      const prev = current[existingIndex];
      const nextTitle =
        input.title && input.title.trim().length > 0
          ? input.title.trim()
          : prev.title;
      const updated: StoredLevel = {
        id: prev.id,
        title: nextTitle,
        createdAt: prev.createdAt,
        updatedAt: now,
        data: cloneLevelData(input.data),
      };
      const nextList = [...current];
      nextList[existingIndex] = updated;
      await writeRawLevels(nextList);
      return updated;
    }

    const assignedTitle =
      input.title && input.title.trim().length > 0
        ? input.title.trim()
        : computeNextDefaultTitle(current);

    const created: StoredLevel = {
      id: input.id ?? generateLevelId(),
      title: assignedTitle,
      createdAt: input.createdAt ?? now,
      updatedAt: now,
      data: cloneLevelData(input.data),
    };

    const nextList = [created, ...current];
    await writeRawLevels(nextList);
    return created;
  });
}

/**
 * Удаляет уровень по id и возвращает обновлённый список.
 */
export async function deleteLevel(id: string): Promise<StoredLevel[]> {
  return runSerialized(async () => {
    const current = (await readRawLevels()) ?? [];
    const filtered = current.filter((item) => item.id !== id);
    await writeRawLevels(filtered);
    return filtered;
  });
}

/**
 * Дублирует существующий уровень по id с глубоким клонированием сетки и сущностей.
 */
export async function duplicateLevel(id: string): Promise<StoredLevel | null> {
  return runSerialized(async () => {
    const current = (await readRawLevels()) ?? [];
    const source = current.find((item) => item.id === id);
    if (!source) {
      return null;
    }

    const now = Date.now();
    const copy: StoredLevel = {
      id: generateLevelId(),
      title: `${source.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
      data: cloneLevelData(source.data),
    };

    const sourceIndex = current.findIndex((item) => item.id === id);
    const nextList = [...current];
    nextList.splice(sourceIndex + 1, 0, copy);
    await writeRawLevels(nextList);
    return copy;
  });
}

/**
 * Создаёт и сохраняет новый пустой уровень для редактора ("+ Новый уровень").
 */
export async function createNewBlankStoredLevel(
  width = 6,
  height = 6,
): Promise<StoredLevel> {
  return saveLevel({
    data: createBlankLevel(width, height),
  });
}

