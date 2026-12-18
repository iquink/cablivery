import { CampaignLevelEntry, CampaignProgress } from '../types/game';

/** Статус доступности этапа в последовательной прогрессии кампании (в стиле GO). */
export type CampaignStageAccess =
  | 'COMPLETED'
  | 'CURRENT'
  | 'LOCKED_NEXT'
  | 'LOCKED';

/** Элемент видимого списка кампании: пройденные этапы, текущий активный и ровно один следующий закрытый. */
export interface CampaignVisibleStageItem {
  readonly stage: CampaignLevelEntry;
  readonly access: Exclude<CampaignStageAccess, 'LOCKED'>;
}

/** Сводка текущей границы открытых этапов кампании. */
export interface CampaignUnlockSummary {
  /** Индекс первого непройденного этапа или `-1`, если все этапы кампании завершены. */
  readonly frontierIndex: number;
  /** Текущий активный этап для прохождения (первый непройденный) или `null`, если пройдено всё. */
  readonly frontierStage: CampaignLevelEntry | null;
  /** Ровно один следующий закрытый этап (для блюр-карточки в списке) или `null`, если его нет. */
  readonly nextLockedStage: CampaignLevelEntry | null;
}

/**
 * Вычисляет текущую границу последовательной прогрессии кампании:
 * - `frontierStage` — первый ещё не пройденный этап (единственный открытый помимо уже пройденных);
 * - `nextLockedStage` — ровно один следующий непройденный этап после `frontierStage`,
 *   который показывается в списке размытой карточкой с текстом о разблокировке.
 */
export function getCampaignUnlockSummary(
  levels: readonly CampaignLevelEntry[],
  completedIds: ReadonlySet<string>,
): CampaignUnlockSummary {
  if (levels.length === 0) {
    return {
      frontierIndex: -1,
      frontierStage: null,
      nextLockedStage: null,
    };
  }

  const frontierIndex = levels.findIndex((item) => !completedIds.has(item.id));
  if (frontierIndex < 0) {
    return {
      frontierIndex: -1,
      frontierStage: null,
      nextLockedStage: null,
    };
  }

  const frontierStage = levels[frontierIndex];
  let nextLockedStage: CampaignLevelEntry | null = null;
  for (let i = frontierIndex + 1; i < levels.length; i += 1) {
    if (!completedIds.has(levels[i].id)) {
      nextLockedStage = levels[i];
      break;
    }
  }

  return {
    frontierIndex,
    frontierStage,
    nextLockedStage,
  };
}

/**
 * Проверяет, открыт ли этап кампании для выбора, предпросмотра и запуска:
 * доступ разрешён строго к уже пройденным этапам и к текущему активному этапу (`frontierStage`).
 */
export function isCampaignStageUnlocked(
  levels: readonly CampaignLevelEntry[],
  stageId: string | null | undefined,
  completedIds: ReadonlySet<string>,
): boolean {
  if (!stageId || levels.length === 0) {
    return false;
  }
  const exists = levels.some((item) => item.id === stageId);
  if (!exists) {
    return false;
  }
  if (completedIds.has(stageId)) {
    return true;
  }
  const { frontierStage } = getCampaignUnlockSummary(levels, completedIds);
  return frontierStage?.id === stageId;
}

/** Определяет статус доступности конкретного этапа кампании. */
export function getCampaignStageAccess(
  levels: readonly CampaignLevelEntry[],
  stageId: string,
  completedIds: ReadonlySet<string>,
): CampaignStageAccess {
  if (completedIds.has(stageId)) {
    return 'COMPLETED';
  }
  const { frontierStage, nextLockedStage } = getCampaignUnlockSummary(
    levels,
    completedIds,
  );
  if (frontierStage?.id === stageId) {
    return 'CURRENT';
  }
  if (nextLockedStage?.id === stageId) {
    return 'LOCKED_NEXT';
  }
  return 'LOCKED';
}

/**
 * Формирует список карточек для раздела «Кампания» в стиле GO:
 * рендерятся только уже пройденные этапы, текущий активный этап и ровно одна
 * следующая закрытая карточка (`LOCKED_NEXT`) с блюром. Все более дальние этапы скрыты.
 */
export function getVisibleCampaignStages(
  levels: readonly CampaignLevelEntry[],
  completedIds: ReadonlySet<string>,
): CampaignVisibleStageItem[] {
  const { frontierStage, nextLockedStage } = getCampaignUnlockSummary(
    levels,
    completedIds,
  );
  const result: CampaignVisibleStageItem[] = [];

  for (const stage of levels) {
    if (completedIds.has(stage.id)) {
      result.push({ stage, access: 'COMPLETED' });
    } else if (frontierStage?.id === stage.id) {
      result.push({ stage, access: 'CURRENT' });
    } else if (nextLockedStage?.id === stage.id) {
      result.push({ stage, access: 'LOCKED_NEXT' });
    }
  }

  return result;
}

/**
 * Определяет целевой этап кампании для кнопки «Продолжить / Начать» на стартовом экране.
 * Гарантирует, что даже при устаревшем/повреждённом `progress.currentLevelId`
 * никогда не будет выбран закрытый будущий этап.
 */
export function resolveTargetCampaignStage(
  levels: readonly CampaignLevelEntry[],
  progress: CampaignProgress,
): CampaignLevelEntry | null {
  if (levels.length === 0) {
    return null;
  }

  const completedSet = new Set(progress.completedLevelIds);
  const { frontierStage } = getCampaignUnlockSummary(levels, completedSet);
  if (frontierStage) {
    return frontierStage;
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
