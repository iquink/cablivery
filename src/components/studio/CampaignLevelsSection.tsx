import React, { useEffect, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { CampaignLevelEntry, getUsedLevelDimensions } from '../../core';
import { useAppPreferences } from '../../i18n';
import { usePagination } from '../../hooks/usePagination';
import { MiniLevelPreview } from '../preview/MiniLevelPreview';
import { PaginationBar } from './PaginationBar';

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
 * Переиспользуемый раздел списка этапов сюжетной кампании:
 * карточки без лишних кнопок «Играть» — тап по карточке открывает предпросмотр уровня,
 * откуда уже запускается игра.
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
  const { page, totalPages, pageItems, listRef, goToPage } = usePagination(
    stages,
    CAMPAIGN_PAGE_SIZE,
  );

  // При активации раздела сразу переходим на страницу с текущим активным этапом кампании.
  useEffect(() => {
    if (!isActive || !currentStageId) return;
    const idx = stages.findIndex((s) => s.id === currentStageId);
    if (idx >= 0) {
      goToPage(Math.floor(idx / CAMPAIGN_PAGE_SIZE) + 1);
    }
  }, [isActive, currentStageId, stages, goToPage]);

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
        keyExtractor={(item) => item.id}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const isCompleted = completedStageIds.has(item.id);
          const isCurrent = item.id === currentStageId;
          const usedDims = getUsedLevelDimensions(item.data);
          const stageTitle = t.campaignModal.stageTitles[item.id];

          return (
            <Pressable
              onPress={() => onSelectPreview(item)}
              style={({ pressed }) => [
                styles.stageCard,
                isCompleted && styles.stageCardCompleted,
                isCurrent && !isCompleted && styles.stageCardCurrent,
                pressed && styles.btnPressed,
              ]}
            >
              <MiniLevelPreview level={item.data} size={54} />

              <View style={styles.stageInfoCol}>
                <View style={styles.titleRow}>
                  <Text numberOfLines={1} style={styles.stageTitleText}>
                    {stageTitle}
                  </Text>
                  {isCompleted && (
                    <View style={styles.completedBadge}>
                      <Text style={styles.completedBadgeText}>
                        {t.campaignModal.completedBadge}
                      </Text>
                    </View>
                  )}
                  {isCurrent && !isCompleted && (
                    <View style={styles.currentBadge}>
                      <Text style={styles.currentBadgeText}>
                        {t.campaignModal.currentBadge}
                      </Text>
                    </View>
                  )}
                </View>

                <Text style={styles.stageMetaText}>
                  {t.campaignModal.stageMeta(
                    usedDims.cols,
                    usedDims.rows,
                    item.data.tiles.length,
                    item.data.hardcoreMode && item.data.maxCableLength
                      ? item.data.maxCableLength
                      : null,
                  )}
                </Text>
              </View>
            </Pressable>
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
    btnPressed: {
      opacity: 0.74,
    },
    list: {
      flex: 1,
      minHeight: 0,
    },
    listContent: {
      padding: 12,
      gap: 10,
    },
    emptyBox: {
      flex: 1,
      paddingVertical: 40,
      paddingHorizontal: 22,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    emptyTitle: {
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.7,
      textAlign: 'center',
    },
    emptySubtitle: {
      fontSize: 12,
      fontWeight: '600',
      color: shell.textSecondary,
      textAlign: 'center',
      lineHeight: 17,
    },
    stageCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    stageCardCompleted: {
      borderLeftWidth: 6,
      borderLeftColor: shell.successBadgeBg,
    },
    stageCardCurrent: {
      borderLeftWidth: 6,
      borderLeftColor: BOARD_COLORS.orangePortal,
    },
    stageInfoCol: {
      flex: 1,
      gap: 4,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    stageTitleText: {
      flexShrink: 1,
      fontSize: 14,
      fontWeight: '800',
      color: shell.textPrimary,
    },
    completedBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      backgroundColor: shell.successBadgeBg,
    },
    completedBadgeText: {
      fontSize: 9,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      letterSpacing: 0.5,
    },
    currentBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    currentBadgeText: {
      fontSize: 9,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      letterSpacing: 0.5,
    },
    stageMetaText: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
    },
  });
}
