import React, { useCallback, useMemo } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { ShellTheme } from '../../theme/swissTheme';
import { LEGAL_DOCUMENT_URLS } from '../../legal/legalConfig';
import { useAppPreferences } from '../../i18n';
import { ModalShell } from './ModalShell';

export type LegalDocKind = 'PRIVACY' | 'TERMS';

export interface LegalDocumentModalProps {
  readonly docKind: LegalDocKind | null;
  readonly onBack?: () => void;
  readonly onClose: () => void;
}

/**
 * Модальное окно юридических документов («Политика конфиденциальности» и «Условия использования и публикации»)
 * на общем каркасе `ModalShell`, открываемое из раздела «Настройки».
 */
export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({
  docKind,
  onBack,
  onClose,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  const isPrivacy = docKind === 'PRIVACY';
  const title = isPrivacy ? t.legalModal.privacyTitle : t.legalModal.termsTitle;
  const sections = isPrivacy
    ? t.legalModal.privacySections
    : t.legalModal.termsSections;
  const externalUrl = isPrivacy
    ? LEGAL_DOCUMENT_URLS.privacyPolicyUrl
    : LEGAL_DOCUMENT_URLS.termsOfUseUrl;

  const handleOpenExternalUrl = useCallback(() => {
    if (!externalUrl) return;
    void Linking.openURL(externalUrl);
  }, [externalUrl]);

  return (
    <ModalShell
      visible={docKind !== null}
      animationType="fade"
      title={title}
      onBack={onBack}
      onClose={onClose}
      scrollable
      maxHeightFraction={0.86}
      primaryCloseAction={{
        label: t.legalModal.closeBtn,
        onPress: onClose,
      }}
    >
      <View style={styles.noticeBox}>
        <Text style={styles.noticeText}>{t.legalModal.placeholderNotice}</Text>
      </View>

      {externalUrl && externalUrl.trim().length > 0 && (
        <Pressable
          onPress={handleOpenExternalUrl}
          style={({ pressed }) => [
            styles.externalLinkBtn,
            pressed && styles.btnPressed,
          ]}
        >
          <Text style={styles.externalLinkBtnText}>
            {t.legalModal.openExternalLinkBtn}
          </Text>
        </Pressable>
      )}

      {sections.map((sec) => (
        <View key={sec.heading} style={styles.sectionBlock}>
          <Text style={styles.sectionHeading}>{sec.heading}</Text>
          <Text style={styles.sectionBody}>{sec.body}</Text>
        </View>
      ))}
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    noticeBox: {
      padding: 10,
      borderWidth: 1.6,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
    },
    noticeText: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
      lineHeight: 16,
    },
    externalLinkBtn: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      alignItems: 'center',
    },
    externalLinkBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    sectionBlock: {
      padding: 11,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      gap: 5,
    },
    sectionHeading: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.5,
    },
    sectionBody: {
      fontSize: 12,
      fontWeight: '500',
      color: shell.textSecondary,
      lineHeight: 17,
    },
  });
}
