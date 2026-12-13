import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CommunityErrorCode } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { ModalShell } from './ModalShell';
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
 * Модальный диалог подтверждения пометки «Непроходимо» на общем каркасе `ModalShell`.
 * В нижней панели рендерится собственная пара действий «Отмена» + «Подтвердить».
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
    <ModalShell
      visible={visible}
      animationType="fade"
      title={t.confirmBrokenModal.title}
      titleIcon={<BrokenFlagIcon color={shellTheme.dangerText} size={15} />}
      onClose={onCancel}
      closeDisabled={isSubmitting}
      dismissOnBackdrop={!isSubmitting}
      bodyContainerStyle={styles.bodyContent}
      footer={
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
      }
    >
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
