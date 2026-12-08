import React, { useEffect, useMemo } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { CampaignLevelEntry, getUsedLevelDimensions } from '../../core';
import { useAppPreferences } from '../../i18n';
import { usePagination } from '../../hooks/usePagination';
import { MiniLevelPreview } from '../preview/MiniLevelPreview';
import { PaginationBar } from './PaginationBar';
import { useModalSheetMaxHeight } from './useModalSheetMaxHeight';

/** Сколько этапов кампании показывается на одной странице. */
const CAMPAIGN_PAGE_SIZE = 8;

export interface CampaignLevelsModalProps {
  readonly visible: boolean;
  readonly stages: readonly CampaignLevelEntry[];
  readonly completedStageIds: ReadonlySet<string>;
  readonly currentStageId: string | null;
  readonly onClose: () => void;
  readonly onSelectStage: (stage: CampaignLevelEntry) => void;
}

/**
 * Модальное окно списка этапов сюжетной кампании Cablivery:
 * отображает прогресс прохождения, изометрические миниатюры, реальный размер поля `cols×rows`
 * и корректно обрабатывает пустой список этапов без сбоев.
 */
export const CampaignLevelsModal: React.FC<CampaignLevelsModalProps> = ({
  visible,
  stages,
  completedStageIds,
  currentStageId,
  onClose,
  onSelectStage,
}) => {
  const { language, shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const sheetMaxHeight = useModalSheetMaxHeight(0.86);
  const { page, totalPages, pageItems, listRef, goToPage } = usePagination(
    stages,
    CAMPAIGN_PAGE_SIZE,
  );

  // При открытии списка этапов сразу показываем страницу с текущим активным этапом (например, 2-ю для этапов 9–13).
  useEffect(() => {
    if (!visible || !currentStageId) return;
    const idx = stages.findIndex((s) => s.id === currentStageId);
    if (idx >= 0) {
      goToPage(Math.floor(idx / CAMPAIGN_PAGE_SIZE) + 1);
    }
  }, [visible, currentStageId, stages, goToPage]);

  const completedCount = useMemo(
    () => stages.filter((s) => completedStageIds.has(s.id)).length,
    [stages, completedStageIds],
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { maxHeight: sheetMaxHeight }]}>
          <View style={styles.modalHeader}>
            <Text numberOfLines={1} style={styles.modalTitle}>
              {t.campaignModal.title(completedCount, stages.length)}
            </Text>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          {stages.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>{t.campaignModal.emptyTitle}</Text>
              <Text style={styles.emptySubtitle}>
                {t.campaignModal.emptySubtitle}
              </Text>
            </View>
          ) : (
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
                const stageTitle =
                  language === 'ru' ? item.titleRu : item.titleEn;

                return (
                  <Pressable
                    onPress={() => onSelectStage(item)}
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

                    <View style={styles.playBtn}>
                      <Text style={styles.playBtnText}>
                        {t.campaignModal.playStageBtn}
                      </Text>
                    </View>
                  </Pressable>
                );
              }}
            />
          )}

          <PaginationBar
            page={page}
            totalPages={totalPages}
            onChangePage={goToPage}
          />
        </View>
      </View>
    </Modal>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: shell.backdrop,
      justifyContent: 'center',
      padding: 14,
    },
    modalSheet: {
      overflow: 'hidden',
      backgroundColor: shell.bg,
      borderWidth: 2.5,
      borderColor: shell.modalBorder,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    modalTitle: {
      flex: 1,
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.8,
    },
    modalCloseBtn: {
      width: 28,
      height: 28,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: shell.surfaceSubtle,
    },
    modalCloseText: {
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    list: {
      flexGrow: 0,
      flexShrink: 1,
    },
    emptyBox: {
      paddingVertical: 40,
      paddingHorizontal: 22,
      alignItems: 'center',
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
    listContent: {
      padding: 12,
      gap: 10,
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
    playBtn: {
      paddingVertical: 8,
      paddingHorizontal: 11,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
    },
    playBtnText: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.6,
    },
  });
}
