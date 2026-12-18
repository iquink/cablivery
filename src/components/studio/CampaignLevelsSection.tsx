import React, { useEffect, useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { CampaignLevelEntry } from '../../types/game';
import { BORDERS, GAP, ShellTheme, SPACING, TYPOGRAPHY } from '../../theme';
import {
  getUsedLevelDimensions,
  getVisibleCampaignStages,
} from '../../core';
import { useAppPreferences } from '../../i18n';
import { usePagination } from '../../hooks/usePagination';
import { MiniLevelPreview } from '../preview/MiniLevelPreview';
import { UiBadge, UiCard } from '../ui';
import { LevelListCard } from './LevelListCard';
import { PaginationBar } from './PaginationBar';
import { LockIcon } from './StudioIcons';

/** Сколько этапов кампании показывается на одной странице. */
const CAMPAIGN_PAGE_SIZE = 8;

export interface CampaignLevelsSectionProps {
  readonly isActive: boolean;
  readonly stages: readonly CampaignLevelEntry[];
  readonly completedStageIds: ReadonlySet<string>;
  readonly currentStageId: string | null;
  readonly onSelectPreview: (stage: CampaignLevelEntry) => void;
}

/**
 * Размытая карточка ровно одного следующего закрытого этапа кампании:
 * сохраняет габариты и сетку `LevelListCard`, скрывает геометрию уровня под матовым блюр-слоем
 * и сообщает игроку, что этап откроется после прохождения текущего уровня.
 */
const LockedNextCampaignCard: React.FC<{
  readonly stage: CampaignLevelEntry;
  readonly shellTheme: ShellTheme;
  readonly styles: ReturnType<typeof createStyles>;
}> = ({ stage, shellTheme, styles }) => {
  const { t } = useAppPreferences();
  const frostedBg =
    shellTheme.mode === 'dark'
      ? 'rgba(18, 20, 24, 0.74)'
      : 'rgba(244, 244, 240, 0.76)';

  return (
    <UiCard
      subtle
      disabled
      padding={SPACING.base}
      style={styles.lockedCard}
    >
      {/* Размытая превью-миниатюра следующего этапа с матовым стеклом и замком */}
      <View
        style={styles.lockedThumbWrap}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.lockedThumbGhostPrimary}>
          <MiniLevelPreview level={stage.data} size={54} />
        </View>
        <View style={styles.lockedThumbGhostOffset}>
          <MiniLevelPreview level={stage.data} size={54} />
        </View>
        <View style={[styles.lockedThumbVeil, { backgroundColor: frostedBg }]} />
        <Svg
          width={54}
          height={54}
          viewBox="0 0 54 54"
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Defs>
            <LinearGradient id="lockedFrostedSheen" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor={shellTheme.surface} stopOpacity={0.55} />
              <Stop offset="50%" stopColor={shellTheme.bg} stopOpacity={0.18} />
              <Stop offset="100%" stopColor={shellTheme.surface} stopOpacity={0.48} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={54} height={54} fill="url(#lockedFrostedSheen)" />
        </Svg>
        <View style={styles.lockedIconBadge}>
          <LockIcon color={shellTheme.textSecondary} size={16} />
        </View>
      </View>

      {/* Текстовая колонка: размытый силуэт метаданных на фоне + чёткое сообщение о разблокировке */}
      <View style={styles.lockedInfoCol}>
        <View style={styles.lockedBlurBarsRow} pointerEvents="none">
          <View style={[styles.lockedBlurBar, styles.lockedBlurBarTitle]} />
          <View style={[styles.lockedBlurBar, styles.lockedBlurBarMeta]} />
        </View>

        <View style={styles.lockedTitleRow}>
          <Text numberOfLines={1} style={styles.lockedTitleText}>
            {t.campaignModal.lockedStageTitle(stage.order)}
          </Text>
          <UiBadge label={t.campaignModal.lockedBadge} tone="neutral" />
        </View>

        <Text numberOfLines={2} style={styles.lockedHintText}>
          {t.campaignModal.lockedUnlockHint}
        </Text>
      </View>
    </UiCard>
  );
};

/**
 * Переиспользуемый раздел списка этапов сюжетной кампании в стиле GO:
 * показывает только уже пройденные этапы, текущий активный этап и ровно одну следующую
 * закрытую карточку с блюром, сохраняя единый стиль `LevelListCard` и пагинацию.
 */
