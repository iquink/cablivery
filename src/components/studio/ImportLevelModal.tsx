import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GAP, ShellTheme, SPACING, TYPOGRAPHY } from '../../theme';
import { useAppPreferences } from '../../i18n';
import { UiButton, UiTextInput } from '../ui';
import { ModalShell } from './ModalShell';

export interface ImportLevelModalProps {
  readonly visible: boolean;
  readonly importCodeText: string;
  readonly importError: string | null;
  readonly onClose: () => void;
  readonly onChangeCodeText: (text: string) => void;
  readonly onConfirmImport: () => void;
}

/**
 * Модальное окно импорта уровня из текстового кода `CABLIVERY:...` на базе `ModalShell`, `UiTextInput` и `UiButton`.
 */
export const ImportLevelModal: React.FC<ImportLevelModalProps> = ({
  visible,
  importCodeText,
  importError,
  onClose,
  onChangeCodeText,
  onConfirmImport,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <ModalShell
      visible={visible}
      animationType="fade"
      title={t.importModal.title}
      onClose={onClose}
      keyboardAvoiding
      bodyContainerStyle={styles.bodyContent}
      footer={
        <View style={styles.actionsRow}>
          <UiButton
            flex
            size="lg"
            variant="secondary"
            onPress={onClose}
            label={t.importModal.cancelBtn}
          />
          <UiButton
            flex
            size="lg"
            variant="primary"
            onPress={onConfirmImport}
            label={t.importModal.submitBtn}
          />
        </View>
      }
    >
      <Text style={styles.importLabel}>{t.importModal.promptLabel}</Text>

      <UiTextInput
        value={importCodeText}
        onChangeText={onChangeCodeText}
        placeholder="CABLIVERY:eyJ2IjoyLC..."
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.importInput}
      />

      {importError && (
        <Text style={styles.importErrorText}>{importError}</Text>
      )}
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    bodyContent: {
      padding: SPACING.xl,
      gap: GAP.md + 1,
    },
    importLabel: {
      ...TYPOGRAPHY.body,
      fontWeight: '700',
      color: shell.textPrimary,
    },
    importInput: {
      minHeight: 92,
      maxHeight: 160,
    },
    importErrorText: {
      ...TYPOGRAPHY.cardMeta,
      fontWeight: '800',
      color: shell.dangerText,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: GAP.lg,
    },
  });
}
