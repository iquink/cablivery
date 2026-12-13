import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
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
import { formatCommunityLevelLabel } from '../../services/communityService';
import { MiniLevelPreview } from '../preview/MiniLevelPreview';
import { PaginationBar } from './PaginationBar';
import { BrokenFlagIcon, HeartIcon } from './StudioIcons';

/** Сколько карт сообщества показывается на одной странице каталога. */
const COMMUNITY_PAGE_SIZE = 8;

export function formatCommunityDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export interface CommunityLevelsSectionProps {
  readonly levels: readonly CommunityLevel[];
  readonly sortMode: CommunitySortMode;
  readonly hideProblematic: boolean;
  readonly isLoading: boolean;
  readonly errorCode: CommunityErrorCode | null;
  readonly completedIds: ReadonlySet<string>;
  readonly likedIds: ReadonlySet<string>;
  readonly onChangeSortMode: (mode: CommunitySortMode) => void;
  readonly onToggleHideProblematic: () => void;
  readonly onRefresh: () => void;
  readonly onOpenPublishCurrent: () => void;
  readonly onSelectPreview: (item: CommunityLevel) => void;
}

/**
 * Переиспользуемый раздел «Уровни сообщества»:
 * фильтры «Новые / Топ / Избранное» (по `likedLevelIds`), скрытие проблемных карт,
 * отображение порядкового номера (`#1`, `#2`, ...) вместо пользовательского текста
 * и чистые карточки без лишних кнопок «Обзор»/«Играть» (тап открывает предпросмотр).
 */
export const CommunityLevelsSection: React.FC<CommunityLevelsSectionProps> = ({
  levels,
  sortMode,
  hideProblematic,
  isLoading,
  errorCode,
  completedIds,
  likedIds,
  onChangeSortMode,
  onToggleHideProblematic,
  onRefresh,
  onOpenPublishCurrent,
  onSelectPreview,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const { page, totalPages, pageItems, listRef, goToPage } = usePagination(
    levels,
    COMMUNITY_PAGE_SIZE,
    `${sortMode}:${hideProblematic ? 1 : 0}`,
  );

  const isFavoritesTab = sortMode === 'FAVORITES';

  return (
    <View style={styles.container}>
      <View style={styles.toolbarBox}>
        <View style={styles.sortSwitch}>
          <Pressable
            onPress={() => onChangeSortMode('NEW')}
            style={[
              styles.sortBtn,
              sortMode === 'NEW' && styles.sortBtnActive,
            ]}
          >
            <Text
              numberOfLines={1}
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
              numberOfLines={1}
              style={[
                styles.sortBtnText,
                sortMode === 'TOP' && styles.sortBtnTextActive,
              ]}
            >
              {t.communityModal.sortTop}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => onChangeSortMode('FAVORITES')}
            style={[
              styles.sortBtn,
              sortMode === 'FAVORITES' && styles.sortBtnActive,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.sortBtnText,
                sortMode === 'FAVORITES' && styles.sortBtnTextActive,
              ]}
            >
              {t.communityModal.sortFavorites}
            </Text>
          </Pressable>
        </View>

        <View style={styles.toolbarActionsRow}>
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
              {hideProblematic && <Text style={styles.checkboxMark}>✓</Text>}
            </View>
            <Text style={styles.filterToggleText}>
              {t.communityModal.hideProblematicFilter}
            </Text>
          </Pressable>

          <View style={styles.toolbarRightBtns}>
            <Pressable
              onPress={onRefresh}
              disabled={isLoading}
              accessibilityRole="button"
              accessibilityLabel={t.communityModal.refreshA11y}
              style={({ pressed }) => [
                styles.refreshIconBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.refreshIconText}>↻</Text>
            </Pressable>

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
        </View>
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
            <Text style={styles.retryBtnText}>{t.communityModal.retryBtn}</Text>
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
            {isFavoritesTab
              ? t.communityModal.emptyFavoritesTitle
              : t.communityModal.emptyListTitle}
          </Text>
          <Text style={styles.centerStateSubtitle}>
            {isFavoritesTab
              ? t.communityModal.emptyFavoritesSubtitle
              : t.communityModal.emptyListSubtitle}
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
            const displayLabel = formatCommunityLevelLabel(item);

            return (
              <Pressable
                onPress={() => onSelectPreview(item)}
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
                        {displayLabel}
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
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    container: {
      flexGrow: 1,
      flexShrink: 1,
      minHeight: 0,
    },
    btnPressed: {
      opacity: 0.74,
    },
    toolbarBox: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.bg,
      gap: 8,
    },
    sortSwitch: {
      flexDirection: 'row',
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    sortBtn: {
      flex: 1,
      paddingVertical: 7,
      paddingHorizontal: 6,
      backgroundColor: shell.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sortBtnActive: {
      backgroundColor: shell.accentFill,
    },
    sortBtnText: {
      fontSize: 10.5,
      fontWeight: '900',
      letterSpacing: 0.5,
      color: shell.textPrimary,
    },
    sortBtnTextActive: {
      color: shell.accentText,
    },
    toolbarActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
    },
    toolbarRightBtns: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    refreshIconBtn: {
      width: 28,
      height: 28,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    refreshIconText: {
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    publishQuickBtn: {
      paddingVertical: 6,
      paddingHorizontal: 9,
      borderWidth: 1.8,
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
      flex: 1,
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
      lineHeight: 16,
    },
    list: {
      flexGrow: 1,
      flexShrink: 1,
      minHeight: 0,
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
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.3,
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
  });
}
