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
import { useAppPreferences } from '../../i18n';
import { TrophyIcon } from './StudioIcons';

export interface AchievementsModalProps {
  readonly visible: boolean;
  readonly campaignCompleted: number;
  readonly campaignTotal: number;
  readonly communityCompleted: number;
  readonly communityLiked: number;
  readonly workshopCount: number;
  readonly onClose: () => void;
}

/**
 * Модальное окно раздела «Достижения» (`Achievements`):
 * выводит живые локальные счётчики игрока из `AsyncStorage` и превью будущих испытаний со статусом «Скоро».
 */
export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  visible,
  campaignCompleted,
  campaignTotal,
  communityCompleted,
  communityLiked,
  workshopCount,
  onClose,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.dialogSheet} onPress={() => undefined}>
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

          <ScrollView contentContainerStyle={styles.bodyContent}>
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

            <Text style={styles.sectionHeading}>
              {t.achievementsModal.upcomingSectionTitle}
            </Text>

            <View style={styles.upcomingList}>
              {t.achievementsModal.items.map((ach) => (
                <View key={ach.id} style={styles.achCard}>
                  <View style={styles.achTextCol}>
                    <Text style={styles.achTitle}>{ach.title}</Text>
                    <Text style={styles.achDesc}>{ach.description}</Text>
                  </View>
                  <View style={styles.lockedTag}>
                    <Text style={styles.lockedTagText}>
                      {t.achievementsModal.lockedTag}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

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
          </ScrollView>
        </Pressable>
      </Pressable>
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
      maxHeight: '86%',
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
    bodyContent: {
      padding: 14,
      gap: 12,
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
    sectionHeading: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.7,
      marginTop: 2,
    },
    upcomingList: {
      gap: 8,
    },
    achCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderWidth: 1.6,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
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
    closeBtn: {
      paddingVertical: 11,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
      marginTop: 2,
    },
    closeBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.8,
    },
  });
}