export const CampaignLevelsSection: React.FC<CampaignLevelsSectionProps> = ({
  isActive,
  stages,
  completedStageIds,
  currentStageId,
  onSelectPreview,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  const visibleItems = useMemo(
    () => getVisibleCampaignStages(stages, completedStageIds),
    [stages, completedStageIds],
  );

  const { page, totalPages, pageItems, listRef, goToPage } = usePagination(
    visibleItems,
    CAMPAIGN_PAGE_SIZE,
  );

  // При активации раздела сразу переходим на страницу с текущим активным этапом кампании.
  useEffect(() => {
    if (!isActive || !currentStageId) return;
    const idx = visibleItems.findIndex(
      (entry) => entry.stage.id === currentStageId,
    );
    if (idx >= 0) {
      goToPage(Math.floor(idx / CAMPAIGN_PAGE_SIZE) + 1);
    }
  }, [isActive, currentStageId, visibleItems, goToPage]);

  if (stages.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyTitle}>{t.campaignModal.emptyTitle}</Text>
        <Text style={styles.emptySubtitle}>{t.campaignModal.emptySubtitle}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        ref={listRef}
        data={pageItems}
        keyExtractor={(entry) => entry.stage.id}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        renderItem={({ item: entry }) => {
          const { stage, access } = entry;

          if (access === 'LOCKED_NEXT') {
            return (
              <LockedNextCampaignCard
                stage={stage}
                shellTheme={shellTheme}
                styles={styles}
              />
            );
          }

          const isCompleted = access === 'COMPLETED';
          const isCurrent =
            access === 'CURRENT' || stage.id === currentStageId;
          const usedDims = getUsedLevelDimensions(stage.data);
          const stageTitle = t.campaignModal.stageTitles[stage.id];

          return (
            <LevelListCard
              level={stage.data}
              title={stageTitle}
              metaText={t.campaignModal.stageMeta(
                usedDims.cols,
                usedDims.rows,
                stage.data.tiles.length,
                stage.data.hardcoreMode && stage.data.maxCableLength
                  ? stage.data.maxCableLength
                  : null,
                stage.data.unlimitedUndos ? null : stage.data.maxUndos,
              )}
              accentVariant={
                isCompleted ? 'completed' : isCurrent ? 'current' : null
              }
              badge={
                isCompleted
                  ? { label: t.campaignModal.completedBadge, variant: 'completed' }
                  : isCurrent
                    ? { label: t.campaignModal.currentBadge, variant: 'current' }
                    : null
              }
              onPress={() => onSelectPreview(stage)}
            />
          );
        }}
      />

      <PaginationBar
        page={page}
        totalPages={totalPages}
        onChangePage={goToPage}
      />
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    container: {
      flex: 1,
      minHeight: 0,
    },
    list: {
      flex: 1,
      minHeight: 0,
    },
    listContent: {
      padding: SPACING.lg,
      gap: GAP.lg,
    },
    emptyBox: {
      flex: 1,
      paddingVertical: 40,
      paddingHorizontal: 22,
      alignItems: 'center',
      justifyContent: 'center',
      gap: GAP.lg,
    },
    emptyTitle: {
      ...TYPOGRAPHY.cardTitle,
      color: shell.textPrimary,
      textAlign: 'center',
    },
    emptySubtitle: {
      ...TYPOGRAPHY.hint,
      color: shell.textSecondary,
      textAlign: 'center',
    },
    lockedCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.lg,
      borderColor: shell.border,
      borderStyle: 'dashed',
      opacity: 0.92,
      overflow: 'hidden',
    },
    lockedThumbWrap: {
      width: 54,
      height: 54,
      position: 'relative',
      overflow: 'hidden',
      borderWidth: BORDERS.thin,
      borderColor: shell.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: shell.surfaceDisabled,
    },
    lockedThumbGhostPrimary: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      opacity: 0.24,
      transform: [{ scale: 1.08 }],
    },
    lockedThumbGhostOffset: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      opacity: 0.14,
      transform: [{ translateX: 2.5 }, { translateY: 1.5 }, { scale: 1.12 }],
    },
    lockedThumbVeil: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    lockedIconBadge: {
      width: 28,
      height: 28,
      borderWidth: BORDERS.thin,
      borderColor: shell.border,
      backgroundColor: shell.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lockedInfoCol: {
      flex: 1,
      gap: GAP.tight,
      minWidth: 0,
      position: 'relative',
    },
    lockedBlurBarsRow: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      justifyContent: 'center',
      gap: GAP.sm,
      opacity: 0.22,
    },
    lockedBlurBar: {
      backgroundColor: shell.textDisabled,
    },
    lockedBlurBarTitle: {
      height: 11,
      width: '68%',
    },
    lockedBlurBarMeta: {
      height: 8,
      width: '48%',
    },
    lockedTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: GAP.sm,
    },
    lockedTitleText: {
      flexShrink: 1,
      ...TYPOGRAPHY.cardTitle,
      color: shell.textSecondary,
    },
    lockedHintText: {
      ...TYPOGRAPHY.cardMeta,
      color: shell.textSecondary,
    },
  });
}
