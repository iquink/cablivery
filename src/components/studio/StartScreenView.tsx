import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import {
  CampaignRouteIcon,
  CommunityGlobeIcon,
  GearIcon,
  TrophyIcon,
  WorkshopGridIcon,
} from './StudioIcons';

export interface StartScreenViewProps {
  readonly campaignCompletedCount: number;
  readonly campaignTotalCount: number;
  readonly isCampaignAllCompleted: boolean;
  readonly isCampaignReplayInProgress: boolean;
  readonly localLevelsCount: number;
  readonly onContinueCampaign: () => void;
  readonly onReplayCampaignFromStart: () => void;
  readonly onOpenCampaignStages: () => void;
  readonly onOpenCommunity: () => void;
  readonly onOpenWorkshop: () => void;
  readonly onOpenAchievements: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenPrivacy: () => void;
  readonly onOpenTerms: () => void;
}

/**
 * Стартовый экран Cablivery в эстетике Swiss minimalism:
 * три ключевых направления (Кампания, Комьюнити, Редактор уровней),
 * сервисные разделы (Достижения, Настройки) и подвал с юридическими документами.
 */
export const StartScreenView: React.FC<StartScreenViewProps> = ({
  campaignCompletedCount,
  campaignTotalCount,
  isCampaignAllCompleted,
  isCampaignReplayInProgress,
  localLevelsCount,
  onContinueCampaign,
  onReplayCampaignFromStart,
  onOpenCampaignStages,
  onOpenCommunity,
  onOpenWorkshop,
  onOpenAchievements,
  onOpenSettings,
  onOpenPrivacy,
  onOpenTerms,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  const hasStartedCampaign = campaignCompletedCount > 0;

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topSection}>
        {/* Шапка бренда */}
        <View style={styles.heroBlock}>
          <View style={styles.brandRow}>
            <View style={styles.brandPlate}>
              <Text style={styles.brandPlateText}>CABLIVERY</Text>
            </View>
            <View style={styles.versionTag}>
              <Text style={styles.versionTagText}>1.0</Text>
            </View>
          </View>
          <Text style={styles.taglineText}>{t.startScreen.tagline}</Text>
        </View>

        {/* Три основных раздела */}
        <View style={styles.mainCardsCol}>
          {/* 1. Кампания */}
          <View style={[styles.primaryCard, styles.campaignCardAccent]}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.iconBox}>
                <CampaignRouteIcon color={shellTheme.textPrimary} size={19} />
              </View>
              <View style={styles.cardTitleCol}>
                <View style={styles.titleWithBadgeRow}>
                  <Text style={styles.cardTitleText}>
                    {t.startScreen.campaignTitle}
                  </Text>
                  <View
                    style={[
                      styles.countBadge,
                      isCampaignAllCompleted && styles.countBadgeCompleted,
                    ]}
                  >
                    <Text
                      style={[
                        styles.countBadgeText,
                        isCampaignAllCompleted &&
                          styles.countBadgeCompletedText,
                      ]}
                    >
                      {t.startScreen.campaignProgressBadge(
                        campaignCompletedCount,
                        campaignTotalCount,
                      )}
                    </Text>
                  </View>
                </View>
                <Text style={styles.cardSubtitleText}>
                  {t.startScreen.campaignSubtitle}
                </Text>
              </View>
            </View>

            {isCampaignAllCompleted ? (
              <View style={styles.campaignActionsStack}>
                {isCampaignReplayInProgress && (
                  <Pressable
                    onPress={onContinueCampaign}
                    style={({ pressed }) => [
                      styles.campaignFullWidthPrimaryBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.campaignPrimaryBtnText}>
                      {t.startScreen.campaignContinueBtn}
                    </Text>
                  </Pressable>
                )}

                <View style={styles.campaignActionsRow}>
                  <Pressable
                    onPress={onReplayCampaignFromStart}
                    style={({ pressed }) => [
                      isCampaignReplayInProgress
                        ? styles.campaignReplaySecondaryBtn
                        : styles.campaignPrimaryBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text
                      style={
                        isCampaignReplayInProgress
                          ? styles.campaignSecondaryBtnText
                          : styles.campaignPrimaryBtnText
                      }
                    >
                      {t.startScreen.campaignReplayBtn}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={onOpenCampaignStages}
                    style={({ pressed }) => [
                      styles.campaignSecondaryBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.campaignSecondaryBtnText}>
                      {t.startScreen.campaignStagesBtn}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.campaignActionsRow}>
                <Pressable
                  onPress={onContinueCampaign}
                  style={({ pressed }) => [
                    styles.campaignPrimaryBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.campaignPrimaryBtnText}>
                    {hasStartedCampaign
                      ? t.startScreen.campaignContinueBtn
                      : t.startScreen.campaignStartBtn}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={onOpenCampaignStages}
                  style={({ pressed }) => [
                    styles.campaignSecondaryBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.campaignSecondaryBtnText}>
                    {t.startScreen.campaignStagesBtn}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* 2. Комьюнити (без счётчика пройденных карт на входной карточке) */}
          <Pressable
            onPress={onOpenCommunity}
            style={({ pressed }) => [
              styles.primaryCard,
              pressed && styles.btnPressed,
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.iconBox}>
                <CommunityGlobeIcon color={shellTheme.textPrimary} size={19} />
              </View>
              <View style={styles.cardTitleCol}>
                <Text style={styles.cardTitleText}>
                  {t.startScreen.communityTitle}
                </Text>
                <Text style={styles.cardSubtitleText}>
                  {t.startScreen.communitySubtitle}
                </Text>
              </View>
              <Text style={styles.chevronText}>→</Text>
            </View>
          </Pressable>

          {/* 3. Редактор уровней */}
          <Pressable
            onPress={onOpenWorkshop}
            style={({ pressed }) => [
              styles.primaryCard,
              pressed && styles.btnPressed,
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.iconBox}>
                <WorkshopGridIcon color={shellTheme.textPrimary} size={19} />
              </View>
              <View style={styles.cardTitleCol}>
                <View style={styles.titleWithBadgeRow}>
                  <Text style={styles.cardTitleText}>
                    {t.startScreen.workshopTitle}
                  </Text>
                  <View style={styles.subtleCountBadge}>
                    <Text style={styles.subtleCountBadgeText}>
                      {t.startScreen.workshopCountBadge(localLevelsCount)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.cardSubtitleText}>
                  {t.startScreen.workshopSubtitle}
                </Text>
              </View>
              <Text style={styles.chevronText}>→</Text>
            </View>
          </Pressable>
        </View>
      </View>

      {/* Сервисные кнопки и формальности */}
      <View style={styles.bottomSection}>
        <View style={styles.serviceRow}>
          <Pressable
            onPress={onOpenAchievements}
            style={({ pressed }) => [
              styles.serviceBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <TrophyIcon color={shellTheme.textPrimary} size={15} />
            <Text style={styles.serviceBtnText}>
              {t.startScreen.achievementsBtn}
            </Text>
          </Pressable>

          <Pressable
            onPress={onOpenSettings}
            style={({ pressed }) => [
              styles.serviceBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <GearIcon color={shellTheme.textPrimary} size={15} />
            <Text style={styles.serviceBtnText}>
              {t.startScreen.settingsBtn}
            </Text>
          </Pressable>
        </View>

        <View style={styles.legalLinksRow}>
          <Pressable
            onPress={onOpenPrivacy}
            style={({ pressed }) => [
              styles.legalLinkBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.legalLinkText}>
              {t.startScreen.privacyLink}
            </Text>
          </Pressable>

          <Text style={styles.legalDot}>·</Text>

          <Pressable
            onPress={onOpenTerms}
            style={({ pressed }) => [
              styles.legalLinkBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.legalLinkText}>{t.startScreen.termsLink}</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingTop: 18,
      paddingBottom: 14,
      gap: 20,
      backgroundColor: shell.bg,
    },
    topSection: {
      gap: 18,
    },
    heroBlock: {
      paddingBottom: 14,
      borderBottomWidth: 2.5,
      borderBottomColor: shell.borderStrong,
      gap: 9,
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    brandPlate: {
      paddingVertical: 7,
      paddingHorizontal: 12,
      backgroundColor: shell.brandBadgeBg,
      borderWidth: 2.5,
      borderColor: shell.brandBadgeBorder,
    },
    brandPlateText: {
      fontSize: 18,
      fontWeight: '900',
      letterSpacing: 1.6,
      color: shell.brandBadgeText,
    },
    versionTag: {
      paddingVertical: 4,
      paddingHorizontal: 7,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    versionTagText: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.textSecondary,
      letterSpacing: 0.6,
    },
    taglineText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textSecondary,
      letterSpacing: 0.7,
    },
    mainCardsCol: {
      gap: 12,
    },
    primaryCard: {
      padding: 14,
      borderWidth: 2.5,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      gap: 12,
    },
    campaignCardAccent: {
      borderLeftWidth: 7,
      borderLeftColor: BOARD_COLORS.orangePortal,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    iconBox: {
      width: 38,
      height: 38,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitleCol: {
      flex: 1,
      gap: 4,
    },
    titleWithBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    cardTitleText: {
      fontSize: 15,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.7,
    },
    cardSubtitleText: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
      lineHeight: 15,
    },
    countBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      backgroundColor: shell.accentFill,
    },
    countBadgeCompleted: {
      backgroundColor: shell.successBadgeBg,
    },
    countBadgeText: {
      fontSize: 9.5,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.5,
    },
    countBadgeCompletedText: {
      color: BOARD_COLORS.white,
    },
    subtleCountBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderWidth: 1.4,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
    },
    subtleCountBadgeText: {
      fontSize: 9.5,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.5,
    },
    chevronText: {
      fontSize: 16,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    campaignActionsStack: {
      gap: 8,
    },
    campaignActionsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    campaignFullWidthPrimaryBtn: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    campaignPrimaryBtn: {
      flex: 1,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    campaignPrimaryBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.7,
    },
    campaignReplaySecondaryBtn: {
      flex: 1,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
    },
    campaignSecondaryBtn: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
    },
    campaignSecondaryBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    bottomSection: {
      paddingTop: 12,
      borderTopWidth: 1.5,
      borderTopColor: shell.border,
      gap: 12,
    },
    serviceRow: {
      flexDirection: 'row',
      gap: 10,
    },
    serviceBtn: {
      flex: 1,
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
    serviceBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    legalLinksRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    legalLinkBtn: {
      paddingVertical: 3,
      paddingHorizontal: 4,
    },
    legalLinkText: {
      fontSize: 11,
      fontWeight: '700',
      color: shell.textSecondary,
      textDecorationLine: 'underline',
    },
    legalDot: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.textSecondary,
    },
  });
}
