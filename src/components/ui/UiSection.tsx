import React, { useMemo } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { GAP, ShellTheme, TYPOGRAPHY } from '../../theme';
import { useAppPreferences } from '../../i18n';

export interface UiSectionProps {
  readonly title: string;
  readonly hint?: string;
  readonly children: React.ReactNode;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Стандартная обёртка логической секции в модалках настроек, экспорта и достижений:
 * прописной заголовок `TYPOGRAPHY.sectionLabel`, опциональная подсказка и равномерный `gap`.
 */
export const UiSection: React.FC<UiSectionProps> = ({
  title,
  hint,
  children,
  style,
}) => {
  const { shellTheme } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <View style={[styles.section, style]}>
      <Text style={styles.title}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {children}
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    section: {
      gap: GAP.md,
    },
    title: {
      ...TYPOGRAPHY.sectionLabel,
      color: shell.textPrimary,
    },
    hint: {
      ...TYPOGRAPHY.hint,
      color: shell.textSecondary,
    },
  });
}
