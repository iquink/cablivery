import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CommunityErrorCode, LevelData } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import {
  cropLevelToUsedBounds,
  encodeLevel,
  getUsedLevelDimensions,
  validateLevelForPlay,
} from '../../core';
import { ModalShell } from './ModalShell';
import { CommunityGlobeIcon, ShareBoxIcon } from './StudioIcons';

export interface ShareLevelModalProps {
  readonly visible: boolean;
  readonly level: LevelData;
  /** Локальное название используется только при экспорте текстового кода `CABLIVERY:...`. */
  readonly levelTitle: string;
  /** Разрешает публикацию в комьюнити только если уровень пройден до победы после последнего сохранения. */
  readonly isVerifiedForPublish: boolean;
  readonly isPublishing: boolean;
  readonly publishErrorCode: CommunityErrorCode | null;
  readonly publishSuccess: boolean;
  /** Присвоенный базой данных порядковый номер `level_number` после публикации (`#1`, `#2`, ...). */
  readonly publishedLevelNumber?: number | null;
  readonly onBack?: () => void;
  readonly onClose: () => void;
  readonly onPublishToCommunity: () => void;
  readonly onOpenCommunityCatalog: () => void;
  readonly onSystemShareCode: (code: string, cleanTitle: string) => void;
}

/**
 * Единое модальное окно шеринга и публикации карты на общем каркасе `ModalShell`:
 * 1) публикация проверенного уровня в облачный каталог `public.community_levels`
 *    с присвоением порядкового номера `level_number` (`#1`, `#2`, ...) на стороне БД;
 * 2) локальный экспорт компактного кода `CABLIVERY:...` для отправки в мессенджер или заметки.
 */
export const ShareLevelModal: React.FC<ShareLevelModalProps> = ({
  visible,
  level,
  levelTitle,
  isVerifiedForPublish,
  isPublishing,
  publishErrorCode,
  publishSuccess,
  publishedLevelNumber = null,
  onBack,
  onClose,
  onPublishToCommunity,
  onOpenCommunityCatalog,
  onSystemShareCode,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  const cleanLocalTitle = levelTitle.trim() || 'Cablivery';
  const validation = useMemo(() => validateLevelForPlay(level), [level]);
  const croppedLevel = useMemo(() => cropLevelToUsedBounds(level), [level]);
  const usedDims = useMemo(() => getUsedLevelDimensions(level), [level]);
  const shareCode = useMemo(
    () => encodeLevel(croppedLevel, cleanLocalTitle),
    [croppedLevel, cleanLocalTitle],
  );

  const canPublish =
    validation.valid &&
    isVerifiedForPublish &&
    !isPublishing &&
    !publishSuccess;

  return (
    <ModalShell
      visible={visible}
      animationType="fade"
      title={t.shareModal.title}
      onBack={onBack}
      onClose={onClose}
      scrollable
      maxHeightFraction={0.88}
      contentContainerStyle={styles.bodyContent}
      primaryCloseAction={{
        label: t.shareModal.closeBtn,
        onPress: onClose,
      }}
    >
      {/* Блок 1: Публикация в каталог сообщества (без свободного текстового названия) */}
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

        <View style={styles.autoNumberBox}>
          <Text style={styles.autoNumberText}>
            {t.shareModal.autoNumberNote}
          </Text>
        </View>

        {!validation.valid && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              {validation.reasonCode
                ? t.messages.validation[validation.reasonCode]
                : t.messages.levelNotReadyFallback}
            </Text>
          </View>
        )}

        {validation.valid && !isVerifiedForPublish && !publishSuccess && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              {t.shareModal.mustBeatBeforePublishWarning}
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
              ✓{' '}
              {typeof publishedLevelNumber === 'number' &&
              publishedLevelNumber > 0
                ? t.shareModal.publishedSuccessWithNumber(publishedLevelNumber)
                : t.shareModal.publishedSuccess}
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
              <ActivityIndicator size="small" color={shellTheme.accentText} />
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
          <Text selectable numberOfLines={3} style={styles.codePreviewText}>
            {shareCode}
          </Text>
        </View>

        <Pressable
          onPress={() => onSystemShareCode(shareCode, cleanLocalTitle)}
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
    autoNumberBox: {
      padding: 9,
      borderWidth: 1.5,
      borderColor: shell.border,
      backgroundColor: shell.surfaceSubtle,
    },
    autoNumberText: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
      lineHeight: 15,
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
  });
}
