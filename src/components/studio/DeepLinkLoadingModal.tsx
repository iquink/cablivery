import React, { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { CommunityErrorCode } from '../../types/game';
import { BORDERS, GAP, ShellTheme, SPACING, TYPOGRAPHY } from '../../theme';
import { useAppPreferences } from '../../i18n';
import { UiButton } from '../ui';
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
 * на базе `ModalShell` и `UiButton`.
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
            <UiButton
              flex
              size="lg"
              variant="secondary"
              onPress={onClose}
              label={t.deepLinkModal.closeBtn}
            />
            <UiButton
              flex
              size="lg"
              variant="primary"
              onPress={onRetry}
              label={t.deepLinkModal.retryBtn}
            />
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
    bodyContent: {
      padding: SPACING.xxl,
      gap: GAP.xl,
    },
    loadingBox: {
      paddingVertical: SPACING.xl,
      alignItems: 'center',
      gap: GAP.lg,
    },
    loadingText: {
      ...TYPOGRAPHY.buttonMd,
      color: shell.textPrimary,
      textAlign: 'center',
    },
    errorBox: {
      padding: SPACING.lg,
      borderWidth: BORDERS.strong,
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
    },
    errorText: {
      ...TYPOGRAPHY.body,
      color: shell.dangerText,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: GAP.lg,
    },
  });
}
