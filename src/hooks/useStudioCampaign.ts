import { MutableRefObject, useCallback, useEffect, useMemo, useState } from 'react';
import {
  CampaignLevelEntry,
  CampaignProgress,
  GameState,
  LevelData,
  LevelSource,
  StudioMode,
} from '../types/game';
import {
  CAMPAIGN_LEVELS,
  cloneLevelData,
  getNextCampaignStage,
  isCampaignStageUnlocked,
  resolveTargetCampaignStage,
} from '../core';
import {
  markCampaignStageCompleted,
  saveCurrentCampaignLevel,
  startCampaignReplay,
} from '../storage/campaignStorage';
import {
  AchievementStats,
  EMPTY_ACHIEVEMENT_STATS,
  detectStepEntityPortalTeleport,
  evaluateVictoryAchievements,
  recordEntityPortalTeleport,
  recordVictoryAchievementStats,
} from '../storage/achievementsStorage';
import { Translations } from '../i18n';

export const CAMPAIGN_SESSION_PREFIX = 'campaign:';

export interface UseStudioCampaignParams {
  readonly mode: StudioMode;
  readonly gameState: GameState;
  readonly levelSource: LevelSource;
  readonly playRoundSeqRef: MutableRefObject<number>;
  readonly roundVictoryRecordedRef: MutableRefObject<boolean>;
  readonly recordedTeleportStepsRef: MutableRefObject<Set<string>>;
  readonly tRef: MutableRefObject<Translations>;
  readonly flushPendingSave: () => Promise<void>;
  readonly onActivateCampaignStage: (
    sessionId: string,
    title: string,
    clonedLevel: LevelData,
  ) => void;
  readonly onOpenCampaignModal: () => void;
}

/**
 * Подсистема сюжетной кампании и тактических достижений Cablivery:
 * - хранит прогресс прохождения 28 этапов, режим повторного прохождения и статистику достижений;
 * - автоматически фиксирует победу на этапе, телепортации ящиков/багов через порталы
 *   и условия победных достижений без дублирования на откатах `Undo`.
 */
