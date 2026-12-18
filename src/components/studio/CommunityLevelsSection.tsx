import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  CommunityErrorCode,
  CommunityLevel,
  CommunitySortMode,
} from '../../types/game';
import { BOARD_COLORS, BORDERS, GAP, ShellTheme, SPACING, TYPOGRAPHY } from '../../theme';
import { useAppPreferences } from '../../i18n';
import { usePagination } from '../../hooks/usePagination';
import { formatCommunityLevelLabel } from '../../services/communityService';
import { UiButton, UiChip, UiIconButton } from '../ui';
import { LevelListCard } from './LevelListCard';
import { PaginationBar } from './PaginationBar';
import { CompletionsIcon, HeartIcon } from './StudioIcons';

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
  readonly isLoading: boolean;
  readonly errorCode: CommunityErrorCode | null;
  readonly completedIds: ReadonlySet<string>;
  readonly likedIds: ReadonlySet<string>;
  readonly onChangeSortMode: (mode: CommunitySortMode) => void;
  readonly onRefresh: () => void;
  readonly onOpenPublishCurrent: () => void;
  readonly onSelectPreview: (item: CommunityLevel) => void;
}

/**
 * Переиспользуемый раздел «Уровни сообщества» на базе единой `LevelListCard`:
 * режимы «Новые / Топ / Избранное», счётчики лайков и уникальных прохождений,
 * локальная отметка «Пройдено» и безопасное отображение повреждённых облачных записей.
 */
export const CommunityLevelsSection: React.FC<CommunityLevelsSectionProps> = ({
  levels,
  sortMode,
  isLoading,
  errorCode,
  completedIds,
  likedIds,
  onChangeSortMode,
  onRefresh,
  onOpenPublishCurrent,
  onSelectPreview,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const { page, totalPages, pageItems, listRef, goToPage } = usePagination(
    levels,
    COMMUNITY_PAGE_SIZE,
    sortMode,
  );

  const isFavoritesTab = sortMode === 'FAVORITES';

  return (
    <View style={styles.container}>
      <View style={styles.toolbarBox}>
        <View style={styles.sortSwitch}>
          <UiChip
            flex
            size="sm"
            active={sortMode === 'NEW'}
            onPress={() => onChangeSortMode('NEW')}
            label={t.communityModal.sortNew}
            style={styles.sortChip}
          />
          <UiChip
            flex
            size="sm"
            active={sortMode === 'TOP'}
            onPress={() => onChangeSortMode('TOP')}
            label={t.communityModal.sortTop}
            style={styles.sortChip}
          />
          <UiChip
            flex
            size="sm"
            active={sortMode === 'FAVORITES'}
            onPress={() => onChangeSortMode('FAVORITES')}
            label={t.communityModal.sortFavorites}
            style={styles.sortChip}
          />
        </View>

        <View style={styles.toolbarActionsRow}>
          <UiIconButton
            size="sm"
            variant="secondary"
            disabled={isLoading}
            onPress={onRefresh}
            accessibilityLabel={t.communityModal.refreshA11y}
            icon={<Text style={styles.refreshIconText}>↻</Text>}
          />
          <UiButton
            flex
            size="sm"
            variant="primary"
            onPress={onOpenPublishCurrent}
            label={t.communityModal.publishCurrentBtn}
          />
        </View>
      </View>

      {errorCode && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>
            {t.messages.communityErrors[errorCode]}
          </Text>
          <UiButton
            size="sm"
            variant="danger"
            disabled={isLoading}
            onPress={onRefresh}
            label={t.communityModal.retryBtn}
          />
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
            const isCorrupted = !item.isValid || !item.levelData;

            return (
              <LevelListCard
                level={isCorrupted ? null : item.levelData}
                title={displayLabel}
                metaText={
                  isCorrupted
                    ? t.communityModal.corruptedCardMeta
                    : t.communityModal.cardMeta({
                        width: item.gridCols,
                        height: item.gridRows,
                        tilesCount: item.levelData!.tiles.length,
                        repeatersCount: item.levelData!.repeaters.length,
                        maxCable:
                          item.levelData!.hardcoreMode &&
                          item.levelData!.maxCableLength
                            ? item.levelData!.maxCableLength
                            : null,
                        formattedDate: formatCommunityDate(item.createdAt),
                      })
                }
                accentVariant={
                  isCorrupted ? 'error' : isCompleted ? 'completed' : null
                }
                badge={
                  isCorrupted
                    ? {
                        label: t.communityModal.corruptedBadge,
                        variant: 'error',
                      }
                    : isCompleted
                      ? {
                          label: t.communityModal.completedBadge,
                          variant: 'completed',
                        }
                      : null
                }
                statsSlot={
                  isCorrupted ? null : (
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
                            styles.statText,
                            isLiked && styles.likesStatTextActive,
                          ]}
                        >
                          {t.communityModal.likesStat(item.likesCount)}
                        </Text>
                      </View>

                      <View style={styles.statItem}>
                        <CompletionsIcon
                          filled={isCompleted}
                          color={
                            isCompleted
                              ? shellTheme.successText
                              : shellTheme.textSecondary
                          }
                          size={12}
                        />
                        <Text
                          style={[
                            styles.statText,
                            isCompleted && styles.completionsStatTextActive,
                          ]}
                        >
                          {t.communityModal.completionsStat(
                            item.completionsCount,
                          )}
                        </Text>
                      </View>
                    </View>
                  )
                }
                onPress={() => onSelectPreview(item)}
              />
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
    toolbarBox: {
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.base,
      borderBottomWidth: BORDERS.strong,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.bg,
      gap: GAP.md,
    },
    sortSwitch: {
      flexDirection: 'row',
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    sortChip: {
      borderWidth: 0,
      paddingHorizontal: SPACING.sm,
    },
    toolbarActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: GAP.md,
    },
    refreshIconText: {
      ...TYPOGRAPHY.buttonLg,
      color: shell.textPrimary,
    },
    errorBanner: {
      marginHorizontal: SPACING.lg,
      marginTop: SPACING.base,
      padding: SPACING.base + 1,
      borderWidth: BORDERS.strong,
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
      gap: GAP.md + 1,
    },
    errorBannerText: {
      ...TYPOGRAPHY.hint,
      fontWeight: '700',
      color: shell.dangerText,
    },
    centerStateBox: {
      flex: 1,
      paddingVertical: 42,
      paddingHorizontal: 22,
      alignItems: 'center',
      justifyContent: 'center',
      gap: GAP.md,
    },
    centerStateTitle: {
      ...TYPOGRAPHY.buttonLg,
      color: shell.textPrimary,
      textAlign: 'center',
    },
    centerStateSubtitle: {
      ...TYPOGRAPHY.hint,
      color: shell.textSecondary,
      textAlign: 'center',
    },
    list: {
      flexGrow: 1,
      flexShrink: 1,
      minHeight: 0,
    },
    listContent: {
      padding: SPACING.lg,
      gap: GAP.lg,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: GAP.lg,
      marginTop: 2,
    },
    statItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.tight,
    },
    statText: {
      ...TYPOGRAPHY.caption,
      fontWeight: '800',
      color: shell.textSecondary,
    },
    likesStatTextActive: {
      color: shell.orangeAccent,
    },
    completionsStatTextActive: {
      color: shell.successText,
    },
  });
}
