import React, { useMemo } from 'react';
import {
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  TextStyle,
} from 'react-native';
import {
  BORDERS,
  CONTROL_HEIGHTS,
  CONTROL_PADDING_X,
  RADII,
  ShellTheme,
  SPACING,
  TYPOGRAPHY,
} from '../../theme';
import { useAppPreferences } from '../../i18n';

export interface UiTextInputProps extends Omit<TextInputProps, 'style'> {
  readonly compact?: boolean;
  readonly style?: StyleProp<TextStyle>;
}

/**
 * Единое текстовое поле ввода оболочки Cablivery с согласованной высотой, рамкой и цветом плейсхолдера.
 */
export const UiTextInput: React.FC<UiTextInputProps> = ({
  compact = false,
  style,
  multiline,
  ...rest
}) => {
  const { shellTheme } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <TextInput
      placeholderTextColor={shellTheme.placeholder}
      multiline={multiline}
      style={[
        styles.input,
        compact && styles.compact,
        multiline && styles.multiline,
        style,
      ]}
      {...rest}
    />
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    input: {
      minHeight: CONTROL_HEIGHTS.input,
      paddingHorizontal: CONTROL_PADDING_X.input,
      paddingVertical: SPACING.md,
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      borderRadius: RADII.none,
      backgroundColor: shell.inputBg,
      color: shell.textPrimary,
      ...TYPOGRAPHY.body,
    },
    compact: {
      minHeight: CONTROL_HEIGHTS.buttonMd,
      paddingVertical: SPACING.sm,
    },
    multiline: {
      textAlignVertical: 'top',
    },
  });
}
