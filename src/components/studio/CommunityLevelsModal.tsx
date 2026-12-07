import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  CommunityErrorCode,
  CommunityLevel,
  CommunitySortMode,
} from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { usePagination } from '../../hooks/usePagination';
import { IsoLevelPreviewCanvas } from '../preview/IsoLevelPreviewCanvas';
import { MiniLevelPreview } from '../preview/MiniLevelPreview';
import { PaginationBar } from './PaginationBar';
import { BrokenFlagIcon, HeartIcon, LinkShareIcon } from './StudioIcons';
import { useModalSheetMaxHeight } from './useModalSheetMaxHeight';

/** Сколько карт комьюнити показывается на одной странице каталога. */
const COMMUNITY_PAGE_SIZE = 8;

function formatCommunityDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export interface CommunityLevelsModalProps {
  readonly visible: boolean;
  readonly levels: readonly CommunityLevel[];
  readonly sortMode: CommunitySortMode;
  readonly hideProblematic: boolean;
  readonly isLoading: boolean;
  readonly errorCode: CommunityErrorCode | null;
  readonly completedIds: ReadonlySet<string>;
  readonly likedIds: ReadonlySet<string>;
  readonly onClose: () => void;
  readonly onChangeSortMode: (mode: CommunitySortMode) => void;
  readonly onToggleHideProblematic: () => void;
  readonly onRefresh: () => void;
  readonly onOpenPublishCurrent: () => void;
  readonly onPlayLevel: (item: CommunityLevel) => void;
  readonly onShareLevelLink: (item: CommunityLevel) => void;
}

/**
 * Модальное окно облачного каталога комьюнити (`public.community_levels`)
 * со встроенным полноэкранным оверлеем предпросмотра выбранной карты поверх ленты:
 * лента `FlatList` остаётся смонтированной и сохраняет точную позицию прокрутки при закрытии предпросмотра.
 * Каталог разбит на нумерованные страницы; сортировка и фильтр применяются к полному списку до нарезки.
 */
