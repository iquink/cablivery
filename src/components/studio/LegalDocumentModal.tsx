import React, { useCallback, useMemo } from 'react';
import { Linking, StyleSheet, Text } from 'react-native';
import { GAP, ShellTheme, SPACING, TYPOGRAPHY } from '../../theme';
import { LEGAL_DOCUMENT_URLS } from '../../legal/legalConfig';
import { useAppPreferences } from '../../i18n';
import { UiButton, UiCard } from '../ui';
import { ModalShell } from './ModalShell';

export type LegalDocKind = 'PRIVACY' | 'TERMS';

export interface LegalDocumentModalProps {
  readonly docKind: LegalDocKind | null;
  readonly onBack?: () => void;
  readonly onClose: () => void;
}

/**
 * Модальное окно юридических документов («Политика конфиденциальности» и «Условия использования и публикации»)
 * на базе `ModalShell`, `UiCard` и `UiButton`.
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
      <UiCard subtle padding={SPACING.base}>
        <Text style={styles.noticeText}>{t.legalModal.placeholderNotice}</Text>
      </UiCard>

      {externalUrl && externalUrl.trim().length > 0 && (
        <UiButton
          size="md"
          variant="secondary"
          fullWidth
          onPress={handleOpenExternalUrl}
          label={t.legalModal.openExternalLinkBtn}
        />
      )}

      {sections.map((sec) => (
        <UiCard
          key={sec.heading}
          padding={SPACING.base + 1}
          style={styles.sectionBlock}
        >
          <Text style={styles.sectionHeading}>{sec.heading}</Text>
          <Text style={styles.sectionBody}>{sec.body}</Text>
        </UiCard>
      ))}
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    noticeText: {
      ...TYPOGRAPHY.hint,
      color: shell.textSecondary,
    },
    sectionBlock: {
      gap: GAP.sm,
    },
    sectionHeading: {
      ...TYPOGRAPHY.sectionLabel,
      color: shell.textPrimary,
    },
    sectionBody: {
      ...TYPOGRAPHY.body,
      fontWeight: '500',
      color: shell.textSecondary,
    },
  });
}
