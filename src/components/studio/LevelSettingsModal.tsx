import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LevelData, SignalChannel } from '../../types/game';
import {
  BOARD_COLORS,
  CHANNEL_COLORS,
  ShellTheme,
} from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import {
  ALL_SIGNAL_CHANNELS,
  MAX_GRID_SIZE,
  MIN_GRID_SIZE,
  computeSafeMinGridBounds,
} from '../../core';
import { ModalShell } from './ModalShell';
import { SwissIntSlider } from './SwissIntSlider';

export interface LevelSettingsModalProps {
  readonly visible: boolean;
  readonly editorLevel: LevelData;
  readonly maxCableDraft: string;
  readonly maxUndosDraft: string;
  readonly onClose: () => void;
  readonly onChangeGridDimension: (
    cols: number,
    rows: number,
    allowCrop?: boolean,
  ) => void;
  readonly onChangeExitChannel: (channel: SignalChannel | null) => void;
  readonly onToggleHardcoreMode: (enabled: boolean) => void;
  readonly onUpdateMaxCableDraft: (text: string) => void;
  readonly onStepMaxCable: (delta: number) => void;
  readonly onToggleUnlimitedUndos: (enabled: boolean) => void;
  readonly onUpdateMaxUndosDraft: (text: string) => void;
  readonly onStepMaxUndos: (delta: number) => void;
}

const EXIT_CHANNEL_OPTIONS: readonly (SignalChannel | null)[] = [
  null,
  ...ALL_SIGNAL_CHANNELS,
];

/**
 * Модальное окно параметров текущего уровня в конструкторе `EDIT` на общем каркасе `ModalShell`:
 * два ползунка размеров сетки (`4..20`) с защитой занятых клеток и визуальным выделением
 * недоступной зоны, чекбокс принудительной обрезки, выпадающий список привязки выхода к цветной
 * кнопке и настройка лимита метража бухты в режиме сметы.
 */