export function useStudioCampaign({
  mode,
  gameState,
  levelSource,
  playRoundSeqRef,
  roundVictoryRecordedRef,
  recordedTeleportStepsRef,
  tRef,
  flushPendingSave,
  onActivateCampaignStage,
  onOpenCampaignModal,
}: UseStudioCampaignParams) {
  const [campaignProgress, setCampaignProgress] = useState<CampaignProgress>({
    completedLevelIds: [],
    currentLevelId: CAMPAIGN_LEVELS[0]?.id ?? null,
    replayInProgress: false,
  });
  const [activeCampaignStageId, setActiveCampaignStageId] = useState<
    string | null
  >(null);
  const [achievementStats, setAchievementStats] = useState<AchievementStats>(
    EMPTY_ACHIEVEMENT_STATS,
  );

  const activeCampaignStage = useMemo(
    () =>
      levelSource === 'campaign' && activeCampaignStageId
        ? CAMPAIGN_LEVELS.find((item) => item.id === activeCampaignStageId) ??
          null
        : null,
    [levelSource, activeCampaignStageId],
  );

  const completedCampaignIds = useMemo(
    () => new Set(campaignProgress.completedLevelIds),
    [campaignProgress.completedLevelIds],
  );

  // Множество пройденных этапов с учётом только что завершённой победы текущего раунда
  // (нужно для мгновенного перехода по кнопке «Следующий уровень» до завершения асинхронной записи).
  const effectiveCompletedCampaignIds = useMemo(() => {
    const merged = new Set(campaignProgress.completedLevelIds);
    if (
      mode === 'PLAY' &&
      gameState.status === 'VICTORY' &&
      levelSource === 'campaign' &&
      activeCampaignStageId
    ) {
      merged.add(activeCampaignStageId);
    }
    return merged;
  }, [
    campaignProgress.completedLevelIds,
    mode,
    gameState.status,
    levelSource,
    activeCampaignStageId,
  ]);

  const nextCampaignStage = useMemo(
    () =>
      levelSource === 'campaign'
        ? getNextCampaignStage(CAMPAIGN_LEVELS, activeCampaignStageId)
        : null,
    [levelSource, activeCampaignStageId],
  );

  // Автоматическое сохранение прогресса кампании при победе на этапе
  useEffect(() => {
    if (
      mode !== 'PLAY' ||
      gameState.status !== 'VICTORY' ||
      levelSource !== 'campaign' ||
      !activeCampaignStageId
    ) {
      return;
    }

    const stageId = activeCampaignStageId;
    const nextId =
      getNextCampaignStage(CAMPAIGN_LEVELS, stageId)?.id ?? null;
    const nextReplayFlag =
      nextId === null ? false : Boolean(campaignProgress.replayInProgress);

    if (
      completedCampaignIds.has(stageId) &&
      campaignProgress.currentLevelId === (nextId ?? stageId) &&
      Boolean(campaignProgress.replayInProgress) === nextReplayFlag
    ) {
      return;
    }

    setCampaignProgress((prev) => {
      const merged = new Set(prev.completedLevelIds);
      merged.add(stageId);
      return {
        completedLevelIds: Array.from(merged),
        currentLevelId: nextId ?? stageId,
        replayInProgress:
          nextId === null ? false : Boolean(prev.replayInProgress),
      };
    });
    void markCampaignStageCompleted(stageId, nextId);
  }, [
    mode,
    gameState.status,
    levelSource,
    activeCampaignStageId,
    completedCampaignIds,
    campaignProgress.currentLevelId,
    campaignProgress.replayInProgress,
  ]);

  // Фиксация локальных тактических счётчиков достижений (телепортации ящиков/багов и победные условия)
  useEffect(() => {
    if (mode !== 'PLAY') {
      return;
    }

    const roundId = playRoundSeqRef.current;
    for (let i = 0; i < gameState.history.length; i += 1) {
      const prevSnap = gameState.history[i];
      const nextSnap =
        i + 1 < gameState.history.length ? gameState.history[i + 1] : gameState;
      if (nextSnap.turnCount <= prevSnap.turnCount) {
        continue;
      }
      const stepKey = `${roundId}:${nextSnap.turnCount}`;
      if (recordedTeleportStepsRef.current.has(stepKey)) {
        continue;
      }
      const teleportedKind = detectStepEntityPortalTeleport(prevSnap, nextSnap);
      if (teleportedKind) {
        recordedTeleportStepsRef.current.add(stepKey);
        setAchievementStats((cur) => ({
          ...cur,
          portalCrateTeleports:
            cur.portalCrateTeleports + (teleportedKind === 'CRATE' ? 1 : 0),
          portalMonsterTeleports:
            cur.portalMonsterTeleports + (teleportedKind === 'MONSTER' ? 1 : 0),
          portalEntityTeleports: cur.portalEntityTeleports + 1,
        }));
        void recordEntityPortalTeleport(teleportedKind);
      }
    }

    if (gameState.status === 'VICTORY' && !roundVictoryRecordedRef.current) {
      roundVictoryRecordedRef.current = true;
      const evalResult = evaluateVictoryAchievements(gameState);
      if (evalResult.wonWithoutTunnelGun || evalResult.wonWithinCableLimit) {
        setAchievementStats((cur) => ({
          ...cur,
          noTunnelGunWins:
            cur.noTunnelGunWins + (evalResult.wonWithoutTunnelGun ? 1 : 0),
          withinCableLimitWins:
            cur.withinCableLimitWins + (evalResult.wonWithinCableLimit ? 1 : 0),
        }));
        void recordVictoryAchievementStats(evalResult);
      }
    }
  }, [
    mode,
    gameState,
    playRoundSeqRef,
    roundVictoryRecordedRef,
    recordedTeleportStepsRef,
  ]);

  const launchCampaignStage = useCallback(
    async (
      stage: CampaignLevelEntry,
      options?: { readonly startReplay?: boolean },
    ): Promise<boolean> => {
      // Серверная/логическая защита последовательной прогрессии:
      // открыть можно только уже пройденный этап или текущий активный этап границы.
      if (
        !isCampaignStageUnlocked(
          CAMPAIGN_LEVELS,
          stage.id,
          effectiveCompletedCampaignIds,
        )
      ) {
        return false;
      }

      await flushPendingSave();
      const cloned = cloneLevelData(stage.data);
      const stageTitle = tRef.current.campaignModal.stageTitles[stage.id];

      setActiveCampaignStageId(stage.id);
      onActivateCampaignStage(
        `${CAMPAIGN_SESSION_PREFIX}${stage.id}`,
        stageTitle,
        cloned,
      );

      if (options?.startReplay) {
        setCampaignProgress((prev) => ({
          ...prev,
          currentLevelId: stage.id,
          replayInProgress: true,
        }));
        void startCampaignReplay(stage.id);
      } else {
        setCampaignProgress((prev) => ({
          ...prev,
          currentLevelId: stage.id,
        }));
        void saveCurrentCampaignLevel(stage.id);
      }
      return true;
    },
    [
      effectiveCompletedCampaignIds,
      flushPendingSave,
      onActivateCampaignStage,
      tRef,
    ],
  );

  const handleContinueCampaign = useCallback(() => {
    const target = resolveTargetCampaignStage(
      CAMPAIGN_LEVELS,
      campaignProgress,
    );
    if (!target) {
      onOpenCampaignModal();
      return;
    }
    void launchCampaignStage(target);
  }, [campaignProgress, launchCampaignStage, onOpenCampaignModal]);

  /**
   * Запускает первый этап кампании с чистого листа («Пройти заново»):
   * сохраняет факт 100% прохождения в `completedLevelIds`, но переводит указатель
   * стартового экрана на 1-й этап и включает отслеживание повторного прохождения.
   */
  const handleReplayCampaignFromStart = useCallback(() => {
    const firstStage = CAMPAIGN_LEVELS[0] ?? null;
    if (!firstStage) {
      onOpenCampaignModal();
      return;
    }
    void launchCampaignStage(firstStage, { startReplay: true });
  }, [launchCampaignStage, onOpenCampaignModal]);

  const handleNextCampaignStage = useCallback(() => {
    if (
      !nextCampaignStage ||
      !isCampaignStageUnlocked(
        CAMPAIGN_LEVELS,
        nextCampaignStage.id,
        effectiveCompletedCampaignIds,
      )
    ) {
      return;
    }
    void launchCampaignStage(nextCampaignStage);
  }, [nextCampaignStage, effectiveCompletedCampaignIds, launchCampaignStage]);

  const campaignStagesCount = CAMPAIGN_LEVELS.length;
  const campaignCompletedCount = useMemo(
    () =>
      CAMPAIGN_LEVELS.filter((stage) => completedCampaignIds.has(stage.id))
        .length,
    [completedCampaignIds],
  );
  const isCampaignAllCompleted =
    campaignStagesCount > 0 && campaignCompletedCount >= campaignStagesCount;

  const resolvedCampaignPointerId = useMemo(
    () =>
      resolveTargetCampaignStage(CAMPAIGN_LEVELS, campaignProgress)?.id ?? null,
    [campaignProgress],
  );

  const isCampaignReplayInProgress =
    isCampaignAllCompleted && Boolean(campaignProgress.replayInProgress);

  return {
    campaignProgress,
    setCampaignProgress,
    activeCampaignStageId,
    setActiveCampaignStageId,
    activeCampaignStage,
    achievementStats,
    setAchievementStats,
    completedCampaignIds,
    nextCampaignStage,
    campaignStagesCount,
    campaignCompletedCount,
    isCampaignAllCompleted,
    isCampaignReplayInProgress,
    resolvedCampaignPointerId,
    launchCampaignStage,
    handleContinueCampaign,
    handleReplayCampaignFromStart,
    handleNextCampaignStage,
  };
}
