import AsyncStorage from '@react-native-async-storage/async-storage';
import { LevelData, StoredLevel } from '../types/game';
import {
  cloneLevelData,
  createBlankLevel,
  createStarterLevel,
  sanitizeLevelData,
} from '../core';

/** Ключ локальной коллекции уровней в `AsyncStorage`. */
export const LEVELS_STORAGE_KEY = '@cablivery_levels';

export interface SaveLevelInput {
  readonly id?: string;
  readonly title?: string;
  readonly defaultTitleBuilder?: (nextIndex: number) => string;
  readonly createdAt?: number;
  readonly updatedAt?: number;
  /** Сохраняет прежний флаг `verifiedForPublish` (используется только при переименовании без правок поля). */
  readonly preserveVerification?: boolean;
  readonly data: LevelData;
}

/**
 * Последовательная очередь операций чтения-модификации-записи `AsyncStorage`.
 *
 * Зачем она нужна: все уровни хранятся единым JSON-массивом по ключу `@cablivery_levels`.
 * В режиме `EDIT` отложенное автосохранение может пересечься с переключением в `PLAY`,
 * переименованием или созданием нового уровня. Прогон каждой транзакции через `storageQueue`
 * исключает гонку вида `read A -> read B -> write A -> write B` и потерю правок.
 */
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

function computeNextDefaultTitle(
  existing: readonly StoredLevel[],
  defaultTitleBuilder?: (nextIndex: number) => string,
): string {
  let maxNum = existing.length;
  for (const item of existing) {
    const match = item.title.match(/^(?:Level|Уровень)\s*#(\d+)$/i);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  const nextIndex = maxNum + 1;
  return defaultTitleBuilder
    ? defaultTitleBuilder(nextIndex)
    : `Cablivery #${nextIndex}`;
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

    const isRawStoredLevel = (
      item: unknown,
    ): item is {
      readonly id: string;
      readonly title: string;
      readonly createdAt?: unknown;
      readonly updatedAt?: unknown;
      readonly verifiedForPublish?: unknown;
      readonly data: Partial<LevelData>;
    } => {
      if (!item || typeof item !== 'object') return false;
      const rec = item as Record<string, unknown>;
      return (
        typeof rec.id === 'string' &&
        typeof rec.title === 'string' &&
        typeof rec.data === 'object' &&
        rec.data !== null
      );
    };

    return parsed.filter(isRawStoredLevel).map((item) => ({
      id: item.id,
      title: item.title,
      createdAt: Number(item.createdAt) || Date.now(),
      updatedAt: Number(item.updatedAt) || Date.now(),
      verifiedForPublish: Boolean(item.verifiedForPublish),
      data: sanitizeLevelData(item.data),
    }));
  } catch {
    return [];
  }
}

async function writeRawLevels(levels: readonly StoredLevel[]): Promise<void> {
  await AsyncStorage.setItem(LEVELS_STORAGE_KEY, JSON.stringify(levels));
}

/**
 * Возвращает список всех локальных уровней пользователя.
 * При первом запуске (когда ключ в `AsyncStorage` отсутствует) создаёт стартовый демо-уровень.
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
        title: 'Cablivery #1',
        createdAt: now,
        updatedAt: now,
        verifiedForPublish: false,
        data: createStarterLevel(),
      };
      await writeRawLevels([starter]);
      return [starter];
    }

    return existing;
  });
}

/** Сохраняет новый или обновляет существующий уровень в локальном хранилище. */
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
        // Любое сохранение изменённой геометрии сбрасывает верификацию до новой победы в PLAY
        verifiedForPublish: input.preserveVerification
          ? Boolean(prev.verifiedForPublish)
          : false,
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
        : computeNextDefaultTitle(current, input.defaultTitleBuilder);

    const created: StoredLevel = {
      id: input.id ?? generateLevelId(),
      title: assignedTitle,
      createdAt: input.createdAt ?? now,
      updatedAt: now,
      verifiedForPublish: false,
      data: cloneLevelData(input.data),
    };

    const nextList = [created, ...current];
    await writeRawLevels(nextList);
    return created;
  });
}

/** Отмечает сохранённый уровень как пройденный до победы (`VICTORY`) после последнего сохранения. */
export async function markLevelVerifiedForPublish(
  id: string,
): Promise<StoredLevel[]> {
  return runSerialized(async () => {
    const current = (await readRawLevels()) ?? [];
    const idx = current.findIndex((item) => item.id === id);
    if (idx < 0 || current[idx].verifiedForPublish) {
      return current;
    }
    const nextList = [...current];
    nextList[idx] = {
      ...current[idx],
      verifiedForPublish: true,
    };
    await writeRawLevels(nextList);
    return nextList;
  });
}

/** Удаляет уровень по `id` и возвращает актуальный список оставшихся уровней. */
export async function deleteLevel(id: string): Promise<StoredLevel[]> {
  return runSerialized(async () => {
    const current = (await readRawLevels()) ?? [];
    const filtered = current.filter((item) => item.id !== id);
    await writeRawLevels(filtered);
    return filtered;
  });
}

/** Создаёт копию уровня сразу после оригинала с независимым глубоким клоном данных. */
export async function duplicateLevel(
  id: string,
  copyTitleBuilder?: (originalTitle: string) => string,
): Promise<StoredLevel | null> {
  return runSerialized(async () => {
    const current = (await readRawLevels()) ?? [];
    const sourceIndex = current.findIndex((item) => item.id === id);
    if (sourceIndex < 0) {
      return null;
    }

    const source = current[sourceIndex];
    const now = Date.now();
    const copy: StoredLevel = {
      id: generateLevelId(),
      title: copyTitleBuilder
        ? copyTitleBuilder(source.title)
        : `${source.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
      verifiedForPublish: false,
      data: cloneLevelData(source.data),
    };

    const nextList = [...current];
    nextList.splice(sourceIndex + 1, 0, copy);
    await writeRawLevels(nextList);
    return copy;
  });
}

/** Создаёт и сохраняет новый пустой уровень заданного размера для конструктора `EDIT`. */
export async function createNewBlankStoredLevel(
  width = 6,
  height = 6,
  defaultTitleBuilder?: (nextIndex: number) => string,
): Promise<StoredLevel> {
  return saveLevel({
    defaultTitleBuilder,
    data: createBlankLevel(width, height),
  });
}
