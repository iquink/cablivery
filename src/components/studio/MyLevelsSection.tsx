import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StoredLevel, StudioMode } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { getUsedLevelDimensions } from '../../core';
import { useAppPreferences } from '../../i18n';
import { usePagination } from '../../hooks/usePagination';
import { MiniLevelPreview } from '../preview/MiniLevelPreview';
import { PaginationBar } from './PaginationBar';

const NEW_LEVEL_PRESETS = [6, 10, 14, 20] as const;

/** Карточки локальных уровней высокие (панель действий редактора), поэтому на странице их немного. */
const LEVELS_PAGE_SIZE = 5;

function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export interface MyLevelsSectionProps {
  readonly isActive: boolean;
  readonly levels: readonly StoredLevel[];
  readonly currentLevelId: string;
  readonly newGridSize: number;
  readonly onSelectNewGridSize: (size: number) => void;
  readonly onCreateNewLevel: () => void;
  readonly onCreateStarterDemo: () => void;
  readonly onSelectLevel: (item: StoredLevel, mode: StudioMode) => void;
  readonly onPublishLevel: (item: StoredLevel) => void;
  readonly onRenameLevel: (item: StoredLevel, newTitle: string) => void;
  readonly onDuplicateLevel: (id: string) => void;
  readonly onDeleteLevel: (id: string) => void;
}

/**
 * Переиспользуемый раздел «Мои уровни»:
 * сохраняет полный сценарий работы с локальной мастерской и редактором
 * (создание 6×6..20×20, добавление демо, запуск в PLAY/EDIT, публикация, переименование, клон и удаление).
 */
export const MyLevelsSection: React.FC<MyLevelsSectionProps> = ({
  isActive,
  levels,
  currentLevelId,
  newGridSize,
  onSelectNewGridSize,
  onCreateNewLevel,
  onCreateStarterDemo,
  onSelectLevel,
  onPublishLevel,
  onRenameLevel,
  onDuplicateLevel,
  onDeleteLevel,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const { page, totalPages, pageItems, listRef, goToPage } = usePagination(
    levels,
    LEVELS_PAGE_SIZE,
  );

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');

  useEffect(() => {
    if (!isActive) {
      setRenamingId(null);
    }
  }, [isActive]);

  const commitRename = (item: StoredLevel) => {
    const clean = renameDraft.trim();
    setRenamingId(null);
    if (clean && clean !== item.title) {
      onRenameLevel(item, clean);
    }
  };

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
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.levelsListContent}
        renderItem={({ item }) => {
          const isCurrent = item.id === currentLevelId;
          const isRenaming = renamingId === item.id;
          const usedDims = getUsedLevelDimensions(item.data);

          return (
            <View
              style={[
                styles.levelCard,
                isCurrent && styles.levelCardCurrent,
              ]}
            >
              <View style={styles.levelCardTop}>
                <MiniLevelPreview level={item.data} size={54} />

                <View style={styles.levelCardInfo}>
                  {isRenaming ? (
                    <View style={styles.renameRow}>
                      <TextInput
                        value={renameDraft}
                        onChangeText={setRenameDraft}
                        autoFocus
                        selectTextOnFocus
                        placeholder={t.levelsModal.renamePlaceholder}
                        placeholderTextColor={shellTheme.placeholder}
                        style={styles.renameInput}
                        onSubmitEditing={() => commitRename(item)}
                      />
                      <Pressable
                        onPress={() => commitRename(item)}
                        style={styles.renameSaveBtn}
                      >
                        <Text style={styles.renameSaveText}>
                          {t.levelsModal.renameConfirmBtn}
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.levelCardTitleRow}>
                      <Text numberOfLines={1} style={styles.levelCardTitle}>
                        {item.title}
                      </Text>
                      {isCurrent && (
                        <View style={styles.currentBadge}>
                          <Text style={styles.currentBadgeText}>
                            {t.levelsModal.currentBadge}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

                  <Text style={styles.levelCardMeta}>
                    {t.levelsModal.cardMeta({
                      width: usedDims.cols,
                      height: usedDims.rows,
                      tilesCount: item.data.tiles.length,
                      repeatersCount: item.data.repeaters.length,
                      maxCable:
                        item.data.hardcoreMode && item.data.maxCableLength
                          ? item.data.maxCableLength
                          : null,
                      formattedDate: formatShortDate(item.updatedAt),
                    })}
                  </Text>
                </View>
              </View>

              <View style={styles.levelCardActions}>
                <Pressable
                  onPress={() => onSelectLevel(item, 'PLAY')}
                  style={[styles.cardBtn, styles.cardBtnDark]}
                >
                  <Text style={styles.cardBtnDarkText}>
                    {t.levelsModal.playAction}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => onSelectLevel(item, 'EDIT')}
                  style={styles.cardBtn}
                >
                  <Text style={styles.cardBtnText}>
                    {t.levelsModal.editAction}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => onPublishLevel(item)}
                  style={styles.cardBtn}
                >
                  <Text style={styles.cardBtnText}>
                    {t.levelsModal.publishAction}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setRenamingId(item.id);
                    setRenameDraft(item.title);
                  }}
                  style={styles.cardBtn}
                >
                  <Text style={styles.cardBtnText}>
                    {t.levelsModal.renameAction}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => onDuplicateLevel(item.id)}
                  style={styles.cardBtn}
                >
                  <Text style={styles.cardBtnText}>
                    {t.levelsModal.duplicateAction}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => onDeleteLevel(item.id)}
                  style={[styles.cardBtn, styles.cardBtnDanger]}
                >
                  <Text style={styles.cardBtnDangerText}>
                    {t.levelsModal.deleteAction}
                  </Text>
                </Pressable>
              </View>
            </View>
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
      flexShrink: 1,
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
      flexGrow: 0,
      flexShrink: 1,
    },
    levelsListContent: {
      padding: 12,
      gap: 10,
    },
    levelCard: {
      backgroundColor: shell.surface,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      padding: 10,
      gap: 9,
    },
    levelCardCurrent: {
      borderLeftWidth: 6,
      borderLeftColor: BOARD_COLORS.orangePortal,
    },
    levelCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    levelCardInfo: {
      flex: 1,
      gap: 4,
    },
    levelCardTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    levelCardTitle: {
      flexShrink: 1,
      fontSize: 14,
      fontWeight: '800',
      color: shell.textPrimary,
    },
    currentBadge: {
      paddingHorizontal: 5,
      paddingVertical: 2,
      backgroundColor: shell.accentFill,
    },
    currentBadgeText: {
      fontSize: 9,
      fontWeight: '800',
      color: shell.accentText,
      letterSpacing: 0.5,
    },
    levelCardMeta: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    renameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    renameInput: {
      flex: 1,
      borderWidth: 1.5,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
      paddingHorizontal: 8,
      paddingVertical: 4,
      fontSize: 13,
      fontWeight: '700',
      color: shell.textPrimary,
    },
    renameSaveBtn: {
      paddingHorizontal: 9,
      paddingVertical: 5,
      backgroundColor: shell.accentFill,
    },
    renameSaveText: {
      color: shell.accentText,
      fontSize: 11,
      fontWeight: '800',
    },
    levelCardActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 5,
    },
    cardBtn: {
      paddingVertical: 5,
      paddingHorizontal: 8,
      borderWidth: 1.5,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
    },
    cardBtnDark: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    cardBtnDanger: {
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
    },
    cardBtnText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.4,
    },
    cardBtnDarkText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.accentText,
      letterSpacing: 0.4,
    },
    cardBtnDangerText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.dangerText,
      letterSpacing: 0.4,
    },
  });
}
