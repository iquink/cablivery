import React, { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { StoredLevel } from '../../types/game';
import { ShellTheme } from '../../theme/swissTheme';
import { getUsedLevelDimensions } from '../../core';
import { useAppPreferences } from '../../i18n';
import { usePagination } from '../../hooks/usePagination';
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
            <Pressable
              key={sz}
              onPress={() => onSelectNewGridSize(sz)}
              style={[
                styles.sizeChip,
                newGridSize === sz && styles.sizeChipActive,
              ]}
            >
              <Text
                style={[
                  styles.sizeChipText,
                  newGridSize === sz && styles.sizeChipTextActive,
                ]}
              >
                {sz}×{sz}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.newButtonsRow}>
          <Pressable
            onPress={onCreateNewLevel}
            style={({ pressed }) => [
              styles.newLevelPrimaryBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.newLevelPrimaryText}>
              {t.levelsModal.createNewBtn}
            </Text>
          </Pressable>

          <Pressable
            onPress={onCreateStarterDemo}
            style={({ pressed }) => [
              styles.demoRestoreBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.demoRestoreText}>
              {t.levelsModal.createDemoBtn}
            </Text>
          </Pressable>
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
    btnPressed: {
      opacity: 0.72,
    },
    newLevelBox: {
      padding: 12,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      gap: 8,
      backgroundColor: shell.bg,
    },
    gridSizeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    gridSizeLabel: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.6,
      marginRight: 4,
    },
    sizeChip: {
      paddingVertical: 4,
      paddingHorizontal: 9,
      borderWidth: 1.5,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    sizeChipActive: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    sizeChipText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
    },
    sizeChipTextActive: {
      color: shell.accentText,
    },
    newButtonsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    newLevelPrimaryBtn: {
      flex: 1,
      paddingVertical: 10,
      backgroundColor: shell.accentFill,
      borderWidth: 2,
      borderColor: shell.accentFill,
      alignItems: 'center',
    },
    newLevelPrimaryText: {
      color: shell.accentText,
      fontSize: 12,
      fontWeight: '900',
      letterSpacing: 0.7,
    },
    demoRestoreBtn: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      backgroundColor: shell.surface,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      alignItems: 'center',
    },
    demoRestoreText: {
      color: shell.textPrimary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.5,
    },
    levelsList: {
      flex: 1,
      minHeight: 0,
    },
    levelsListContent: {
      padding: 12,
      gap: 10,
    },
  });
}
