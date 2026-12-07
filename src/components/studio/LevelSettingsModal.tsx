import React, { useMemo } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LevelData, SignalChannel } from '../../types/game';
import { BOARD_COLORS, CHANNEL_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { useModalSheetMaxHeight } from './useModalSheetMaxHeight';
import { ALL_SIGNAL_CHANNELS } from '../../core';

const ALL_AXIS_SIZES = [4, 5, 6, 7, 8, 9, 10] as const;

export interface LevelSettingsModalProps {
  readonly visible: boolean;
  readonly editorLevel: LevelData;
  readonly maxCableDraft: string;
  readonly onClose: () => void;
  readonly onChangeGridDimension: (cols: number, rows: number) => void;
  readonly onChangeExitChannel: (channel: SignalChannel | null) => void;
  readonly onToggleHardcoreMode: (enabled: boolean) => void;
  readonly onUpdateMaxCableDraft: (text: string) => void;
  readonly onStepMaxCable: (delta: number) => void;
}

/**
 * Модальное окно параметров текущего уровня в конструкторе `EDIT`:
 * ручной выбор размеров сетки (`4..10`), привязка терминала выхода к сигнальному каналу `A/B/C`
 * и настройка лимита метража бухты в режиме сметы.
 */
export const LevelSettingsModal: React.FC<LevelSettingsModalProps> = ({
  visible,
  editorLevel,
  maxCableDraft,
  onClose,
  onChangeGridDimension,
  onChangeExitChannel,
  onToggleHardcoreMode,
  onUpdateMaxCableDraft,
  onStepMaxCable,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const sheetMaxHeight = useModalSheetMaxHeight(0.84);
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalBackdrop}
      >
        <View style={[styles.settingsDialog, { maxHeight: sheetMaxHeight }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{t.levelSettingsModal.title}</Text>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.settingsBody}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>
                {t.levelSettingsModal.gridWidthLabel(editorLevel.width)}
              </Text>
              <View style={styles.axisChipRow}>
                {ALL_AXIS_SIZES.map((col) => (
                  <Pressable
                    key={`col-${col}`}
                    onPress={() =>
                      onChangeGridDimension(col, editorLevel.height)
                    }
                    style={[
                      styles.axisChip,
                      editorLevel.width === col && styles.axisChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.axisChipText,
                        editorLevel.width === col && styles.axisChipTextActive,
                      ]}
                    >
                      {col}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>
                {t.levelSettingsModal.gridHeightLabel(editorLevel.height)}
              </Text>
              <View style={styles.axisChipRow}>
                {ALL_AXIS_SIZES.map((row) => (
                  <Pressable
                    key={`row-${row}`}
                    onPress={() =>
                      onChangeGridDimension(editorLevel.width, row)
                    }
                    style={[
                      styles.axisChip,
                      editorLevel.height === row && styles.axisChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.axisChipText,
                        editorLevel.height === row && styles.axisChipTextActive,
                      ]}
                    >
                      {row}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>
                {t.levelSettingsModal.exitChannelLabel}
              </Text>
              <Text style={styles.settingHint}>
                {t.levelSettingsModal.exitChannelHint}
              </Text>
              <View style={styles.axisChipRow}>
                <Pressable
                  onPress={() => onChangeExitChannel(null)}
                  style={[
                    styles.channelChip,
                    !editorLevel.exitChannel && styles.axisChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.axisChipText,
                      !editorLevel.exitChannel && styles.axisChipTextActive,
                    ]}
                  >
                    {t.levelSettingsModal.channelNone}
                  </Text>
                </Pressable>

                {ALL_SIGNAL_CHANNELS.map((ch) => {
                  const selected = editorLevel.exitChannel === ch;
                  return (
                    <Pressable
                      key={`exit-ch-${ch}`}
                      onPress={() => onChangeExitChannel(ch)}
                      style={[
                        styles.channelChip,
                        selected && styles.axisChipActive,
                      ]}
                    >
                      <View
                        style={[
                          styles.channelColorDot,
                          { backgroundColor: CHANNEL_COLORS[ch] },
                        ]}
                      />
                      <Text
                        style={[
                          styles.axisChipText,
                          selected && styles.axisChipTextActive,
                        ]}
                      >
                        {t.levelSettingsModal.channelItem(ch)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.settingSection}>
              <View style={styles.hardcoreRow}>
                <View style={styles.hardcoreLabelCol}>
                  <Text style={styles.settingLabel}>
                    {t.levelSettingsModal.hardcoreLabel}
                  </Text>
                  <Text style={styles.settingHint}>
                    {t.levelSettingsModal.hardcoreHint}
                  </Text>
                </View>

                <View style={styles.modeSwitch}>
                  <Pressable
                    onPress={() => onToggleHardcoreMode(false)}
                    style={[
                      styles.modeBtn,
                      !editorLevel.hardcoreMode && styles.modeBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        !editorLevel.hardcoreMode && styles.modeBtnTextActive,
                      ]}
                    >
                      {t.levelSettingsModal.toggleOff}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onToggleHardcoreMode(true)}
                    style={[
                      styles.modeBtn,
                      editorLevel.hardcoreMode && styles.modeBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        editorLevel.hardcoreMode && styles.modeBtnTextActive,
                      ]}
                    >
                      {t.levelSettingsModal.toggleOn}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>

            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>
                {t.levelSettingsModal.maxCableLabel}
              </Text>
              <View style={styles.cableInputRow}>
                <Pressable
                  onPress={() => onStepMaxCable(-1)}
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>−1</Text>
                </Pressable>

                <TextInput
                  value={maxCableDraft}
                  onChangeText={onUpdateMaxCableDraft}
                  keyboardType="number-pad"
                  placeholder={t.levelSettingsModal.noLimitPlaceholder}
                  placeholderTextColor={shellTheme.placeholder}
                  style={styles.cableTextInput}
                />

                <Text style={styles.meterUnitText}>
                  {t.levelSettingsModal.meterUnit}
                </Text>

                <Pressable
                  onPress={() => onStepMaxCable(1)}
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>+1</Text>
                </Pressable>

                <Pressable
                  onPress={() => onStepMaxCable(5)}
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>+5</Text>
                </Pressable>
              </View>
            </View>

            <Pressable onPress={onClose} style={styles.settingsDoneBtn}>
              <Text style={styles.settingsDoneText}>
                {t.levelSettingsModal.doneBtn}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    modalBackdrop: {
      flex: 1,
      backgroundColor: shell.backdrop,
      justifyContent: 'center',
      padding: 16,
    },
    settingsDialog: {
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
    },
    modalTitle: {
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
    scrollArea: {
      flexGrow: 0,
      flexShrink: 1,
    },
    settingsBody: {
      padding: 14,
      gap: 14,
    },
    settingSection: {
      gap: 7,
    },
    settingLabel: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    settingHint: {
      fontSize: 10,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    axisChipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    axisChip: {
      minWidth: 36,
      paddingVertical: 6,
      paddingHorizontal: 8,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      alignItems: 'center',
    },
    axisChipActive: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    channelChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    channelColorDot: {
      width: 10,
      height: 10,
      borderWidth: 1.4,
      borderColor: BOARD_COLORS.ink,
    },
    axisChipText: {
      fontSize: 12,
      fontWeight: '800',
      color: shell.textPrimary,
    },
    axisChipTextActive: {
      color: shell.accentText,
    },
    hardcoreRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    hardcoreLabelCol: {
      flex: 1,
      gap: 2,
    },
    modeSwitch: {
      flexDirection: 'row',
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    modeBtn: {
      paddingVertical: 5,
      paddingHorizontal: 10,
      backgroundColor: shell.surface,
    },
    modeBtnActive: {
      backgroundColor: shell.accentFill,
    },
    modeBtnText: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: shell.textPrimary,
    },
    modeBtnTextActive: {
      color: shell.accentText,
    },
    cableInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    stepBtn: {
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    stepBtnText: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    cableTextInput: {
      flex: 1,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
      paddingVertical: 6,
      paddingHorizontal: 10,
      fontSize: 14,
      fontWeight: '800',
      color: shell.textPrimary,
      textAlign: 'center',
    },
    meterUnitText: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.textPrimary,
      marginHorizontal: 2,
    },
    settingsDoneBtn: {
      paddingVertical: 11,
      backgroundColor: shell.accentFill,
      borderWidth: 2,
      borderColor: shell.accentFill,
      alignItems: 'center',
      marginTop: 4,
    },
    settingsDoneText: {
      color: shell.accentText,
      fontSize: 12,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
  });
}
