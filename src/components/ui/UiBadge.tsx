import React, { useMemo } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import {
  BOARD_COLORS,
  CONTROL_PADDING_X,
  RADII,
  ShellTheme,
  SPACING,
  TYPOGRAPHY,
} from '../../theme';
import { useAppPreferences } from '../../i18n';

export type UiBadgeTone =
  | 'neutral'
  | 'accent'
  | 'success'
  | 'danger'
  | 'orange'
  | 'blue';

export interface UiBadgeProps {
  readonly label: string;
  readonly tone?: UiBadgeTone;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Компактный статусный бейдж (`ПРОЙДЕНО`, `ТЕКУЩИЙ`, `ПОБЕДА`, `ПОРАЖЕНИЕ`, `ОШИБКА ДАННЫХ`).
 */
export const UiBadge: React.FC<UiBadgeProps> = ({
  label,
  tone = 'neutral',
  style,
}) => {
  const { shellTheme } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  const bgStyle =
    tone === 'success'
      ? styles.successBg
      : tone === 'danger'
        ? styles.dangerBg
        : tone === 'orange'
          ? styles.orangeBg
          : tone === 'blue'
            ? styles.blueBg
            : tone === 'accent'
              ? styles.accentBg
              : styles.neutralBg;

  const textStyle =
    tone === 'neutral'
      ? styles.neutralText
      : tone === 'accent'
        ? styles.accentText
        : styles.lightText;

  return (
    <View style={[styles.base, bgStyle, style]}>
      <Text numberOfLines={1} style={[TYPOGRAPHY.badge, textStyle]}>
        {label}
      </Text>
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    base: {
      paddingHorizontal: CONTROL_PADDING_X.badge,
      paddingVertical: SPACING.xxs + 1,
      borderRadius: RADII.none,
      alignSelf: 'flex-start',
    },
    neutralBg: {
      backgroundColor: shell.surfaceSubtle,
    },
    neutralText: {
      color: shell.textPrimary,
    },
    accentBg: {
      backgroundColor: shell.accentFill,
    },
    accentText: {
      color: shell.accentText,
    },
    successBg: {
      backgroundColor: shell.successBadgeBg,
    },
    dangerBg: {
      backgroundColor: shell.dangerBadgeBg,
    },
    orangeBg: {
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    blueBg: {
      backgroundColor: BOARD_COLORS.bluePortal,
    },
    lightText: {
      color: BOARD_COLORS.white,
    },
  });
}
