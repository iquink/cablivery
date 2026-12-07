import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CommunityErrorCode } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { BrokenFlagIcon } from './StudioIcons';

export interface ConfirmBrokenModalProps {
  readonly visible: boolean;
  readonly levelTitle: string;
  readonly isSubmitting: boolean;
  readonly errorCode: CommunityErrorCode | null;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

/**
 * Модальный диалог подтверждения пометки «Непроходимо» во время прохождения уровня комьюнити.
 * Исключает случайные репорты одним нажатием и позволяет повторить отправку при сбое сети.
 */
export const ConfirmBrokenModal: React.FC<ConfirmBrokenModalProps> = ({
  visible,
  levelTitle,
  isSubmitting,
  errorCode,
  onCancel,
  onConfirm,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onCancel}
    >
      <Pressable
        style={styles.modalBackdrop}
        onPress={isSubmitting ? undefined : onCancel}
      >
        <Pressable style={styles.dialogCard} onPress={() => undefined}>
          <View style={styles.modalHeader}>
            <View style={styles.headerTitleRow}>
              <BrokenFlagIcon color={shellTheme.dangerText} size={15} />
              <Text numberOfLines={1} style={styles.modalTitle}>
                {t.confirmBrokenModal.title}
              </Text>
            </View>
            <Pressable
              disabled={isSubmitting}
              onPress={onCancel}
              style={styles.modalCloseBtn}
            >
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.bodyContent}>
            <Text style={styles.questionText}>
              {t.confirmBrokenModal.question(levelTitle)}
            </Text>
            <Text style={styles.hintText}>{t.confirmBrokenModal.hint}</Text>

            {errorCode && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>
                  {t.messages.communityErrors[errorCode]}
                </Text>
                <Pressable
                  disabled={isSubmitting}
                  onPress={onConfirm}
                  style={({ pressed }) => [
                    styles.retryBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.retryBtnText}>
                    {t.confirmBrokenModal.retryBtn}
                  </Text>
                </Pressable>
              </View>
            )}

            <View style={styles.actionsRow}>
              <Pressable
                disabled={isSubmitting}
                onPress={onCancel}
                style={({ pressed }) => [
                  styles.cancelBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.cancelBtnText}>
                  {t.confirmBrokenModal.cancelBtn}
                </Text>
              </Pressable>

              <Pressable
                disabled={isSubmitting}
                onPress={onConfirm}
                style={({ pressed }) => [
                  styles.confirmBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                {isSubmitting && (
                  <ActivityIndicator size="small" color={BOARD_COLORS.white} />
                )}
                <Text style={styles.confirmBtnText}>
                  {isSubmitting
                    ? t.confirmBrokenModal.submittingBtn
                    : t.confirmBrokenModal.confirmBtn}
                </Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: shell.backdrop,
      justifyContent: 'center',
      padding: 18,
    },
    dialogCard: {
      backgroundColor: shell.bg,
      borderWidth: 2.5,
      borderColor: shell.modalBorder,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    headerTitleRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    modalTitle: {
      flex: 1,
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.7,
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
    bodyContent: {
      padding: 14,
      gap: 11,
    },
    questionText: {
      fontSize: 13,
      fontWeight: '800',
      color: shell.textPrimary,
      lineHeight: 19,
    },
    hintText: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
      lineHeight: 16,
    },
    errorBox: {
      padding: 10,
      borderWidth: 1.8,
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
      gap: 8,
    },
    errorText: {
      fontSize: 11,
      fontWeight: '700',
      color: shell.dangerText,
    },
    retryBtn: {
      alignSelf: 'flex-start',
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderWidth: 1.8,
      borderColor: shell.dangerText,
      backgroundColor: shell.surface,
    },
    retryBtnText: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.dangerText,
      letterSpacing: 0.5,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 4,
    },
    cancelBtn: {
      flex: 1,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    confirmBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.dangerBadgeBg,
      backgroundColor: shell.dangerBadgeBg,
    },
    confirmBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      letterSpacing: 0.6,
    },
  });
}
