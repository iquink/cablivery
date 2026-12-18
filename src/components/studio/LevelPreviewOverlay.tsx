import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LevelData } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme';
import { useAppPreferences } from '../../i18n';
import { IsoLevelPreviewCanvas } from '../preview/IsoLevelPreviewCanvas';
import { UiBadge, UiButton, UiTextInput } from '../ui';
import { LevelRenderErrorBoundary } from './LevelRenderErrorBoundary';
import { ModalFrame } from './ModalShell';
import {
  AlertTriangleIcon,
  CompletionsIcon,
  HeartIcon,
  LinkShareIcon,
} from './StudioIcons';

export interface LevelPreviewBadge {
  readonly label: string;
  readonly variant: 'completed' | 'current' | 'error';
}

export interface LevelPreviewStats {
  readonly likesCount: number;
  readonly isLiked: boolean;
  readonly completionsCount: number;
  readonly isCompleted: boolean;
}

export interface LibraryPreviewActions {
  readonly onEdit: () => void;
  readonly onSharePublish: () => void;
  readonly onRename: (newTitle: string) => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
}

export interface LevelPreviewOverlayProps {
  readonly previewKey: string;
  /** Геометрия карты; `null` означает повреждённую облачную запись (запуск и рендер блокируются). */
  readonly level: LevelData | null;
  readonly levelTitle: string;
  readonly metaText: string;
  readonly badge?: LevelPreviewBadge | null;
  readonly communityStats?: LevelPreviewStats | null;
  /** Полный набор действий для карты из «Моей библиотеки» (перенесены из карточки списка в превью). */
  readonly libraryActions?: LibraryPreviewActions | null;
  /** Локализованный текст ошибки, если облачный уровень не прошёл валидацию. */
  readonly corruptedErrorText?: string | null;
  readonly onBack: () => void;
  readonly onClose: () => void;
  readonly onPlay?: () => void;
  readonly onShareLink?: () => void;
}

/**
 * Единый оверлей предпросмотра уровня поверх списка (для «Кампании», «Моей библиотеки»
 * и «Уровней сообщества»):
 * - защищён `LevelRenderErrorBoundary` от сбоев отрисовки нестандартных облачных карт;
 * - при повреждённой облачной записи блокирует предпросмотр и запуск, показывая ошибку и кнопку возврата;
 * - для карт из «Моей библиотеки» размещает все действия (Играть, Редактировать, Экспорт/Публикация,
 *   Переименование, Копия, Удалить) внутри окна превью вместо загромождения списка.
 */
