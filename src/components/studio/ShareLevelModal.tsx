import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CommunityErrorCode, LevelData } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { useModalSheetMaxHeight } from './useModalSheetMaxHeight';
import {
  cropLevelToUsedBounds,
  encodeLevel,
  getUsedLevelDimensions,
  validateLevelForPlay,
} from '../../core';
import { MAX_COMMUNITY_TITLE_LENGTH } from '../../services/communityService';
import { CommunityGlobeIcon, ShareBoxIcon } from './StudioIcons';

export interface ShareLevelModalProps {
  readonly visible: boolean;
  readonly level: LevelData;
  readonly titleDraft: string;
  readonly isPublishing: boolean;
  readonly publishErrorCode: CommunityErrorCode | null;
  readonly publishSuccess: boolean;
  readonly onClose: () => void;
  readonly onChangeTitleDraft: (text: string) => void;
  readonly onPublishToCommunity: () => void;
  readonly onOpenCommunityCatalog: () => void;
  readonly onSystemShareCode: (code: string, cleanTitle: string) => void;
}

/**
 * Единое модальное окно шеринга и публикации карты:
 * 1) публикация проверенного уровня в облачный каталог `public.community_levels` с вводом названия;
 * 2) локальный экспорт компактного кода `CABLIVERY:...` для отправки в мессенджер или заметки.
 */
