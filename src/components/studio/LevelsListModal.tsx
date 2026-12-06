import React, { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StoredLevel, StudioMode } from '../../types/game';
import { SWISS_COLORS } from '../../theme/swissTheme';
import { MiniLevelPreview } from '../preview/MiniLevelPreview';

const NEW_LEVEL_PRESETS = [4, 6, 8, 10] as const;

function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export interface LevelsListModalProps {
  readonly visible: boolean;
  readonly levels: readonly StoredLevel[];
  readonly currentLevelId: string;
  readonly newGridSize: number;
  readonly onClose: () => void;
  readonly onSelectNewGridSize: (size: number) => void;
  readonly onCreateNewLevel: () => void;
  readonly onCreateStarterDemo: () => void;
  readonly onSelectLevel: (item: StoredLevel, mode: StudioMode) => void;
  readonly onRenameLevel: (item: StoredLevel, newTitle: string) => void;
  readonly onDuplicateLevel: (id: string) => void;
  readonly onDeleteLevel: (id: string) => void;
}

/**
 * Модальное окно локальной коллекции уровней («Мои уровни»):
 * создание пустых уровней (`4×4..10×10`), добавление демо-уровня, запуск в `PLAY`/`EDIT`,
 * встроенное переименование, клонирование и удаление.
 */
