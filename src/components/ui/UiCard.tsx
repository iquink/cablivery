import React, { useMemo } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import {
  BOARD_COLORS,
  BORDERS,
  INTERACTION,
  RADII,
  ShellTheme,
  SPACING,
  SurfaceElevation,
  getShellElevation,
} from '../../theme';
import { useAppPreferences } from '../../i18n';

export type UiCardAccentTone = 'success' | 'orange' | 'danger';

export interface UiCardProps {
  readonly children: React.ReactNode;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly accentTone?: UiCardAccentTone | null;
  readonly elevated?: SurfaceElevation;
  readonly subtle?: boolean;
  readonly padding?: number;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Базовая карточка-контейнер дизайн-системы Cablivery:
 * единая 2px рамка, фон поверхности, опциональная левая акцентная полоса `6px`
 * и стандартная реакция `pressed` при интерактивном режиме.
 */
export const UiCard: React.FC<UiCardProps> = ({
  children,
  onPress,
  disabled = false,
  accentTone = null,
  elevated = 'none',
  subtle = false,
  padding = SPACING.base,
  style,
}) => {
  const { shellTheme } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const elevationStyle = useMemo(
    () => getShellElevation(shellTheme, elevated),
    [shellTheme, elevated],
  );

  const accentStyle =
    accentTone === 'success'
      ? styles.accentSuccess
      : accentTone === 'orange'
        ? styles.accentOrange
        : accentTone === 'danger'
          ? styles.accentDanger
          : null;

  const boxStyles: StyleProp<ViewStyle> = [
    styles.card,
    subtle && styles.subtle,
    { padding },
    elevationStyle,
    accentStyle,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          boxStyles,
          pressed && !disabled && styles.pressed,
        ]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={boxStyles}>{children}</View>;
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    card: {
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      borderRadius: RADII.none,
      backgroundColor: shell.surface,
    },
    subtle: {
      backgroundColor: shell.surfaceSubtle,
    },
    accentSuccess: {
      borderLeftWidth: BORDERS.accentStrip,
      borderLeftColor: shell.successBadgeBg,
    },
    accentOrange: {
      borderLeftWidth: BORDERS.accentStrip,
      borderLeftColor: BOARD_COLORS.orangePortal,
    },
    accentDanger: {
      borderLeftWidth: BORDERS.accentStrip,
      borderLeftColor: shell.dangerBadgeBg,
    },
    pressed: {
      opacity: INTERACTION.pressedOpacity,
    },
  });
}
