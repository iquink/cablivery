import React, { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { StoredLevel } from '../../types/game';
import { BORDERS, GAP, ShellTheme, SPACING, TYPOGRAPHY } from '../../theme';
import { getUsedLevelDimensions } from '../../core';
import { useAppPreferences } from '../../i18n';
import { usePagination } from '../../hooks/usePagination';
import { UiButton, UiChip } from '../ui';
import { LevelListCard } from './LevelListCard';
import { PaginationBar } from './PaginationBar';

const NEW_LEVEL_PRESETS = [6, 10, 14, 20] as const;

/** Единая пагинация со всеми остальными разделами (8 компактных карточек на страницу). */
const LEVELS_PAGE_SIZE = 8;

export function formatStoredLevelDate(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export interface MyLevelsSectionProps {
  readonly levels: readonly StoredLevel[];
  readonly currentLevelId: string;
  readonly newGridSize: number;
  readonly onSelectNewGridSize: (size: number) => void;
  readonly onCreateNewLevel: () => void;
  readonly onCreateStarterDemo: () => void;
  readonly onSelectPreview: (item: StoredLevel) => void;
}

/**
 * Переиспользуемый раздел «Моя библиотека» на базе единой `LevelListCard`:
 * верхняя панель создания карт (`6×6..20×20` / демо) и чистый список карточек без кнопок действий —
 * тап по карточке открывает окно предпросмотра (`LevelPreviewOverlay`) со всеми действиями.
 */
export const MyLevelsSection: React.FC<MyLevelsSectionProps> = ({
  levels,
  currentLevelId,
  newGridSize,
  onSelectNewGridSize,
  onCreateNewLevel,
  onCreateStarterDemo,
  onSelectPreview,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const { page, totalPages, pageItems, listRef, goToPage } = usePagination(
    levels,
    LEVELS_PAGE_SIZE,
  );

  return (
    <View style={styles.container}>
      <View style={styles.newLevelBox}>
        <View style={styles.gridSizeRow}>
          <Text style={styles.gridSizeLabel}>{t.levelsModal.gridLabel}</Text>
          {NEW_LEVEL_PRESETS.map((sz) => (
            <UiChip
              key={sz}
              size="sm"
              active={newGridSize === sz}
              onPress={() => onSelectNewGridSize(sz)}
              label={`${sz}×${sz}`}
            />
          ))}
        </View>

        <View style={styles.newButtonsRow}>
          <UiButton
            flex
            size="md"
            variant="primary"
            onPress={onCreateNewLevel}
            label={t.levelsModal.createNewBtn}
          />
          <UiButton
            size="md"
            variant="secondary"
            onPress={onCreateStarterDemo}
            label={t.levelsModal.createDemoBtn}
          />
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={pageItems}
        keyExtractor={(item) => item.id}
        style={styles.levelsList}
        contentContainerStyle={styles.levelsListContent}
        renderItem={({ item }) => {
          const isCurrent = item.id === currentLevelId;
          const usedDims = getUsedLevelDimensions(item.data);

          return (
            <LevelListCard
              level={item.data}
              title={item.title}
              metaText={t.levelsModal.cardMeta({
                width: usedDims.cols,
                height: usedDims.rows,
                tilesCount: item.data.tiles.length,
                repeatersCount: item.data.repeaters.length,
                maxCable:
                  item.data.hardcoreMode && item.data.maxCableLength
                    ? item.data.maxCableLength
                    : null,
                formattedDate: formatStoredLevelDate(item.updatedAt),
              })}
              accentVariant={isCurrent ? 'current' : null}
              badge={
                isCurrent
                  ? { label: t.levelsModal.currentBadge, variant: 'current' }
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
    newLevelBox: {
      padding: SPACING.lg,
      borderBottomWidth: BORDERS.strong,
      borderBottomColor: shell.borderStrong,
      gap: GAP.md,
      backgroundColor: shell.bg,
    },
    gridSizeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.sm,
    },
    gridSizeLabel: {
      ...TYPOGRAPHY.sectionLabel,
      color: shell.textPrimary,
      marginRight: SPACING.xs,
    },
    newButtonsRow: {
      flexDirection: 'row',
      gap: GAP.md,
    },
    levelsList: {
      flex: 1,
      minHeight: 0,
    },
    levelsListContent: {
      padding: SPACING.lg,
      gap: GAP.lg,
    },
  });
}
