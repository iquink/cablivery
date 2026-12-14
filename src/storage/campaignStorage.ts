import AsyncStorage from '@react-native-async-storage/async-storage';
import { CAMPAIGN_LEVELS, CampaignLevelEntry } from '../core';

/** Ключ хранения прогресса сюжетной кампании в `AsyncStorage`. */
export const CAMPAIGN_PROGRESS_STORAGE_KEY = '@cablivery_campaign_progress';

export interface CampaignProgress {
  readonly completedLevelIds: readonly string[];
  readonly currentLevelId: string | null;
  /**
   * Флаг активного повторного прохождения после 100% завершения кампании («Пройти заново»):
   * пока он `true`, стартовый экран показывает актуальный этап повторного прохождения
   * (`01 → 02 → ... → 13`) и кнопку «Продолжить», пока финальный этап не будет пройден вновь.
   */
  readonly replayInProgress?: boolean;
}

let campaignQueue: Promise<unknown> = Promise.resolve();

function runCampaignSerialized<T>(op: () => Promise<T>): Promise<T> {
  const next = campaignQueue.then(op, op);
  campaignQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

async function readRawProgress(): Promise<CampaignProgress> {
  try {
    const raw = await AsyncStorage.getItem(CAMPAIGN_PROGRESS_STORAGE_KEY);
    if (!raw) {
      return { completedLevelIds: [], currentLevelId: null };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { completedLevelIds: [], currentLevelId: null };
    }
    const obj = parsed as Record<string, unknown>;
    const completed = Array.isArray(obj.completedLevelIds)
      ? Array.from(
          new Set(
            obj.completedLevelIds.filter(
              (id): id is string => typeof id === 'string' && id.length > 0,
            ),
          ),
        )
      : [];
    const currentLevelId =
      typeof obj.currentLevelId === 'string' && obj.currentLevelId.length > 0
        ? obj.currentLevelId
        : null;
    const replayInProgress = obj.replayInProgress === true;
    return {
      completedLevelIds: completed,
      currentLevelId,
      replayInProgress,
    };
  } catch {
    return { completedLevelIds: [], currentLevelId: null, replayInProgress: false };
  }
}

async function writeRawProgress(progress: CampaignProgress): Promise<void> {
  await AsyncStorage.setItem(
    CAMPAIGN_PROGRESS_STORAGE_KEY,
    JSON.stringify(progress),
  );
}

/** Читает сохранённый прогресс кампании из `AsyncStorage`. */
export async function loadCampaignProgress(): Promise<CampaignProgress> {
  return runCampaignSerialized(() => readRawProgress());
}

/** Сохраняет выбранный текущий уровень кампании для быстрого продолжения со стартового экрана. */
export async function saveCurrentCampaignLevel(
  levelId: string,
): Promise<CampaignProgress> {
  return runCampaignSerialized(async () => {
    const current = await readRawProgress();
    const updated: CampaignProgress = {
      ...current,
      currentLevelId: levelId,
    };
    await writeRawProgress(updated);
    return updated;
  });
}

/**
 * Запускает повторное прохождение кампании с первого этапа:
 * сохраняет ранее пройденные `completedLevelIds`, переводит указатель `currentLevelId`
 * на первый этап и включает `replayInProgress`, чтобы стартовый экран отслеживал текущий прогресс.
 */
export async function startCampaignReplay(
  firstStageId: string,
): Promise<CampaignProgress> {
  return runCampaignSerialized(async () => {
    const current = await readRawProgress();
    const updated: CampaignProgress = {
      ...current,
      currentLevelId: firstStageId,
      replayInProgress: true,
    };
    await writeRawProgress(updated);
    return updated;
  });
}

/**
 * Помечает этап кампании пройденным и переводит указатель `currentLevelId`
 * на следующий этап (если он существует). Прохождение финального этапа (`nextStageId === null`)
 * завершает активное повторное прохождение (`replayInProgress: false`).
 */
export async function markCampaignStageCompleted(
  completedId: string,
  nextStageId: string | null,
): Promise<CampaignProgress> {
  return runCampaignSerialized(async () => {
    const current = await readRawProgress();
    const completedSet = new Set(current.completedLevelIds);
    completedSet.add(completedId);

    const updated: CampaignProgress = {
      completedLevelIds: Array.from(completedSet),
      currentLevelId: nextStageId ?? completedId,
      replayInProgress:
        nextStageId === null ? false : Boolean(current.replayInProgress),
    };
    await writeRawProgress(updated);
    return updated;
  });
}

/**
 * Определяет этап кампании для кнопки «Продолжить / Начать» на стартовом экране.
 * Возвращает `null`, если массив уровней кампании пуст.
 */
export function resolveTargetCampaignStage(
  levels: readonly CampaignLevelEntry[],
  progress: CampaignProgress,
): CampaignLevelEntry | null {
  if (levels.length === 0) {
    return null;
  }

  const completedSet = new Set(progress.completedLevelIds);

  if (progress.currentLevelId) {
    const matchingCurrent = levels.find(
      (item) => item.id === progress.currentLevelId,
    );
    if (matchingCurrent && !completedSet.has(matchingCurrent.id)) {
      return matchingCurrent;
    }
  }

  const firstUncompleted = levels.find((item) => !completedSet.has(item.id));
  if (firstUncompleted) {
    return firstUncompleted;
  }

  if (progress.currentLevelId) {
    const matchingLast = levels.find(
      (item) => item.id === progress.currentLevelId,
    );
    if (matchingLast) {
      return matchingLast;
    }
  }

  return levels[0];
}

/** Возвращает следующий по порядку этап кампании после `currentId` или `null` на финальном этапе. */
export function getNextCampaignStage(
  levels: readonly CampaignLevelEntry[],
  currentId: string | null,
): CampaignLevelEntry | null {
  if (!currentId || levels.length === 0) {
    return null;
  }
  const idx = levels.findIndex((item) => item.id === currentId);
  if (idx < 0 || idx + 1 >= levels.length) {
    return null;
  }
  return levels[idx + 1];
}