export const LevelPreviewOverlay: React.FC<LevelPreviewOverlayProps> = ({
  previewKey,
  level,
  levelTitle,
  metaText,
  badge,
  communityStats,
  libraryActions,
  corruptedErrorText,
  onBack,
  onClose,
  onPlay,
  onShareLink,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(levelTitle);

  useEffect(() => {
    setIsRenaming(false);
    setRenameDraft(levelTitle);
  }, [previewKey, levelTitle]);

  const isCorrupted = !level || Boolean(corruptedErrorText);

  const commitRename = () => {
    const clean = renameDraft.trim();
    setIsRenaming(false);
    if (clean && clean !== levelTitle) {
      libraryActions?.onRename(clean);
    }
  };

  return (
    <ModalFrame
      asOverlay
      scrollable
      keyboardAvoiding={Boolean(libraryActions)}
      maxHeightFraction={0.9}
      title={t.levelPreviewModal.title}
      onBack={onBack}
      onClose={onClose}
      onBackdropPress={onBack}
      footer={
        isCorrupted ? (
          <UiButton
            variant="primary"
            size="lg"
            fullWidth
            onPress={onBack}
            label={t.levelPreviewModal.backToListBtn}
          />
        ) : libraryActions ? (
          <View style={styles.footerActionsCol}>
            <View style={styles.primaryPairRow}>
              {onPlay && (
                <UiButton
                  flex
                  variant="primary"
                  size="lg"
                  onPress={onPlay}
                  label={t.levelPreviewModal.playBtn}
                />
              )}
              <UiButton
                flex
                variant="secondary"
                size="lg"
                onPress={libraryActions.onEdit}
                label={t.levelPreviewModal.editBtn}
              />
            </View>

            <UiButton
              variant="secondary"
              size="md"
              fullWidth
              onPress={libraryActions.onSharePublish}
              label={t.levelPreviewModal.sharePublishBtn}
            />

            <View style={styles.utilityRow}>
              <UiButton
                flex
                variant="secondary"
                size="sm"
                onPress={() => {
                  setRenameDraft(levelTitle);
                  setIsRenaming((prev) => !prev);
                }}
                label={t.levelPreviewModal.renameBtn}
              />
              <UiButton
                flex
                variant="secondary"
                size="sm"
                onPress={libraryActions.onDuplicate}
                label={t.levelPreviewModal.duplicateBtn}
              />
              <UiButton
                flex
                variant="danger"
                size="sm"
                onPress={libraryActions.onDelete}
                label={t.levelPreviewModal.deleteBtn}
              />
            </View>
          </View>
        ) : (
          <View style={styles.footerActionsCol}>
            {onPlay && (
              <UiButton
                variant="primary"
                size="lg"
                fullWidth
                onPress={onPlay}
                label={t.levelPreviewModal.playBtn}
              />
            )}
            {onShareLink && (
              <UiButton
                variant="secondary"
                size="md"
                fullWidth
                onPress={onShareLink}
                label={t.levelPreviewModal.shareLinkBtn}
                iconLeft={
                  <LinkShareIcon color={shellTheme.textPrimary} size={14} />
                }
              />
            )}
          </View>
        )
      }
    >
      {isCorrupted ? (
        <View style={styles.corruptedCard}>
          <View style={styles.corruptedHeaderRow}>
            <AlertTriangleIcon color={shellTheme.dangerText} size={18} />
            <Text style={styles.corruptedTitle}>
              {t.levelPreviewModal.corruptedTitle}
            </Text>
          </View>
          <Text style={styles.corruptedDesc}>
            {corruptedErrorText ?? t.levelPreviewModal.corruptedDescription}
          </Text>
        </View>
      ) : (
        <LevelRenderErrorBoundary
          resetKey={previewKey}
          shellTheme={shellTheme}
          compact
          title={t.levelErrorBoundary.title}
          description={t.levelErrorBoundary.description}
        >
          <IsoLevelPreviewCanvas level={level} height={210} />
        </LevelRenderErrorBoundary>
      )}

      <View style={styles.metaCard}>
        {isRenaming && libraryActions ? (
          <View style={styles.renameRow}>
            <UiTextInput
              compact
              value={renameDraft}
              onChangeText={setRenameDraft}
              autoFocus
              selectTextOnFocus
              placeholder={t.levelsModal.renamePlaceholder}
              style={styles.renameInput}
              onSubmitEditing={commitRename}
            />
            <UiButton
              size="md"
              variant="primary"
              onPress={commitRename}
              label={t.levelsModal.renameConfirmBtn}
            />
          </View>
        ) : (
          <View style={styles.titleRow}>
            <Text style={styles.levelTitleText}>{levelTitle}</Text>
            {badge && (
              <UiBadge
                label={badge.label}
                tone={
                  badge.variant === 'completed'
                    ? 'success'
                    : badge.variant === 'error'
                      ? 'danger'
                      : 'orange'
                }
              />
            )}
          </View>
        )}

        <Text style={styles.metaText}>{metaText}</Text>

        {communityStats && !isCorrupted && (
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <HeartIcon
                filled={communityStats.isLiked || communityStats.likesCount > 0}
                color={
                  communityStats.isLiked
                    ? BOARD_COLORS.orangePortal
                    : shellTheme.textSecondary
                }
                size={13}
              />
              <Text
                style={[
                  styles.statText,
                  communityStats.isLiked && styles.likesStatTextActive,
                ]}
              >
                {t.communityModal.likesStat(communityStats.likesCount)}
              </Text>
            </View>

            <View style={styles.statItem}>
              <CompletionsIcon
                filled={communityStats.isCompleted}
                color={
                  communityStats.isCompleted
                    ? shellTheme.successText
                    : shellTheme.textSecondary
                }
                size={13}
              />
              <Text
                style={[
                  styles.statText,
                  communityStats.isCompleted &&
                    styles.completionsStatTextActive,
                ]}
              >
                {t.communityModal.completionsStat(
                  communityStats.completionsCount,
                )}
              </Text>
            </View>
          </View>
        )}
      </View>
    </ModalFrame>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    corruptedCard: {
      padding: 14,
      borderWidth: 2,
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
      gap: 8,
    },
    corruptedHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    corruptedTitle: {
      flex: 1,
      fontSize: 12,
      fontWeight: '900',
      color: shell.dangerText,
      letterSpacing: 0.6,
    },
    corruptedDesc: {
      fontSize: 12,
      fontWeight: '600',
      color: shell.textPrimary,
      lineHeight: 17,
    },
    metaCard: {
      padding: 11,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      gap: 5,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 7,
    },
    levelTitleText: {
      flexShrink: 1,
      fontSize: 16,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.3,
    },
    badge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    badgeCompleted: {
      backgroundColor: shell.successBadgeBg,
    },
    badgeCurrent: {
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    badgeError: {
      backgroundColor: shell.dangerBadgeBg,
    },
    badgeText: {
      fontSize: 9,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      letterSpacing: 0.5,
    },
    renameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    renameInput: {
      flex: 1,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
      paddingHorizontal: 9,
      paddingVertical: 5,
      fontSize: 14,
      fontWeight: '700',
      color: shell.textPrimary,
    },
    renameSaveBtn: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      backgroundColor: shell.accentFill,
    },
    renameSaveText: {
      color: shell.accentText,
      fontSize: 11,
      fontWeight: '900',
    },
    metaText: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 12,
      marginTop: 2,
    },
    statItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    statText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.textSecondary,
      letterSpacing: 0.3,
    },
    likesStatTextActive: {
      color: shell.orangeAccent,
    },
    completionsStatTextActive: {
      color: shell.successText,
    },
    footerActionsCol: {
      gap: 8,
    },
    primaryPairRow: {
      flexDirection: 'row',
      gap: 8,
    },
    flexAction: {
      flex: 1,
    },
    playBtn: {
      paddingVertical: 11,
      paddingHorizontal: 10,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playBtnText: {
      fontSize: 11.5,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.7,
    },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 10,
      paddingHorizontal: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    secondaryBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    utilityRow: {
      flexDirection: 'row',
      gap: 7,
    },
    utilityBtn: {
      flex: 1,
      paddingVertical: 8,
      paddingHorizontal: 6,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    utilityBtnDanger: {
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
    },
    utilityBtnText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.4,
    },
    utilityBtnDangerText: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.dangerText,
      letterSpacing: 0.4,
    },
  });
}