export const LevelsListModal: React.FC<LevelsListModalProps> = ({
  visible,
  levels,
  currentLevelId,
  newGridSize,
  onClose,
  onSelectNewGridSize,
  onCreateNewLevel,
  onCreateStarterDemo,
  onSelectLevel,
  onRenameLevel,
  onDuplicateLevel,
  onDeleteLevel,
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');

  const commitRename = (item: StoredLevel) => {
    const clean = renameDraft.trim();
    setRenamingId(null);
    if (clean && clean !== item.title) {
      onRenameLevel(item, clean);
    }
  };

  const handleClose = () => {
    setRenamingId(null);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalBackdrop}
      >
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              CABLIVERY · МОИ УРОВНИ ({levels.length})
            </Text>
            <Pressable onPress={handleClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.newLevelBox}>
            <View style={styles.gridSizeRow}>
              <Text style={styles.gridSizeLabel}>СЕТКА:</Text>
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
                <Text style={styles.newLevelPrimaryText}>+ НОВЫЙ УРОВЕНЬ</Text>
              </Pressable>

              <Pressable
                onPress={onCreateStarterDemo}
                style={({ pressed }) => [
                  styles.demoRestoreBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.demoRestoreText}>+ ДЕМО</Text>
              </Pressable>
            </View>
          </View>

          <FlatList
            data={levels}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.levelsListContent}
            renderItem={({ item }) => {
              const isCurrent = item.id === currentLevelId;
              const isRenaming = renamingId === item.id;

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
                            placeholder="Название уровня"
                            style={styles.renameInput}
                            onSubmitEditing={() => commitRename(item)}
                          />
                          <Pressable
                            onPress={() => commitRename(item)}
                            style={styles.renameSaveBtn}
                          >
                            <Text style={styles.renameSaveText}>OK</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <View style={styles.levelCardTitleRow}>
                          <Text
                            numberOfLines={1}
                            style={styles.levelCardTitle}
                          >
                            {item.title}
                          </Text>
                          {isCurrent && (
                            <View style={styles.currentBadge}>
                              <Text style={styles.currentBadgeText}>
                                ТЕКУЩИЙ
                              </Text>
                            </View>
                          )}
                        </View>
                      )}

                      <Text style={styles.levelCardMeta}>
                        {item.data.width}×{item.data.height} ·{' '}
                        {item.data.tiles.length} пл.
                        {item.data.repeaters.length > 0
                          ? ` · ${item.data.repeaters.length} узл.`
                          : ''}
                        {item.data.hardcoreMode && item.data.maxCableLength
                          ? ` · ≤${item.data.maxCableLength}м`
                          : ''}{' '}
                        · изм. {formatShortDate(item.updatedAt)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.levelCardActions}>
                    <Pressable
                      onPress={() => onSelectLevel(item, 'PLAY')}
                      style={[styles.cardBtn, styles.cardBtnDark]}
                    >
                      <Text style={styles.cardBtnDarkText}>PLAY</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => onSelectLevel(item, 'EDIT')}
                      style={styles.cardBtn}
                    >
                      <Text style={styles.cardBtnText}>EDIT</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setRenamingId(item.id);
                        setRenameDraft(item.title);
                      }}
                      style={styles.cardBtn}
                    >
                      <Text style={styles.cardBtnText}>ИМЯ</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => onDuplicateLevel(item.id)}
                      style={styles.cardBtn}
                    >
                      <Text style={styles.cardBtnText}>КОПИЯ</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => onDeleteLevel(item.id)}
                      style={[styles.cardBtn, styles.cardBtnDanger]}
                    >
                      <Text style={styles.cardBtnDangerText}>УДАЛ.</Text>
                    </Pressable>
                  </View>
                </View>
              );
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  btnPressed: {
    opacity: 0.72,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 17, 17, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  modalSheet: {
    maxHeight: '86%',
    backgroundColor: SWISS_COLORS.paper,
    borderWidth: 2.5,
    borderColor: SWISS_COLORS.ink,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  modalTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.8,
  },
  modalCloseBtn: {
    width: 28,
    height: 28,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SWISS_COLORS.paper,
  },
  modalCloseText: {
    fontSize: 13,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
  },
  newLevelBox: {
    padding: 12,
    borderBottomWidth: 2,
    borderBottomColor: SWISS_COLORS.ink,
    gap: 8,
    backgroundColor: SWISS_COLORS.paper,
  },
  gridSizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gridSizeLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
    marginRight: 4,
  },
  sizeChip: {
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderWidth: 1.5,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  sizeChipActive: {
    backgroundColor: SWISS_COLORS.ink,
  },
  sizeChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
  },
  sizeChipTextActive: {
    color: SWISS_COLORS.white,
  },
  newButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  newLevelPrimaryBtn: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: SWISS_COLORS.ink,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
  },
  newLevelPrimaryText: {
    color: SWISS_COLORS.white,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  demoRestoreBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: SWISS_COLORS.white,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
  },
  demoRestoreText: {
    color: SWISS_COLORS.ink,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  levelsListContent: {
    padding: 12,
    gap: 10,
  },
  levelCard: {
    backgroundColor: SWISS_COLORS.white,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    padding: 10,
    gap: 9,
  },
  levelCardCurrent: {
    borderLeftWidth: 6,
    borderLeftColor: SWISS_COLORS.orangePortal,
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
    color: SWISS_COLORS.ink,
  },
  currentBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    backgroundColor: SWISS_COLORS.ink,
  },
  currentBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: SWISS_COLORS.white,
    letterSpacing: 0.5,
  },
  levelCardMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5C5C56',
  },
  renameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  renameInput: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '700',
    color: SWISS_COLORS.ink,
  },
  renameSaveBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    backgroundColor: SWISS_COLORS.ink,
  },
  renameSaveText: {
    color: SWISS_COLORS.white,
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
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
  },
  cardBtnDark: {
    backgroundColor: SWISS_COLORS.ink,
  },
  cardBtnDanger: {
    borderColor: SWISS_COLORS.redTop,
    backgroundColor: SWISS_COLORS.white,
  },
  cardBtnText: {
    fontSize: 10,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.4,
  },
  cardBtnDarkText: {
    fontSize: 10,
    fontWeight: '800',
    color: SWISS_COLORS.white,
    letterSpacing: 0.4,
  },
  cardBtnDangerText: {
    fontSize: 10,
    fontWeight: '800',
    color: SWISS_COLORS.redTop,
    letterSpacing: 0.4,
  },
});

