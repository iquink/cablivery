import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BORDERS, GAP, ShellTheme, SPACING, TYPOGRAPHY } from '../../theme';
import { useAppPreferences } from '../../i18n';
import { UiBadge, UiButton, UiCard } from '../ui';
import { ModalShell } from './ModalShell';
import {
  FolderListIcon,
  GearIcon,
  HomeIcon,
  PlayTriangleIcon,
  TrophyIcon,
  WorkshopGridIcon,
} from './StudioIcons';

export interface AppMenuModalProps {
  readonly visible: boolean;
  /** `true`, когда пользователь уже на главном экране — скрывает пункты «Домой» и «Продолжить». */
  readonly isOnStartScreen?: boolean;
  readonly onClose: () => void;
  readonly onGoHome: () => void;
  readonly onOpenLevelsHub: () => void;
  readonly onOpenLevelEditor: () => void;
  readonly onOpenAchievements: () => void;
  readonly onOpenAppSettings: () => void;
}

/**
 * Главное меню Cablivery на базе `ModalShell`, `UiButton`, `UiCard` и `UiBadge`.
 */
export const AppMenuModal: React.FC<AppMenuModalProps> = ({
  visible,
  isOnStartScreen = false,
  onClose,
  onGoHome,
  onOpenLevelsHub,
  onOpenLevelEditor,
  onOpenAchievements,
  onOpenAppSettings,
}) => {
  const { language, themeMode, shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <ModalShell
      visible={visible}
      animationType="fade"
      title={t.appMenu.title}
      onClose={onClose}
      headerRightExtra={
        !isOnStartScreen ? (
          <UiButton
            size="sm"
            variant="secondary"
            onPress={onGoHome}
            label={t.appMenu.homeBtn}
            iconLeft={<HomeIcon color={shellTheme.textPrimary} size={13} />}
          />
        ) : undefined
      }
      scrollable
      contentContainerStyle={styles.menuBody}
    >
      {/* 1. Продолжить (скрыто, когда пользователь уже на главном экране) */}
      {!isOnStartScreen && (
        <UiCard
          onPress={onClose}
          accentTone="orange"
          padding={SPACING.lg}
          style={styles.menuCard}
        >
          <View style={styles.menuIconWrap}>
            <PlayTriangleIcon color={shellTheme.textPrimary} size={15} />
          </View>
          <View style={styles.menuTextCol}>
            <Text style={styles.menuItemTitle}>{t.appMenu.continueTitle}</Text>
            <Text style={styles.menuItemSubtitle}>
              {t.appMenu.continueSubtitle}
            </Text>
          </View>
        </UiCard>
      )}

      {/* 2. Уровни */}
      <UiCard
        onPress={onOpenLevelsHub}
        padding={SPACING.lg}
        style={styles.menuCard}
      >
        <View style={styles.menuIconWrap}>
          <FolderListIcon color={shellTheme.textPrimary} size={17} />
        </View>
        <View style={styles.menuTextCol}>
          <Text style={styles.menuItemTitle}>{t.appMenu.levelsTitle}</Text>
          <Text style={styles.menuItemSubtitle}>
            {t.appMenu.levelsSubtitle}
          </Text>
        </View>
      </UiCard>

      {/* 3. Редактор уровней */}
      <UiCard
        onPress={onOpenLevelEditor}
        padding={SPACING.lg}
        style={styles.menuCard}
      >
        <View style={styles.menuIconWrap}>
          <WorkshopGridIcon color={shellTheme.textPrimary} size={17} />
        </View>
        <View style={styles.menuTextCol}>
          <Text style={styles.menuItemTitle}>{t.appMenu.editorTitle}</Text>
          <Text style={styles.menuItemSubtitle}>
            {t.appMenu.editorSubtitle}
          </Text>
        </View>
      </UiCard>

      {/* 4. Достижения */}
      <UiCard
        onPress={onOpenAchievements}
        padding={SPACING.lg}
        style={styles.menuCard}
      >
        <View style={styles.menuIconWrap}>
          <TrophyIcon color={shellTheme.textPrimary} size={16} />
        </View>
        <View style={styles.menuTextCol}>
          <Text style={styles.menuItemTitle}>
            {t.appMenu.achievementsTitle}
          </Text>
          <Text style={styles.menuItemSubtitle}>
            {t.appMenu.achievementsSubtitle}
          </Text>
        </View>
      </UiCard>

      {/* 5. Настройки */}
      <UiCard
        onPress={onOpenAppSettings}
        padding={SPACING.lg}
        style={styles.menuCard}
      >
        <View style={styles.menuIconWrap}>
          <GearIcon color={shellTheme.textPrimary} size={17} />
        </View>
        <View style={styles.menuTextCol}>
          <View style={styles.menuTitleRow}>
            <Text style={styles.menuItemTitle}>{t.appMenu.settingsTitle}</Text>
            <UiBadge
              tone="neutral"
              label={t.appMenu.settingsBadge(language, themeMode)}
            />
          </View>
          <Text style={styles.menuItemSubtitle}>
            {t.appMenu.settingsSubtitle}
          </Text>
        </View>
      </UiCard>
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    menuBody: {
      padding: SPACING.xl,
      gap: GAP.lg,
    },
    menuCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.xl,
    },
    menuIconWrap: {
      width: 34,
      height: 34,
      borderWidth: BORDERS.medium,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    menuTextCol: {
      flex: 1,
      gap: GAP.xxs,
      minWidth: 0,
    },
    menuTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: GAP.sm,
    },
    menuItemTitle: {
      ...TYPOGRAPHY.cardTitle,
      color: shell.textPrimary,
    },
    menuItemSubtitle: {
      ...TYPOGRAPHY.cardMeta,
      color: shell.textSecondary,
    },
  });
}
