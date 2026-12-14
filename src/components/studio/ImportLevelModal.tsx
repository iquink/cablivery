import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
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
 * Модальное окно импорта уровня из текстового кода `CABLIVERY:...` на общем каркасе `ModalShell`.
 * В нижней панели рендерится собственная пара действий «Отмена» + «Загрузить» без лишней кнопки «Закрыть».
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
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [
              styles.cancelBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.cancelText}>{t.importModal.cancelBtn}</Text>
          </Pressable>

          <Pressable
            onPress={onConfirmImport}
            style={({ pressed }) => [
              styles.submitBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.submitText}>{t.importModal.submitBtn}</Text>
          </Pressable>
        </View>
      }
    >
      <Text style={styles.importLabel}>{t.importModal.promptLabel}</Text>

      <TextInput
        value={importCodeText}
        onChangeText={onChangeCodeText}
        placeholder="CABLIVERY:eyJ2IjoxLC..."
        placeholderTextColor={shellTheme.placeholder}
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
    btnPressed: {
      opacity: 0.74,
    },
    bodyContent: {
      padding: 14,
      gap: 9,
    },
    importLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: shell.textPrimary,
    },
    importInput: {
      minHeight: 92,
      maxHeight: 160,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
      padding: 10,
      fontSize: 12,
      fontWeight: '600',
      color: shell.textPrimary,
      textAlignVertical: 'top',
    },
    importErrorText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.dangerText,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    cancelBtn: {
      flex: 1,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      alignItems: 'center',
    },
    cancelText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    submitBtn: {
      flex: 1,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    submitText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.accentText,
      letterSpacing: 0.6,
    },
  });
}
