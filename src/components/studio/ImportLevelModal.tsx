import React, { useMemo } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';

export interface ImportLevelModalProps {
  readonly visible: boolean;
  readonly importCodeText: string;
  readonly importError: string | null;
  readonly onClose: () => void;
  readonly onChangeCodeText: (text: string) => void;
  readonly onConfirmImport: () => void;
}

/** Модальное окно импорта уровня из текстового кода `CABLIVERY:...`. */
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
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalBackdrop}
      >
        <View style={styles.importDialog}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{t.importModal.title}</Text>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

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

          <View style={styles.importActionsRow}>
            <Pressable onPress={onClose} style={styles.importCancelBtn}>
              <Text style={styles.importCancelText}>
                {t.importModal.cancelBtn}
              </Text>
            </Pressable>

            <Pressable onPress={onConfirmImport} style={styles.importSubmitBtn}>
              <Text style={styles.importSubmitText}>
                {t.importModal.submitBtn}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    modalBackdrop: {
      flex: 1,
      backgroundColor: shell.backdrop,
      justifyContent: 'center',
      padding: 16,
    },
    importDialog: {
      backgroundColor: shell.bg,
      borderWidth: 2.5,
      borderColor: shell.modalBorder,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    modalTitle: {
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.8,
    },
    modalCloseBtn: {
      width: 28,
      height: 28,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: shell.surfaceSubtle,
    },
    modalCloseText: {
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    importLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: shell.textPrimary,
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 8,
    },
    importInput: {
      marginHorizontal: 14,
      minHeight: 92,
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
      marginHorizontal: 14,
      marginTop: 8,
      fontSize: 11,
      fontWeight: '800',
      color: shell.dangerText,
    },
    importActionsRow: {
      flexDirection: 'row',
      gap: 10,
      padding: 14,
    },
    importCancelBtn: {
      flex: 1,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      alignItems: 'center',
    },
    importCancelText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    importSubmitBtn: {
      flex: 1,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    importSubmitText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.accentText,
      letterSpacing: 0.6,
    },
  });
}
