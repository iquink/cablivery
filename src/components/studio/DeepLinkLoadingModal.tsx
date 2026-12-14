import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CommunityErrorCode } from '../../types/game';
import { ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { ModalShell } from './ModalShell';

export interface DeepLinkLoadingModalProps {
  readonly visible: boolean;
  readonly isLoading: boolean;
  readonly errorCode: CommunityErrorCode | null;
  readonly onRetry: () => void;
  readonly onClose: () => void;
}

/**
 * Модальное окно загрузки уровня сообщества по входящей ссылке `cablivery://community/<id>`
 * на общем каркасе `ModalShell`.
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
  const canRetry =
    !isLoading &&
    Boolean(errorCode) &&
    errorCode !== 'LEVEL_NOT_FOUND' &&
    errorCode !== 'CORRUPTED_LEVEL';

  return (
    <ModalShell
      visible={visible}
      animationType="fade"
      title={t.deepLinkModal.title}
      onClose={onClose}
      bodyContainerStyle={styles.bodyContent}
      footer={
        canRetry ? (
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
          </View>
        ) : undefined
      }
      primaryCloseAction={
        canRetry
          ? undefined
          : {
              label: t.deepLinkModal.closeBtn,
              onPress: onClose,
            }
      }
    >
      {isLoading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={shellTheme.textPrimary} />
          <Text style={styles.loadingText}>{t.deepLinkModal.loadingText}</Text>
        </View>
      ) : errorCode ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>
            {t.messages.communityErrors[errorCode]}
          </Text>
        </View>
      ) : null}
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    bodyContent: {
      padding: 16,
      gap: 12,
    },
    loadingBox: {
      paddingVertical: 14,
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
