import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LevelData } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { IsoLevelPreviewCanvas } from '../preview/IsoLevelPreviewCanvas';
import { ModalFrame } from './ModalShell';
import { BrokenFlagIcon, HeartIcon, LinkShareIcon } from './StudioIcons';

export interface LevelPreviewBadge {
  readonly label: string;
  readonly variant: 'completed' | 'current';
}

export interface LevelPreviewStats {
  readonly likesCount: number;
  readonly isLiked: boolean;
  readonly brokenReportsCount: number;
}

export interface LevelPreviewOverlayProps {
  readonly level: LevelData;
  readonly levelTitle: string;
  readonly metaText: string;
  readonly badge?: LevelPreviewBadge | null;
  readonly communityStats?: LevelPreviewStats | null;
  readonly onBack: () => void;
  readonly onClose: () => void;
  readonly onPlay: () => void;
  readonly onShareLink?: () => void;
}

/**
 * Единый оверлей предпросмотра уровня поверх списка (используется и в «Кампании»,
 * и в «Уровнях сообщества»): работает на общем каркасе `ModalFrame` с кнопкой «← Назад»
 * (возврат к списку), крестиком `×` и кнопкой «Играть» в нижней панели.
 */
export const LevelPreviewOverlay: React.FC<LevelPreviewOverlayProps> = ({
  level,
  levelTitle,
  metaText,
  badge,
  communityStats,
  onBack,
  onClose,
  onPlay,
  onShareLink,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <ModalFrame
      asOverlay
      scrollable
      maxHeightFraction={0.9}
      title={t.levelPreviewModal.title}
      onBack={onBack}
      onClose={onClose}
      onBackdropPress={onBack}
      footer={
        <View style={styles.footerActionsCol}>
          <Pressable
            onPress={onPlay}
            style={({ pressed }) => [
              styles.playBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.playBtnText}>
              {t.levelPreviewModal.playBtn}
            </Text>
          </Pressable>

          {onShareLink && (
            <Pressable
              onPress={onShareLink}
              style={({ pressed }) => [
                styles.secondaryBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <LinkShareIcon color={shellTheme.textPrimary} size={14} />
              <Text style={styles.secondaryBtnText}>
                {t.levelPreviewModal.shareLinkBtn}
              </Text>
            </Pressable>
          )}
        </View>
      }
    >
      <IsoLevelPreviewCanvas level={level} height={216} />

      <View style={styles.metaCard}>
        <View style={styles.titleRow}>
          <Text style={styles.levelTitleText}>{levelTitle}</Text>
          {badge && (
            <View
              style={[
                styles.badge,
                badge.variant === 'completed'
                  ? styles.badgeCompleted
                  : styles.badgeCurrent,
              ]}
            >
              <Text style={styles.badgeText}>{badge.label}</Text>
            </View>
          )}
        </View>

        <Text style={styles.metaText}>{metaText}</Text>

        {communityStats && (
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
                  styles.likesStatText,
                  communityStats.isLiked && styles.likesStatTextActive,
                ]}
              >
                {t.communityModal.likesStat(communityStats.likesCount)}
              </Text>
            </View>

            {communityStats.brokenReportsCount > 0 && (
              <View style={styles.statItem}>
                <BrokenFlagIcon color={shellTheme.dangerText} size={13} />
                <Text style={styles.brokenIndicatorText}>
                  {t.communityModal.brokenBadge(
                    communityStats.brokenReportsCount,
                  )}
                </Text>
              </View>
            )}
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
    badgeText: {
      fontSize: 9,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      letterSpacing: 0.5,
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
      gap: 10,
      marginTop: 2,
    },
    statItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    likesStatText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.textSecondary,
      letterSpacing: 0.3,
    },
    likesStatTextActive: {
      color: shell.orangeAccent,
    },
    brokenIndicatorText: {
      fontSize: 10,
      fontWeight: '800',
      color: shell.dangerText,
      letterSpacing: 0.3,
    },
    footerActionsCol: {
      gap: 8,
    },
    playBtn: {
      paddingVertical: 12,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    playBtnText: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.8,
    },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 10,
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
  });
}
