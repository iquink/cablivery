import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { AchievementChallengeId, useAppPreferences } from '../../i18n';
import { AchievementStats } from '../../storage/achievementsStorage';
import { TrophyIcon } from './StudioIcons';
import { useModalSheetMaxHeight } from './useModalSheetMaxHeight';

export interface AchievementsModalProps {
  readonly visible: boolean;
  readonly campaignCompleted: number;
  readonly campaignTotal: number;
  readonly communityCompleted: number;
  readonly communityLiked: number;
  readonly workshopCount: number;
  readonly achievementStats: AchievementStats;
  readonly onClose: () => void;
}

/**
 * Модальное окно раздела «Достижения» (`Achievements`):
 * отображает общую статистику прогресса, накопительные тактические счётчики
 * (победы без Туннельной пушки, соблюдение лимита кабеля, телепортации ящиков и багов)
 * и список испытаний с живым прогрессом (бейдж «СКОРО / COMING SOON» выводится только
 * у карточек с явным флагом `comingSoon: true`).
 */
export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  visible,
  campaignCompleted,
  campaignTotal,
  communityCompleted,
  communityLiked,
  workshopCount,
  achievementStats,
  onClose,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const sheetMaxHeight = useModalSheetMaxHeight(0.88);

  const resolveChallengeProgress = (
    id: AchievementChallengeId,
    defaultTarget: number,
  ): { current: number; target: number } => {
    switch (id) {
      case 'ach-first-line':
        return {
          current: campaignCompleted,
          target: Math.max(1, campaignTotal),
        };
      case 'ach-no-tunnel-gun':
        return {
          current: achievementStats.noTunnelGunWins,
          target: defaultTarget,
        };
      case 'ach-within-budget':
        return {
          current: achievementStats.withinCableLimitWins,
          target: defaultTarget,
        };
      case 'ach-portal-logistics':
        return {
          current: achievementStats.portalEntityTeleports,
          target: defaultTarget,
        };
      case 'ach-architect':
        return {
          current: workshopCount,
          target: defaultTarget,
        };
    }
  };

  return (
    <Modal
      visible={visible}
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
            <View style={styles.headerTitleRow}>
              <TrophyIcon color={shellTheme.textPrimary} size={16} />
              <Text numberOfLines={1} style={styles.modalTitle}>
                {t.achievementsModal.title}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.bodyContent}
          >
            <View style={styles.bannerCard}>
              <View style={styles.soonBadge}>
                <Text style={styles.soonBadgeText}>
                  {t.achievementsModal.soonBadge}
                </Text>
              </View>
              <Text style={styles.soonDescription}>
                {t.achievementsModal.soonDescription}
              </Text>
            </View>

            {/* Блок общего прогресса */}
            <Text style={styles.sectionHeading}>
              {t.achievementsModal.progressSectionTitle}
            </Text>

            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>
                  {campaignCompleted}/{campaignTotal}
                </Text>
                <Text style={styles.statLabel}>
                  {t.achievementsModal.statCampaign}
                </Text>
              </View>

              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{communityCompleted}</Text>
                <Text style={styles.statLabel}>
                  {t.achievementsModal.statCommunity}
                </Text>
              </View>

              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{communityLiked}</Text>
                <Text style={styles.statLabel}>
                  {t.achievementsModal.statLikes}
                </Text>
              </View>

              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{workshopCount}</Text>
                <Text style={styles.statLabel}>
                  {t.achievementsModal.statWorkshop}
                </Text>
              </View>
            </View>

            {/* Тактические счётчики игровых механик */}
            <Text style={styles.sectionHeading}>
              {t.achievementsModal.gameplaySectionTitle}
            </Text>

            <View style={styles.tacticalList}>
              <View style={styles.tacticalRowCard}>
                <Text style={styles.tacticalLabel}>
                  {t.achievementsModal.statNoTunnelGun}
                </Text>
                <View style={styles.tacticalCounterBadge}>
                  <Text style={styles.tacticalCounterText}>
                    {achievementStats.noTunnelGunWins}
                  </Text>
                </View>
              </View>

              <View style={styles.tacticalRowCard}>
                <Text style={styles.tacticalLabel}>
                  {t.achievementsModal.statWithinCableLimit}
                </Text>
                <View style={styles.tacticalCounterBadge}>
                  <Text style={styles.tacticalCounterText}>
                    {achievementStats.withinCableLimitWins}
                  </Text>
                </View>
              </View>

              <View style={styles.tacticalRowCard}>
                <View style={styles.tacticalLabelCol}>
                  <Text style={styles.tacticalLabel}>
                    {t.achievementsModal.statPortalTeleports}
                  </Text>
                  <Text style={styles.tacticalSublabel}>
                    {t.achievementsModal.statPortalTeleportsBreakdown(
                      achievementStats.portalCrateTeleports,
                      achievementStats.portalMonsterTeleports,
                    )}
                  </Text>
                </View>
                <View style={styles.tacticalCounterBadge}>
                  <Text style={styles.tacticalCounterText}>
                    {achievementStats.portalEntityTeleports}
                  </Text>
                </View>
              </View>
            </View>

            {/* Список испытаний с живыми счётчиками и полосами прогресса */}
            <Text style={styles.sectionHeading}>
              {t.achievementsModal.upcomingSectionTitle}
            </Text>

            <View style={styles.upcomingList}>
              {t.achievementsModal.items.map((ach) => {
                const { current, target } = resolveChallengeProgress(
                  ach.id,
                  ach.target,
                );
                const clamped = Math.min(current, target);
                const ratio = target > 0 ? clamped / target : 0;
                const isTargetMet = current >= target;

                return (
                  <View key={ach.id} style={styles.achCard}>
                    <View style={styles.achTopRow}>
                      <View style={styles.achTextCol}>
                        <Text style={styles.achTitle}>{ach.title}</Text>
                        <Text style={styles.achDesc}>{ach.description}</Text>
                      </View>

                      <View style={styles.achRightCol}>
                        <Text
                          style={[
                            styles.achProgressFraction,
                            isTargetMet && styles.achProgressFractionDone,
                          ]}
                        >
                          {clamped}/{target}
                        </Text>
                        {ach.comingSoon && (
                          <View style={styles.lockedTag}>
                            <Text style={styles.lockedTagText}>
                              {t.achievementsModal.lockedTag}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <View style={styles.progressBarTrack}>
                      <View
                        style={[
                          styles.progressBarFill,
                          {
                            width: `${Math.round(ratio * 100)}%`,
                            backgroundColor: isTargetMet
                              ? shellTheme.successBadgeBg
                              : BOARD_COLORS.orangePortal,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.closeBtnText}>
                {t.achievementsModal.closeBtn}
              </Text>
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
      // Высота ограничивается инлайн-значением от высоты окна; шапка остаётся на месте,
      // а ScrollView (`scrollArea`) сжимается и прокручивается внутри рамки.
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
    headerTitleRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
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
      gap: 11,
    },
    bannerCard: {
      padding: 12,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      borderLeftWidth: 6,
      borderLeftColor: BOARD_COLORS.orangePortal,
      backgroundColor: shell.surface,
      gap: 7,
    },
    soonBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 7,
      paddingVertical: 3,
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    soonBadgeText: {
      fontSize: 9.5,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      letterSpacing: 0.6,
    },
    soonDescription: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
      lineHeight: 16,
    },
    sectionHeading: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.7,
      marginTop: 2,
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    statBox: {
      width: '48.4%',
      padding: 10,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      gap: 3,
    },
    statNumber: {
      fontSize: 18,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    statLabel: {
      fontSize: 10,
      fontWeight: '700',
      color: shell.textSecondary,
    },
    tacticalList: {
      gap: 7,
    },
    tacticalRowCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 9,
      paddingHorizontal: 11,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    tacticalLabelCol: {
      flex: 1,
      gap: 2,
    },
    tacticalLabel: {
      flex: 1,
      fontSize: 11.5,
      fontWeight: '800',
      color: shell.textPrimary,
      lineHeight: 15,
    },
    tacticalSublabel: {
      fontSize: 10,
      fontWeight: '700',
      color: shell.textSecondary,
    },
    tacticalCounterBadge: {
      minWidth: 34,
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderWidth: 1.6,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tacticalCounterText: {
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    upcomingList: {
      gap: 8,
    },
    achCard: {
      padding: 10,
      borderWidth: 1.6,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      gap: 8,
    },
    achTopRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    achTextCol: {
      flex: 1,
      gap: 2,
    },
    achTitle: {
      fontSize: 12,
      fontWeight: '800',
      color: shell.textPrimary,
    },
    achDesc: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
      lineHeight: 15,
    },
    achRightCol: {
      alignItems: 'flex-end',
      gap: 4,
    },
    achProgressFraction: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    achProgressFractionDone: {
      color: shell.successBadgeBg,
    },
    lockedTag: {
      paddingHorizontal: 6,
      paddingVertical: 3,
      borderWidth: 1.4,
      borderColor: shell.borderDisabled,
      backgroundColor: shell.surfaceSubtle,
    },
    lockedTagText: {
      fontSize: 9,
      fontWeight: '900',
      color: shell.textSecondary,
      letterSpacing: 0.5,
    },
    progressBarTrack: {
      height: 5,
      width: '100%',
      backgroundColor: shell.surfaceSubtle,
      borderWidth: 1,
      borderColor: shell.border,
      overflow: 'hidden',
    },
    progressBarFill: {
      height: '100%',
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
