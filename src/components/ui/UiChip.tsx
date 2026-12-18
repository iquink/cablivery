import React, { useMemo } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  ViewStyle,
} from 'react-native';
import {
  BORDERS,
  CONTROL_HEIGHTS,
  CONTROL_PADDING_X,
  GAP,
  INTERACTION,
  RADII,
  ShellTheme,
  TYPOGRAPHY,
} from '../../theme';
import { useAppPreferences } from '../../i18n';
import { UiCompactControlSize } from './types';

export type UiChipSize = UiCompactControlSize;

export interface UiChipProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly size?: UiChipSize;
  readonly flex?: boolean;
  readonly iconLeft?: React.ReactNode;
  /** Необязательный цветовой акцент активного состояния (например, каналы A/B/C или порталы). */
  readonly activeColor?: string;
  readonly activeTextColor?: string;
  readonly accessibilityLabel?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly textStyle?: StyleProp<TextStyle>;
}

/**
 * Единый интерактивный чип / переключатель для вкладок, фильтров, каналов `A/B/C`,
 * пагинации, размеров сетки и инструментов палитры.
 */
export const UiChip: React.FC<UiChipProps> = ({
  label,
  onPress,
  active = false,
  disabled = false,
  size = 'sm',
  flex = false,
  iconLeft,
  activeColor,
  activeTextColor,
  accessibilityLabel,
  style,
  textStyle,
}) => {
  const { shellTheme } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const height =
    size === 'md' ? CONTROL_HEIGHTS.chipMd : CONTROL_HEIGHTS.chipSm;
  const paddingHorizontal =
    size === 'md' ? CONTROL_PADDING_X.chipMd : CONTROL_PADDING_X.chipSm;

  const customActiveBox: ViewStyle | undefined =
    active && !disabled && activeColor
      ? { backgroundColor: activeColor, borderColor: shellTheme.borderStrong }
      : undefined;
  const customActiveText: TextStyle | undefined =
    active && !disabled && activeTextColor
      ? { color: activeTextColor }
      : undefined;

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      aria-label={accessibilityLabel ?? label}
      accessibilityState={{ disabled, selected: active }}
      style={({ pressed }) => [
        styles.base,
        { minHeight: height, paddingHorizontal },
        disabled
          ? styles.disabledBox
          : active
            ? styles.activeBox
            : styles.idleBox,
        customActiveBox,
        flex && styles.flex,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      {iconLeft}
      <Text
        numberOfLines={1}
        style={[
          TYPOGRAPHY.chip,
          styles.label,
          disabled
            ? styles.disabledText
            : active
              ? styles.activeText
              : styles.idleText,
          customActiveText,
          textStyle,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    base: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: GAP.tight,
      borderWidth: BORDERS.medium,
      borderRadius: RADII.none,
    },
    flex: {
      flex: 1,
    },
    pressed: {
      opacity: INTERACTION.pressedOpacity,
    },
    label: {
      flexShrink: 1,
      textAlign: 'center',
    },
    idleBox: {
      backgroundColor: shell.surface,
      borderColor: shell.borderStrong,
    },
    idleText: {
      color: shell.textPrimary,
    },
    activeBox: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    activeText: {
      color: shell.accentText,
    },
    disabledBox: {
      backgroundColor: shell.surfaceDisabled,
      borderColor: shell.borderDisabled,
    },
    disabledText: {
      color: shell.textDisabled,
    },
  });
}
