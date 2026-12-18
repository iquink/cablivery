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
import { UiControlSize, UiControlVariant } from './types';

export type UiButtonVariant = UiControlVariant | 'accentOrange' | 'accentBlue';

export type UiButtonSize = UiControlSize;

export interface UiButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: UiButtonVariant;
  readonly size?: UiButtonSize;
  readonly disabled?: boolean;
  readonly fullWidth?: boolean;
  readonly flex?: boolean;
  readonly iconLeft?: React.ReactNode;
  readonly iconRight?: React.ReactNode;
  readonly accessibilityLabel?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly textStyle?: StyleProp<TextStyle>;
  readonly numberOfLines?: number;
}

const SIZE_METRICS: Readonly<
  Record<
    UiButtonSize,
    {
      readonly height: number;
      readonly paddingHorizontal: number;
      readonly text: TextStyle;
      readonly borderWidth: number;
    }
  >
> = {
  sm: {
    height: CONTROL_HEIGHTS.buttonSm,
    paddingHorizontal: CONTROL_PADDING_X.buttonSm,
    text: TYPOGRAPHY.buttonSm,
    borderWidth: BORDERS.medium,
  },
  md: {
    height: CONTROL_HEIGHTS.buttonMd,
    paddingHorizontal: CONTROL_PADDING_X.buttonMd,
    text: TYPOGRAPHY.buttonMd,
    borderWidth: BORDERS.strong,
  },
  lg: {
    height: CONTROL_HEIGHTS.buttonLg,
    paddingHorizontal: CONTROL_PADDING_X.buttonLg,
    text: TYPOGRAPHY.buttonLg,
    borderWidth: BORDERS.strong,
  },
};

/**
 * Единая кнопка дизайн-системы Cablivery.
 * Гарантирует строго одинаковую высоту, горизонтальные паддинги, радиус, типографику
 * и визуальную реакцию `pressed` / `disabled` для каждой роли кнопки во всех экранах и модалках.
 */
export const UiButton: React.FC<UiButtonProps> = ({
  label,
  onPress,
  variant = 'secondary',
  size = 'md',
  disabled = false,
  fullWidth = false,
  flex = false,
  iconLeft,
  iconRight,
  accessibilityLabel,
  style,
  textStyle,
  numberOfLines = 1,
}) => {
  const { shellTheme } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const metrics = SIZE_METRICS[size];

  const variantBox = disabled
    ? styles.disabledBox
    : variant === 'primary'
      ? styles.primaryBox
      : variant === 'ghost'
        ? styles.ghostBox
        : variant === 'danger'
          ? styles.dangerBox
          : variant === 'accentOrange'
            ? styles.accentOrangeBox
            : variant === 'accentBlue'
              ? styles.accentBlueBox
              : styles.secondaryBox;

  const variantText = disabled
    ? styles.disabledText
    : variant === 'primary'
      ? styles.primaryText
      : variant === 'danger'
        ? styles.dangerText
        : variant === 'accentOrange' || variant === 'accentBlue'
          ? styles.accentLightText
          : styles.secondaryText;

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      aria-label={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: metrics.height,
          paddingHorizontal: metrics.paddingHorizontal,
          borderWidth: metrics.borderWidth,
        },
        variantBox,
        fullWidth && styles.fullWidth,
        flex && styles.flex,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      {iconLeft}
      <Text
        numberOfLines={numberOfLines}
        style={[metrics.text, variantText, styles.label, textStyle]}
      >
        {label}
      </Text>
      {iconRight}
    </Pressable>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    base: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: GAP.sm,
      borderRadius: RADII.none,
    },
    fullWidth: {
      width: '100%',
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
    primaryBox: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    primaryText: {
      color: shell.accentText,
    },
    secondaryBox: {
      backgroundColor: shell.surface,
      borderColor: shell.borderStrong,
    },
    secondaryText: {
      color: shell.textPrimary,
    },
    ghostBox: {
      backgroundColor: 'transparent',
      borderColor: shell.border,
    },
    dangerBox: {
      backgroundColor: shell.dangerSurface,
      borderColor: shell.dangerText,
    },
    dangerText: {
      color: shell.dangerText,
    },
    accentOrangeBox: {
      backgroundColor: shell.orangeAccent,
      borderColor: shell.borderStrong,
    },
    accentBlueBox: {
      backgroundColor: shell.blueAccent,
      borderColor: shell.borderStrong,
    },
    accentLightText: {
      color: '#FFFFFF',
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
