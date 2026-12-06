import React from 'react';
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
import { SWISS_COLORS } from '../../theme/swissTheme';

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
}) => (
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
          <Text style={styles.modalTitle}>CABLIVERY · ИМПОРТ</Text>
          <Pressable onPress={onClose} style={styles.modalCloseBtn}>
            <Text style={styles.modalCloseText}>✕</Text>
          </Pressable>
        </View>

        <Text style={styles.importLabel}>
          Вставьте код уровня (формат CABLIVERY:...):
        </Text>

        <TextInput
          value={importCodeText}
          onChangeText={onChangeCodeText}
          placeholder="CABLIVERY:eyJ2IjoxLC..."
          placeholderTextColor="#8C8C84"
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
            <Text style={styles.importCancelText}>ОТМЕНА</Text>
          </Pressable>

          <Pressable onPress={onConfirmImport} style={styles.importSubmitBtn}>
            <Text style={styles.importSubmitText}>ЗАГРУЗИТЬ</Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>
);

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 17, 17, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  importDialog: {
    backgroundColor: SWISS_COLORS.paper,
    borderWidth: 2.5,
    borderColor: SWISS_COLORS.ink,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  modalTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.8,
  },
  modalCloseBtn: {
    width: 28,
    height: 28,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SWISS_COLORS.paper,
  },
  modalCloseText: {
    fontSize: 13,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
  },
  importLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: SWISS_COLORS.ink,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
  },
  importInput: {
    marginHorizontal: 14,
    minHeight: 92,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    padding: 10,
    fontSize: 12,
    fontWeight: '600',
    color: SWISS_COLORS.ink,
    textAlignVertical: 'top',
  },
  importErrorText: {
    marginHorizontal: 14,
    marginTop: 8,
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.redTop,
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
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    alignItems: 'center',
  },
  importCancelText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
  },
  importSubmitBtn: {
    flex: 1,
    paddingVertical: 10,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.ink,
    alignItems: 'center',
  },
  importSubmitText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.white,
    letterSpacing: 0.6,
  },
});