export const LevelSettingsModal: React.FC<LevelSettingsModalProps> = ({
  visible,
  editorLevel,
  maxCableDraft,
  maxUndosDraft,
  onClose,
  onChangeGridDimension,
  onChangeExitChannel,
  onToggleHardcoreMode,
  onUpdateMaxCableDraft,
  onStepMaxCable,
  onToggleUnlimitedUndos,
  onUpdateMaxUndosDraft,
  onStepMaxUndos,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const [allowCropOccupied, setAllowCropOccupied] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // При каждом закрытии модалки сбрасываем галочку обрезки в безопасное положение `false`
  useEffect(() => {
    if (!visible) {
      setAllowCropOccupied(false);
      setDropdownOpen(false);
    }
  }, [visible]);

  const safeMinBounds = useMemo(
    () => computeSafeMinGridBounds(editorLevel),
    [editorLevel],
  );
  const minAllowedCols = allowCropOccupied
    ? MIN_GRID_SIZE
    : safeMinBounds.minCols;
  const minAllowedRows = allowCropOccupied
    ? MIN_GRID_SIZE
    : safeMinBounds.minRows;

  const currentChannelLabel = editorLevel.exitChannel
    ? t.levelSettingsModal.channelItem(editorLevel.exitChannel)
    : t.levelSettingsModal.channelNone;

  return (
    <ModalShell
      visible={visible}
      animationType="fade"
      title={t.levelSettingsModal.title}
      onClose={onClose}
      scrollable
      keyboardAvoiding
      maxHeightFraction={0.84}
      contentContainerStyle={styles.settingsBody}
      primaryCloseAction={{
        label: t.levelSettingsModal.doneBtn,
        onPress: onClose,
      }}
    >
      <SwissIntSlider
        label={t.levelSettingsModal.gridWidthLabel}
        value={editorLevel.width}
        min={MIN_GRID_SIZE}
        max={MAX_GRID_SIZE}
        minAllowed={minAllowedCols}
        shellTheme={shellTheme}
        onChange={(nextCols) =>
          onChangeGridDimension(nextCols, editorLevel.height, allowCropOccupied)
        }
      />

      <SwissIntSlider
        label={t.levelSettingsModal.gridHeightLabel}
        value={editorLevel.height}
        min={MIN_GRID_SIZE}
        max={MAX_GRID_SIZE}
        minAllowed={minAllowedRows}
        shellTheme={shellTheme}
        onChange={(nextRows) =>
          onChangeGridDimension(editorLevel.width, nextRows, allowCropOccupied)
        }
      />

      <Pressable
        onPress={() => setAllowCropOccupied((prev) => !prev)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: allowCropOccupied }}
        style={({ pressed }) => [
          styles.cropCheckboxRow,
          allowCropOccupied && styles.cropCheckboxRowActive,
          pressed && styles.btnPressed,
        ]}
      >
        <View
          style={[
            styles.checkboxBox,
            allowCropOccupied && styles.checkboxBoxChecked,
          ]}
        >
          {allowCropOccupied && <Text style={styles.checkboxMark}>✓</Text>}
        </View>
        <Text style={styles.cropCheckboxLabel}>
          {t.levelSettingsModal.allowCropOccupiedLabel}
        </Text>
      </Pressable>

      <View style={styles.settingSection}>
        <Text style={styles.settingLabel}>
          {t.levelSettingsModal.exitChannelLabel}
        </Text>
        <Text style={styles.settingHint}>
          {t.levelSettingsModal.exitChannelHint}
        </Text>

        <View style={styles.dropdownWrap}>
          <Pressable
            onPress={() => setDropdownOpen((prev) => !prev)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.dropdownTrigger,
              pressed && styles.btnPressed,
            ]}
          >
            <View style={styles.dropdownOptionLeft}>
              {editorLevel.exitChannel ? (
                <View
                  style={[
                    styles.channelColorDot,
                    { backgroundColor: CHANNEL_COLORS[editorLevel.exitChannel] },
                  ]}
                />
              ) : (
                <View style={styles.channelNoneDot} />
              )}
              <Text style={styles.dropdownTriggerText}>
                {currentChannelLabel}
              </Text>
            </View>
            <Text style={styles.dropdownChevron}>
              {dropdownOpen ? '▴' : '▾'}
            </Text>
          </Pressable>

          {dropdownOpen && (
            <View style={styles.dropdownList}>
              {EXIT_CHANNEL_OPTIONS.map((option) => {
                const selected = editorLevel.exitChannel === option;
                const optionLabel = option
                  ? t.levelSettingsModal.channelItem(option)
                  : t.levelSettingsModal.channelNone;
                return (
                  <Pressable
                    key={option ?? 'NONE'}
                    onPress={() => {
                      onChangeExitChannel(option);
                      setDropdownOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.dropdownOptionRow,
                      selected && styles.dropdownOptionRowActive,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <View style={styles.dropdownOptionLeft}>
                      {option ? (
                        <View
                          style={[
                            styles.channelColorDot,
                            { backgroundColor: CHANNEL_COLORS[option] },
                          ]}
                        />
                      ) : (
                        <View
                          style={[
                            styles.channelNoneDot,
                            selected && styles.channelNoneDotActive,
                          ]}
                        />
                      )}
                      <Text
                        style={[
                          styles.dropdownOptionText,
                          selected && styles.dropdownOptionTextActive,
                        ]}
                      >
                        {optionLabel}
                      </Text>
                    </View>
                    {selected && <Text style={styles.dropdownCheck}>✓</Text>}
                  </Pressable>
                );
              })}
            </View>
          )}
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

          <Pressable onPress={() => onStepMaxCable(1)} style={styles.stepBtn}>
            <Text style={styles.stepBtnText}>+1</Text>
          </Pressable>

          <Pressable onPress={() => onStepMaxCable(5)} style={styles.stepBtn}>
            <Text style={styles.stepBtnText}>+5</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.settingSection}>
        <View style={styles.hardcoreRow}>
          <View style={styles.hardcoreLabelCol}>
            <Text style={styles.settingLabel}>
              {t.levelSettingsModal.unlimitedUndosLabel}
            </Text>
            <Text style={styles.settingHint}>
              {t.levelSettingsModal.unlimitedUndosHint}
            </Text>
          </View>

          <View style={styles.modeSwitch}>
            <Pressable
              onPress={() => onToggleUnlimitedUndos(false)}
              style={[
                styles.modeBtn,
                !editorLevel.unlimitedUndos && styles.modeBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  !editorLevel.unlimitedUndos && styles.modeBtnTextActive,
                ]}
              >
                {t.levelSettingsModal.toggleOff}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onToggleUnlimitedUndos(true)}
              style={[
                styles.modeBtn,
                editorLevel.unlimitedUndos && styles.modeBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  editorLevel.unlimitedUndos && styles.modeBtnTextActive,
                ]}
              >
                {t.levelSettingsModal.toggleOn}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {!editorLevel.unlimitedUndos && (
        <View style={styles.settingSection}>
          <Text style={styles.settingLabel}>
            {t.levelSettingsModal.maxUndosLabel}
          </Text>
          <View style={styles.cableInputRow}>
            <Pressable
              onPress={() => onStepMaxUndos(-1)}
              style={styles.stepBtn}
            >
              <Text style={styles.stepBtnText}>−1</Text>
            </Pressable>

            <TextInput
              value={maxUndosDraft}
              onChangeText={onUpdateMaxUndosDraft}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={shellTheme.placeholder}
              style={styles.cableTextInput}
            />

            <Text style={styles.meterUnitText}>
              {t.levelSettingsModal.undoUnit}
            </Text>

            <Pressable
              onPress={() => onStepMaxUndos(1)}
              style={styles.stepBtn}
            >
              <Text style={styles.stepBtnText}>+1</Text>
            </Pressable>

            <Pressable
              onPress={() => onStepMaxUndos(5)}
              style={styles.stepBtn}
            >
              <Text style={styles.stepBtnText}>+5</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    settingsBody: {
      padding: 14,
      gap: 14,
    },
    cropCheckboxRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    cropCheckboxRowActive: {
      borderColor: BOARD_COLORS.orangePortal,
    },
    checkboxBox: {
      width: 17,
      height: 17,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxBoxChecked: {
      backgroundColor: BOARD_COLORS.orangePortal,
      borderColor: BOARD_COLORS.orangePortal,
    },
    checkboxMark: {
      fontSize: 11,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      lineHeight: 13,
    },
    cropCheckboxLabel: {
      flex: 1,
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.3,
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
    dropdownWrap: {
      marginTop: 2,
    },
    dropdownTrigger: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 11,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    dropdownOptionLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      flex: 1,
    },
    dropdownTriggerText: {
      fontSize: 12,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.3,
    },
    dropdownChevron: {
      fontSize: 13,
      fontWeight: '900',
      color: shell.textSecondary,
    },
    dropdownList: {
      borderWidth: 2,
      borderTopWidth: 0,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    dropdownOptionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingVertical: 9,
      paddingHorizontal: 11,
      borderTopWidth: 1,
      borderTopColor: shell.border,
      backgroundColor: shell.surface,
    },
    dropdownOptionRowActive: {
      backgroundColor: shell.accentFill,
    },
    dropdownOptionText: {
      fontSize: 12,
      fontWeight: '700',
      color: shell.textPrimary,
    },
    dropdownOptionTextActive: {
      color: shell.accentText,
      fontWeight: '900',
    },
    dropdownCheck: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.accentText,
    },
    channelColorDot: {
      width: 13,
      height: 13,
      borderWidth: 1.6,
      borderColor: BOARD_COLORS.ink,
    },
    channelNoneDot: {
      width: 13,
      height: 13,
      borderWidth: 1.6,
      borderStyle: 'dashed',
      borderColor: shell.textSecondary,
      backgroundColor: 'transparent',
    },
    channelNoneDotActive: {
      borderColor: shell.accentText,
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
  });
}
