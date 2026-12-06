import React from 'react';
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
import { CHANNEL_COLORS, SWISS_COLORS } from '../../theme/swissTheme';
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
 * Модальное окно настроек текущего уровня:
 * ручной выбор размеров сетки (`4..10`), привязка выхода `EXIT` к сигнальному каналу `A/B/C`
 * и настройка лимита метража бухты в режиме сметы (`Hardcore`).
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
}) => (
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
      <View style={styles.settingsDialog}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>CABLIVERY · НАСТРОЙКИ</Text>
          <Pressable onPress={onClose} style={styles.modalCloseBtn}>
            <Text style={styles.modalCloseText}>✕</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.settingsBody}>
          <View style={styles.settingSection}>
            <Text style={styles.settingLabel}>
              ШИРИНА СЕТКИ (COLS): {editorLevel.width}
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
              ВЫСОТА СЕТКИ (ROWS): {editorLevel.height}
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
              ПРИВЯЗКА ВЫХОДА К КАНАЛУ (EXIT CHANNEL):
            </Text>
            <Text style={styles.settingHint}>
              Если выбран канал, EXIT откроется только при активном канале кнопки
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
                  НЕТ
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
                      КАНАЛ {ch}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.settingSection}>
            <View style={styles.hardcoreRow}>
              <View style={styles.hardcoreLabelCol}>
                <Text style={styles.settingLabel}>РЕЖИМ СМЕТЫ (HARDCORE)</Text>
                <Text style={styles.settingHint}>
                  Ограничивает метраж бухты оптоволокна в игре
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
                    ВЫКЛ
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
                    ВКЛ
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          <View style={styles.settingSection}>
            <Text style={styles.settingLabel}>
              ЛИМИТ МЕТРОВ БУХТЫ (MAX CABLE LENGTH):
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
                placeholder="Без лимита"
                placeholderTextColor="#8C8C84"
                style={styles.cableTextInput}
              />

              <Text style={styles.meterUnitText}>М</Text>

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
            <Text style={styles.settingsDoneText}>ГОТОВО</Text>
          </Pressable>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>
);

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 17, 17, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  settingsDialog: {
    maxHeight: '84%',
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
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
  },
  settingHint: {
    fontSize: 10,
    fontWeight: '600',
    color: '#5B5B55',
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
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    alignItems: 'center',
  },
  axisChipActive: {
    backgroundColor: SWISS_COLORS.ink,
  },
  channelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1.8,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  channelColorDot: {
    width: 10,
    height: 10,
    borderWidth: 1.4,
    borderColor: SWISS_COLORS.ink,
  },
  axisChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
  },
  axisChipTextActive: {
    color: SWISS_COLORS.white,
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
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  modeBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: SWISS_COLORS.white,
  },
  modeBtnActive: {
    backgroundColor: SWISS_COLORS.ink,
  },
  modeBtnText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: SWISS_COLORS.ink,
  },
  modeBtnTextActive: {
    color: SWISS_COLORS.white,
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
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  stepBtnText: {
    fontSize: 12,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
  },
  cableTextInput: {
    flex: 1,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    paddingVertical: 6,
    paddingHorizontal: 10,
    fontSize: 14,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    textAlign: 'center',
  },
  meterUnitText: {
    fontSize: 12,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    marginHorizontal: 2,
  },
  settingsDoneBtn: {
    paddingVertical: 11,
    backgroundColor: SWISS_COLORS.ink,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
    marginTop: 4,
  },
  settingsDoneText: {
    color: SWISS_COLORS.white,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
});