export const CommunityLevelsModal: React.FC<CommunityLevelsModalProps> = ({
  visible,
  levels,
  sortMode,
  hideProblematic,
  isLoading,
  errorCode,
  completedIds,
  likedIds,
  onClose,
  onChangeSortMode,
  onToggleHideProblematic,
  onRefresh,
  onOpenPublishCurrent,
  onPlayLevel,
  onShareLevelLink,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const [previewItem, setPreviewItem] = useState<CommunityLevel | null>(null);
  const sheetMaxHeight = useModalSheetMaxHeight(0.88);
  const previewMaxHeight = useModalSheetMaxHeight(0.9);
  const { page, totalPages, pageItems, listRef, goToPage } = usePagination(
    levels,
    COMMUNITY_PAGE_SIZE,
    `${sortMode}:${hideProblematic ? 1 : 0}`,
  );

  const handleModalCloseRequest = () => {
    if (previewItem) {
      setPreviewItem(null);
      return;
    }
    onClose();
  };

  const handleFullClose = () => {
    setPreviewItem(null);
    onClose();
  };

  const activePreview = useMemo(() => {
    if (!previewItem) return null;
    return levels.find((lvl) => lvl.id === previewItem.id) ?? previewItem;
  }, [levels, previewItem]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleModalCloseRequest}
    >
      <View style={styles.modalBackdrop}>
        <View
          style={[
            styles.modalSheet,
            { maxHeight: sheetMaxHeight, minHeight: Math.round(sheetMaxHeight * 0.62) },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text numberOfLines={1} style={styles.modalTitle}>
              {t.communityModal.title}
            </Text>

            <View style={styles.headerRightRow}>
              <Pressable
                onPress={onRefresh}
                disabled={isLoading}
                style={({ pressed }) => [
                  styles.headerIconBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.modalCloseText}>↻</Text>
              </Pressable>

              <Pressable onPress={handleFullClose} style={styles.headerIconBtn}>
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.toolbarBox}>
            <View style={styles.toolbarTopRow}>
              <View style={styles.sortSwitch}>
                <Pressable
                  onPress={() => onChangeSortMode('NEW')}
                  style={[
                    styles.sortBtn,
                    sortMode === 'NEW' && styles.sortBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.sortBtnText,
                      sortMode === 'NEW' && styles.sortBtnTextActive,
                    ]}
                  >
                    {t.communityModal.sortNew}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => onChangeSortMode('TOP')}
                  style={[
                    styles.sortBtn,
                    sortMode === 'TOP' && styles.sortBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.sortBtnText,
                      sortMode === 'TOP' && styles.sortBtnTextActive,
                    ]}
                  >
                    {t.communityModal.sortTop}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={onOpenPublishCurrent}
                style={({ pressed }) => [
                  styles.publishQuickBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.publishQuickBtnText}>
                  {t.communityModal.publishCurrentBtn}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={onToggleHideProblematic}
              style={[
                styles.filterToggleRow,
                hideProblematic && styles.filterToggleRowActive,
              ]}
            >
              <View
                style={[
                  styles.checkboxBox,
                  hideProblematic && styles.checkboxBoxChecked,
                ]}
              >
                {hideProblematic && (
                  <Text style={styles.checkboxMark}>✓</Text>
                )}
              </View>
              <Text style={styles.filterToggleText}>
                {t.communityModal.hideProblematicFilter}
              </Text>
            </Pressable>
          </View>

          {errorCode && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>
                {t.messages.communityErrors[errorCode]}
              </Text>
              <Pressable
                onPress={onRefresh}
                disabled={isLoading}
                style={({ pressed }) => [
                  styles.retryBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.retryBtnText}>
                  {t.communityModal.retryBtn}
                </Text>
              </Pressable>
            </View>
          )}

          {isLoading && levels.length === 0 ? (
            <View style={styles.centerStateBox}>
              <ActivityIndicator size="small" color={shellTheme.textPrimary} />
              <Text style={styles.centerStateTitle}>
                {t.communityModal.loadingText}
              </Text>
            </View>
          ) : !errorCode && levels.length === 0 ? (
            <View style={styles.centerStateBox}>
              <Text style={styles.centerStateTitle}>
                {t.communityModal.emptyListTitle}
              </Text>
              <Text style={styles.centerStateSubtitle}>
                {t.communityModal.emptyListSubtitle}
              </Text>
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={pageItems}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              onRefresh={onRefresh}
              refreshing={isLoading}
              renderItem={({ item }) => {
                const isCompleted = completedIds.has(item.id);
                const isLiked = likedIds.has(item.id);

                return (
                  <Pressable
                    onPress={() => setPreviewItem(item)}
                    style={({ pressed }) => [
                      styles.levelCard,
                      isCompleted && styles.levelCardCompleted,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <View style={styles.cardTopRow}>
                      <MiniLevelPreview level={item.levelData} size={54} />

                      <View style={styles.cardInfoCol}>
                        <View style={styles.titleAndBadgeRow}>
                          <Text numberOfLines={1} style={styles.cardTitleText}>
                            {item.title}
                          </Text>
                          {isCompleted && (
                            <View style={styles.completedBadge}>
                              <Text style={styles.completedBadgeText}>
                                {t.communityModal.completedBadge}
                              </Text>
                            </View>
                          )}
                        </View>

                        <Text style={styles.cardMetaText}>
                          {t.communityModal.cardMeta({
                            width: item.gridCols,
                            height: item.gridRows,
                            tilesCount: item.levelData.tiles.length,
                            repeatersCount: item.levelData.repeaters.length,
                            maxCable:
                              item.levelData.hardcoreMode &&
                              item.levelData.maxCableLength
                                ? item.levelData.maxCableLength
                                : null,
                            formattedDate: formatCommunityDate(item.createdAt),
                          })}
                        </Text>

                        <View style={styles.statsRow}>
                          <View style={styles.statItem}>
                            <HeartIcon
                              filled={isLiked || item.likesCount > 0}
                              color={
                                isLiked
                                  ? BOARD_COLORS.orangePortal
                                  : shellTheme.textSecondary
                              }
                              size={12}
                            />
                            <Text
                              style={[
                                styles.likesStatText,
                                isLiked && styles.likesStatTextActive,
                              ]}
                            >
                              {t.communityModal.likesStat(item.likesCount)}
                            </Text>
                          </View>

                          {item.brokenReportsCount > 0 && (
                            <View style={styles.statItem}>
                              <BrokenFlagIcon
                                color={shellTheme.dangerText}
                                size={12}
                              />
                              <Text style={styles.brokenIndicatorText}>
                                {t.communityModal.brokenBadge(
                                  item.brokenReportsCount,
                                )}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>

                      <View style={styles.previewChip}>
                        <Text style={styles.previewChipText}>
                          {t.communityModal.previewBtn}
                        </Text>
                      </View>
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

        {/* Оверлей предпросмотра уровня поверх открытого списка комьюнити */}
        {activePreview && (
          <View style={styles.previewOverlayBackdrop}>
            {/* Подложка — соседний слой, а не родитель карточки: иначе `Pressable` перехватывает свайп у `ScrollView`. */}
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setPreviewItem(null)}
            />
            <View
              style={[styles.previewDialog, { maxHeight: previewMaxHeight }]}
            >
              <View style={styles.modalHeader}>
                <Text numberOfLines={1} style={styles.modalTitle}>
                  {t.communityPreviewModal.title}
                </Text>
                <Pressable
                  onPress={() => setPreviewItem(null)}
                  style={styles.headerIconBtn}
                >
                  <Text style={styles.modalCloseText}>✕</Text>
                </Pressable>
              </View>

              <ScrollView
                style={styles.previewScroll}
                contentContainerStyle={styles.previewBody}
              >
                <IsoLevelPreviewCanvas
                  level={activePreview.levelData}
                  height={216}
                />

                <View style={styles.previewMetaBlock}>
                  <View style={styles.titleAndBadgeRow}>
                    <Text style={styles.previewLevelTitle}>
                      {activePreview.title}
                    </Text>
                    {completedIds.has(activePreview.id) && (
                      <View style={styles.completedBadge}>
                        <Text style={styles.completedBadgeText}>
                          {t.communityModal.completedBadge}
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.cardMetaText}>
                    {t.communityModal.cardMeta({
                      width: activePreview.gridCols,
                      height: activePreview.gridRows,
                      tilesCount: activePreview.levelData.tiles.length,
                      repeatersCount: activePreview.levelData.repeaters.length,
                      maxCable:
                        activePreview.levelData.hardcoreMode &&
                        activePreview.levelData.maxCableLength
                          ? activePreview.levelData.maxCableLength
                          : null,
                      formattedDate: formatCommunityDate(
                        activePreview.createdAt,
                      ),
                    })}
                  </Text>

                  <View style={styles.statsRow}>
                    <View style={styles.statItem}>
                      <HeartIcon
                        filled={
                          likedIds.has(activePreview.id) ||
                          activePreview.likesCount > 0
                        }
                        color={
                          likedIds.has(activePreview.id)
                            ? BOARD_COLORS.orangePortal
                            : shellTheme.textSecondary
                        }
                        size={13}
                      />
                      <Text
                        style={[
                          styles.likesStatText,
                          likedIds.has(activePreview.id) &&
                            styles.likesStatTextActive,
                        ]}
                      >
                        {t.communityModal.likesStat(activePreview.likesCount)}
                      </Text>
                    </View>

                    {activePreview.brokenReportsCount > 0 && (
                      <View style={styles.statItem}>
                        <BrokenFlagIcon
                          color={shellTheme.dangerText}
                          size={13}
                        />
                        <Text style={styles.brokenIndicatorText}>
                          {t.communityModal.brokenBadge(
                            activePreview.brokenReportsCount,
                          )}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.previewActionsCol}>
                  <Pressable
                    onPress={() => {
                      const chosen = activePreview;
                      setPreviewItem(null);
                      onPlayLevel(chosen);
                    }}
                    style={({ pressed }) => [
                      styles.previewPlayBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.previewPlayBtnText}>
                      {t.communityPreviewModal.playBtn}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => onShareLevelLink(activePreview)}
                    style={({ pressed }) => [
                      styles.previewSecondaryBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <LinkShareIcon color={shellTheme.textPrimary} size={14} />
                    <Text style={styles.previewSecondaryBtnText}>
                      {t.communityPreviewModal.shareLinkBtn}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setPreviewItem(null)}
                    style={({ pressed }) => [
                      styles.previewBackBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.previewBackBtnText}>
                      {t.communityPreviewModal.closeBtn}
                    </Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          </View>
        )}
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
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
      gap: 8,
    },
    modalTitle: {
      flex: 1,
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.8,
    },
    headerRightRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    headerIconBtn: {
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
    toolbarBox: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.bg,
      gap: 8,
    },
    toolbarTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    sortSwitch: {
      flexDirection: 'row',
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    sortBtn: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      backgroundColor: shell.surface,
    },
    sortBtnActive: {
      backgroundColor: shell.accentFill,
    },
    sortBtnText: {
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 0.6,
      color: shell.textPrimary,
    },
    sortBtnTextActive: {
      color: shell.accentText,
    },
    publishQuickBtn: {
      paddingVertical: 7,
      paddingHorizontal: 10,
      borderWidth: 2,
      borderColor: BOARD_COLORS.orangePortal,
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    publishQuickBtnText: {
      fontSize: 10,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      letterSpacing: 0.5,
    },
    filterToggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 7,
      paddingVertical: 5,
      paddingHorizontal: 8,
      borderWidth: 1.5,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    filterToggleRowActive: {
      borderColor: shell.orangeAccent,
    },
    checkboxBox: {
      width: 15,
      height: 15,
      borderWidth: 1.6,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxBoxChecked: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    checkboxMark: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.accentText,
      lineHeight: 12,
    },
    filterToggleText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.4,
    },
    errorBanner: {
      marginHorizontal: 12,
      marginTop: 10,
      padding: 11,
      borderWidth: 2,
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
      gap: 9,
    },
    errorBannerText: {
      fontSize: 11,
      fontWeight: '700',
      color: shell.dangerText,
      lineHeight: 16,
    },
    retryBtn: {
      alignSelf: 'flex-start',
      paddingVertical: 7,
      paddingHorizontal: 12,
      borderWidth: 1.8,
      borderColor: shell.dangerText,
      backgroundColor: shell.surface,
    },
    retryBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.dangerText,
      letterSpacing: 0.6,
    },
    centerStateBox: {
      paddingVertical: 42,
      paddingHorizontal: 22,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    centerStateTitle: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
      textAlign: 'center',
    },
    centerStateSubtitle: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
      textAlign: 'center',
    },
    list: {
      flexGrow: 1,
      flexShrink: 1,
      minHeight: 0,
    },
    previewScroll: {
      flexGrow: 0,
      flexShrink: 1,
    },
    listContent: {
      padding: 12,
      gap: 10,
    },
    levelCard: {
      backgroundColor: shell.surface,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      padding: 10,
    },
    levelCardCompleted: {
      borderLeftWidth: 6,
      borderLeftColor: shell.successBadgeBg,
    },
    cardTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    cardInfoCol: {
      flex: 1,
      gap: 3,
    },
    titleAndBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    cardTitleText: {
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
    cardMetaText: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 10,
      marginTop: 2,
    },
    statItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    likesStatText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.textSecondary,
      letterSpacing: 0.3,
    },
    likesStatTextActive: {
      color: shell.orangeAccent,
    },
    brokenIndicatorText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.dangerText,
      letterSpacing: 0.3,
    },
    previewChip: {
      paddingVertical: 7,
      paddingHorizontal: 10,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewChipText: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.5,
    },
    previewOverlayBackdrop: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: shell.backdrop,
      justifyContent: 'center',
      padding: 16,
    },
    previewDialog: {
      overflow: 'hidden',
      backgroundColor: shell.bg,
      borderWidth: 2.5,
      borderColor: shell.modalBorder,
    },
    previewBody: {
      padding: 14,
      gap: 12,
    },
    previewMetaBlock: {
      padding: 11,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      gap: 5,
    },
    previewLevelTitle: {
      fontSize: 16,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.3,
    },
    previewActionsCol: {
      gap: 8,
    },
    previewPlayBtn: {
      paddingVertical: 12,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    previewPlayBtnText: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.8,
    },
    previewSecondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    previewSecondaryBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    previewBackBtn: {
      paddingVertical: 9,
      borderWidth: 1.6,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
    },
    previewBackBtnText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.textSecondary,
      letterSpacing: 0.6,
    },
  });
}