export const ShareLevelModal: React.FC<ShareLevelModalProps> = ({
  visible,
  level,
  titleDraft,
  isPublishing,
  publishErrorCode,
  publishSuccess,
  onClose,
  onChangeTitleDraft,
  onPublishToCommunity,
  onOpenCommunityCatalog,
  onSystemShareCode,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const sheetMaxHeight = useModalSheetMaxHeight(0.88);
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  const trimmedTitle = titleDraft.trim();
  const validation = useMemo(() => validateLevelForPlay(level), [level]);
  const croppedLevel = useMemo(() => cropLevelToUsedBounds(level), [level]);
  const usedDims = useMemo(() => getUsedLevelDimensions(level), [level]);
  const shareCode = useMemo(
    () => encodeLevel(croppedLevel, trimmedTitle || 'Cablivery'),
    [croppedLevel, trimmedTitle],
  );

  const canPublish =
    validation.valid &&
    trimmedTitle.length > 0 &&
    trimmedTitle.length <= MAX_COMMUNITY_TITLE_LENGTH &&
    !isPublishing &&
    !publishSuccess;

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
        <View style={[styles.dialogSheet, { maxHeight: sheetMaxHeight }]}>
          <View style={styles.modalHeader}>
            <Text numberOfLines={1} style={styles.modalTitle}>
              {t.shareModal.title}
            </Text>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Блок 1: Публикация в каталог комьюнити */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <CommunityGlobeIcon color={shellTheme.textPrimary} size={16} />
                <Text style={styles.sectionTitle}>
                  {t.shareModal.communitySectionLabel}
                </Text>
              </View>
              <Text style={styles.sectionHint}>
                {t.shareModal.communitySectionHint}
              </Text>
              <Text style={styles.croppedSizeTag}>
                {t.shareModal.croppedGridInfo(
                  usedDims.cols,
                  usedDims.rows,
                  croppedLevel.tiles.length,
                )}
              </Text>

              <Text style={styles.fieldLabel}>
                {t.shareModal.levelTitleLabel(
                  trimmedTitle.length,
                  MAX_COMMUNITY_TITLE_LENGTH,
                )}
              </Text>
              <TextInput
                value={titleDraft}
                onChangeText={onChangeTitleDraft}
                maxLength={MAX_COMMUNITY_TITLE_LENGTH}
                editable={!isPublishing && !publishSuccess}
                placeholder={t.shareModal.levelTitlePlaceholder}
                placeholderTextColor={shellTheme.placeholder}
                style={styles.titleInput}
              />

              {!validation.valid && (
                <View style={styles.warningBox}>
                  <Text style={styles.warningText}>
                    {validation.reasonCode
                      ? t.messages.validation[validation.reasonCode]
                      : t.messages.levelNotReadyFallback}
                  </Text>
                </View>
              )}

              {publishErrorCode && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>
                    {t.messages.communityErrors[publishErrorCode]}
                  </Text>
                  {(publishErrorCode === 'TIMEOUT_OR_PAUSED' ||
                    publishErrorCode === 'NETWORK_ERROR' ||
                    publishErrorCode === 'SERVER_ERROR') && (
                    <Pressable
                      onPress={onPublishToCommunity}
                      disabled={isPublishing}
                      style={({ pressed }) => [
                        styles.retryBtn,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Text style={styles.retryBtnText}>
                        {t.shareModal.retryPublishBtn}
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}

              {publishSuccess ? (
                <View style={styles.successBox}>
                  <Text style={styles.successText}>
                    ✓ {t.shareModal.publishedSuccess}
                  </Text>
                  <Pressable
                    onPress={onOpenCommunityCatalog}
                    style={({ pressed }) => [
                      styles.openCommunityBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.openCommunityBtnText}>
                      {t.shareModal.openCommunityAfterPublishBtn}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  disabled={!canPublish}
                  onPress={onPublishToCommunity}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    !canPublish && styles.primaryBtnDisabled,
                    pressed && canPublish && styles.btnPressed,
                  ]}
                >
                  {isPublishing && (
                    <ActivityIndicator
                      size="small"
                      color={shellTheme.accentText}
                    />
                  )}
                  <Text
                    style={[
                      styles.primaryBtnText,
                      !canPublish && styles.primaryBtnTextDisabled,
                    ]}
                  >
                    {isPublishing
                      ? t.shareModal.publishingBtn
                      : t.shareModal.publishBtn}
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Блок 2: Локальный экспорт кода CABLIVERY:... */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <ShareBoxIcon color={shellTheme.textPrimary} size={16} />
                <Text style={styles.sectionTitle}>
                  {t.shareModal.localCodeSectionLabel}
                </Text>
              </View>
              <Text style={styles.sectionHint}>
                {t.shareModal.localCodeSectionHint}
              </Text>

              <View style={styles.codePreviewBox}>
                <Text
                  selectable
                  numberOfLines={3}
                  style={styles.codePreviewText}
                >
                  {shareCode}
                </Text>
              </View>

              <Pressable
                onPress={() =>
                  onSystemShareCode(shareCode, trimmedTitle || 'Cablivery')
                }
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.secondaryBtnText}>
                  {t.shareModal.systemShareBtn}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeFooterBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.closeFooterBtnText}>
                {t.shareModal.closeBtn}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
    sectionCard: {
      padding: 12,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      gap: 8,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    sectionTitle: {
      flex: 1,
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    sectionHint: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    croppedSizeTag: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.orangeAccent,
      letterSpacing: 0.4,
    },
    fieldLabel: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.5,
      marginTop: 2,
    },
    titleInput: {
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
      paddingHorizontal: 10,
      paddingVertical: 8,
      fontSize: 13,
      fontWeight: '700',
      color: shell.textPrimary,
    },
    warningBox: {
      padding: 9,
      borderWidth: 1.8,
      borderColor: BOARD_COLORS.orangePortal,
      backgroundColor: shell.surfaceSubtle,
    },
    warningText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.orangeAccent,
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
    successBox: {
      padding: 10,
      borderWidth: 2,
      borderColor: shell.successBadgeBg,
      backgroundColor: shell.surfaceSubtle,
      gap: 8,
    },
    successText: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.successText,
    },
    openCommunityBtn: {
      paddingVertical: 8,
      paddingHorizontal: 10,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    openCommunityBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.6,
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 11,
      paddingHorizontal: 12,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      marginTop: 2,
    },
    primaryBtnDisabled: {
      borderColor: shell.borderDisabled,
      backgroundColor: shell.surfaceDisabled,
    },
    primaryBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.6,
    },
    primaryBtnTextDisabled: {
      color: shell.textDisabled,
    },
    codePreviewBox: {
      padding: 9,
      borderWidth: 1.5,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
    },
    codePreviewText: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    secondaryBtn: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
    },
    secondaryBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    closeFooterBtn: {
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      alignItems: 'center',
    },
    closeFooterBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.7,
    },
  });
}
