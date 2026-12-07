import React, { useCallback, useMemo } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ShellTheme } from '../../theme/swissTheme';
import { LEGAL_DOCUMENT_URLS } from '../../legal/legalConfig';
import { useAppPreferences } from '../../i18n';
import { useModalSheetMaxHeight } from './useModalSheetMaxHeight';

export type LegalDocKind = 'PRIVACY' | 'TERMS';

export interface LegalDocumentModalProps {
  readonly docKind: LegalDocKind | null;
  readonly onClose: () => void;
}

/**
 * Модальное окно юридических документов («Политика конфиденциальности» и «Условия использования и публикации»).
 * Текстовые секции берутся из `src/i18n/translations.ts` (`legalModal`), а опциональные внешние веб-ссылки —
 * из `src/legal/legalConfig.ts`, что позволяет заменить шаблон или подключить публичный URL в одну строку.
 */
export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({
  docKind,
  onClose,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const sheetMaxHeight = useModalSheetMaxHeight(0.86);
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
    <Modal
      visible={docKind !== null}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
      {/*
        Подложка закрытия — отдельный соседний слой под карточкой: если обернуть карточку
        в `Pressable`, он становится респондером касания и перехватывает вертикальный свайп
        у вложенного `ScrollView` (скролл работал бы только со вспомогательных элементов).
      */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.dialogSheet, { maxHeight: sheetMaxHeight }]}>
          <View style={styles.modalHeader}>
            <Text numberOfLines={1} style={styles.modalTitle}>
              {title}
            </Text>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.bodyContent}
          >
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>
                {t.legalModal.placeholderNotice}
              </Text>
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
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.closeBtnText}>{t.legalModal.closeBtn}</Text>
            </Pressable>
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
      padding: 16,
    },
    dialogSheet: {
      overflow: 'hidden',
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
    scrollArea: {
      flexGrow: 0,
      flexShrink: 1,
    },
    bodyContent: {
      padding: 14,
      gap: 12,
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
    footer: {
      padding: 14,
      paddingTop: 10,
      borderTopWidth: 2,
      borderTopColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    closeBtn: {
      paddingVertical: 11,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    closeBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.8,
    },
  });
}
