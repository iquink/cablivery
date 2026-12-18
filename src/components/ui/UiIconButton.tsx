import React, { useMemo } from 'react';
import { Pressable, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import {
  BORDERS,
  CONTROL_HEIGHTS,
  INTERACTION,
  RADII,
  ShellTheme,
} from '../../theme';
import { useAppPreferences } from '../../i18n';

export type UiIconButtonVariant = 'secondary' | 'primary' | 'danger' | 'ghost';
export type UiIconButtonSize = 'sm' | 'md';

export interface UiIconButtonProps {
  readonly icon: React.ReactNode;
  readonly onPress: () => void;
  readonly accessibilityLabel: string;
  readonly variant?: UiIconButtonVariant;
  readonly size?: UiIconButtonSize;
  readonly disabled?: boolean;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Единая квадратная иконка-кнопка (`✕`, `↻`, `⚙` и др.) с фиксированным размером и контрастной рамкой.
 */
export const UiIconButton: React.FC<UiIconButtonProps> = ({
  icon,
  onPress,
  accessibilityLabel,
  variant = 'secondary',
  size = 'sm',
  disabled = false,
  style,
}) => {
  const { shellTheme } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const dim =
    size === 'md' ? CONTROL_HEIGHTS.iconMd : CONTROL_HEIGHTS.iconSm;

  const variantBox = disabled
    ? styles.disabledBox
    : variant === 'primary'
      ? styles.primaryBox
      : variant === 'danger'
        ? styles.dangerBox
        : variant === 'ghost'
          ? styles.ghostBox
          : styles.secondaryBox;

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        { width: dim, height: dim },
        variantBox,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      {icon}
    </Pressable>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    base: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: BORDERS.medium,
      borderRadius: RADII.none,
    },
    pressed: {
      opacity: INTERACTION.pressedOpacity,
    },
    secondaryBox: {
      backgroundColor: shell.surface,
      borderColor: shell.borderStrong,
    },
    primaryBox: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    dangerBox: {
      backgroundColor: shell.dangerSurface,
      borderColor: shell.dangerText,
    },
    ghostBox: {
      backgroundColor: 'transparent',
      borderColor: shell.border,
    },
    disabledBox: {
      backgroundColor: shell.surfaceDisabled,
      borderColor: shell.borderDisabled,
    },
  });
}
