import React, { useMemo } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import {
  BORDERS,
  CONTROL_HEIGHTS,
  INTERACTION,
  RADII,
  ShellTheme,
} from '../../theme';
import { useAppPreferences } from '../../i18n';
import { UiCompactControlSize, UiControlVariant } from './types';

export type UiIconButtonVariant = UiControlVariant;
export type UiIconButtonSize = UiCompactControlSize;

export interface UiIconButtonProps {
  readonly icon: React.ReactNode;
  readonly onPress: () => void;
  readonly accessibilityLabel: string;
  readonly variant?: UiIconButtonVariant;
  readonly size?: UiIconButtonSize;
  readonly disabled?: boolean;
  /** Компактный угловой индикатор поверх иконки (например, остаток отмен `Undo`). */
  readonly badge?: React.ReactNode;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Единая квадратная иконка-кнопка (`✕`, `Undo`, `Restart`, `⚙`, `Уровни`, `Импорт/Экспорт`)
 * с фиксированным размером, `2px`-рамкой, общим контрактом ролей `UiButton` и поддержкой `aria-label`.
 */
export const UiIconButton: React.FC<UiIconButtonProps> = ({
  icon,
  onPress,
  accessibilityLabel,
  variant = 'secondary',
  size = 'sm',
  disabled = false,
  badge = null,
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
      aria-label={accessibilityLabel}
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
      {badge ? (
        <View pointerEvents="none" style={styles.badgeAnchor}>
          {badge}
        </View>
      ) : null}
    </Pressable>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    base: {
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: BORDERS.strong,
      borderRadius: RADII.none,
      overflow: 'visible',
    },
    badgeAnchor: {
      position: 'absolute',
      top: -5,
      right: -5,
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
