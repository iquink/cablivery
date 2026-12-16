import React, { useEffect, useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { ShellTheme } from '../../theme/swissTheme';
import { CampaignLevelEntry, getUsedLevelDimensions } from '../../core';
import { useAppPreferences } from '../../i18n';
import { usePagination } from '../../hooks/usePagination';
import { LevelListCard } from './LevelListCard';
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
 * Переиспользуемый раздел списка этапов сюжетной кампании на базе единой `LevelListCard`:
 * тап по карточке открывает предпросмотр уровня, откуда уже запускается игра.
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
            <LevelListCard
              level={item.data}
              title={stageTitle}
              metaText={t.campaignModal.stageMeta(
                usedDims.cols,
                usedDims.rows,
                item.data.tiles.length,
                item.data.hardcoreMode && item.data.maxCableLength
                  ? item.data.maxCableLength
                  : null,
                item.data.unlimitedUndos ? null : item.data.maxUndos,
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
              onPress={() => onSelectPreview(item)}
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
  });
}
