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
import { ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';

export interface DeepLinkLoadingModalProps {
  readonly visible: boolean;
  readonly isLoading: boolean;
  readonly errorCode: CommunityErrorCode | null;
  readonly onRetry: () => void;
  readonly onClose: () => void;
}

/**
 * Модальное окно загрузки уровня комьюнити по входящей ссылке `cablivery://community/<id>`.
 * Отображает индикатор ожидания при «пробуждении» БД и кнопку «Повторить» при сетевой ошибке.
 */
export const DeepLinkLoadingModal: React.FC<DeepLinkLoadingModalProps> = ({
  visible,
  isLoading,
  errorCode,
  onRetry,
  onClose,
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
      <View style={styles.modalBackdrop}>
        <View style={styles.dialogCard}>
          <View style={styles.modalHeader}>
            <Text numberOfLines={1} style={styles.modalTitle}>
              {t.deepLinkModal.title}
            </Text>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.bodyContent}>
            {isLoading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator
                  size="small"
                  color={shellTheme.textPrimary}
                />
                <Text style={styles.loadingText}>
                  {t.deepLinkModal.loadingText}
                </Text>
              </View>
            ) : errorCode ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>
                  {t.messages.communityErrors[errorCode]}
                </Text>
              </View>
            ) : null}

            <View style={styles.actionsRow}>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.secondaryBtnText}>
                  {t.deepLinkModal.closeBtn}
                </Text>
              </Pressable>

              {!isLoading && errorCode && errorCode !== 'LEVEL_NOT_FOUND' && (
                <Pressable
                  onPress={onRetry}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.primaryBtnText}>
                    {t.deepLinkModal.retryBtn}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>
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
    modalTitle: {
      flex: 1,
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
    bodyContent: {
      padding: 16,
      gap: 14,
    },
    loadingBox: {
      paddingVertical: 16,
      alignItems: 'center',
      gap: 10,
    },
    loadingText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.5,
      textAlign: 'center',
    },
    errorBox: {
      padding: 11,
      borderWidth: 1.8,
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
    },
    errorText: {
      fontSize: 12,
      fontWeight: '700',
      color: shell.dangerText,
      lineHeight: 17,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    secondaryBtn: {
      flex: 1,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      alignItems: 'center',
    },
    secondaryBtnText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    primaryBtn: {
      flex: 1,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    primaryBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.6,
    },
  });
}
