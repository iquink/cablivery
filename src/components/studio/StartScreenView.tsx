import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { APP_HEADER_METRICS } from './StudioHeader';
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
}

/**
 * Стартовый экран Cablivery, отображаемый только при запуске приложения.
 * Верхняя шапка выровнена по высоте и стилю с `StudioHeader` (без номера версии),
 * а юридические документы перенесены внутрь окна «Настройки».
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
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  const hasStartedCampaign = campaignCompletedCount > 0;

  return (
    <View style={styles.root}>
      {/* Унифицированная шапка без версии (размеры синхронизированы с StudioHeader) */}
      <View style={styles.topBar}>
        <View style={styles.brandBadge}>
          <Text style={styles.brandBadgeText}>CABLIVERY</Text>
        </View>
      </View>

      <View style={styles.subHeader}>
        <Text style={styles.taglineText}>{t.startScreen.tagline}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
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

          {/* 2. Комьюнити */}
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

        {/* Сервисные кнопки (правовая информация и версия — внутри «Настроек») */}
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
        </View>
      </ScrollView>
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: shell.bg,
    },
    btnPressed: {
      opacity: 0.74,
    },
    topBar: {
      minHeight: APP_HEADER_METRICS.minHeight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: APP_HEADER_METRICS.paddingHorizontal,
      paddingVertical: APP_HEADER_METRICS.paddingVertical,
      borderBottomWidth: APP_HEADER_METRICS.borderBottomWidth,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.bg,
    },
    brandBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: APP_HEADER_METRICS.brandPaddingVertical,
      paddingHorizontal: APP_HEADER_METRICS.brandPaddingHorizontal,
      backgroundColor: shell.brandBadgeBg,
      borderWidth: 2,
      borderColor: shell.brandBadgeBorder,
    },
    brandBadgeText: {
      fontSize: APP_HEADER_METRICS.brandFontSize,
      fontWeight: '900',
      letterSpacing: APP_HEADER_METRICS.brandLetterSpacing,
      color: shell.brandBadgeText,
    },
    subHeader: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: shell.border,
      backgroundColor: shell.bg,
    },
    taglineText: {
      fontSize: 10.5,
      fontWeight: '800',
      color: shell.textSecondary,
      letterSpacing: 0.6,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 16,
      gap: 20,
      backgroundColor: shell.bg,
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
  });
}
