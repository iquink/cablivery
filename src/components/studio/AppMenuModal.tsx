import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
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
  readonly onClose: () => void;
  readonly onGoHome: () => void;
  readonly onOpenLevelsHub: () => void;
  readonly onOpenLevelEditor: () => void;
  readonly onOpenAchievements: () => void;
  readonly onOpenAppSettings: () => void;
}

/**
 * Главное меню Cablivery, открываемое поверх текущего контекста (стартового экрана, игры или редактора)
 * кнопкой `☰ CABLIVERY` в шапке. В правом верхнем углу слева от крестика `×` расположена кнопка «Домой»,
 * а внутри списка — 5 основных пунктов: 1) Продолжить, 2) Уровни, 3) Редактор уровней, 4) Достижения, 5) Настройки.
 */
export const AppMenuModal: React.FC<AppMenuModalProps> = ({
  visible,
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
        <Pressable
          onPress={onGoHome}
          accessibilityRole="button"
          accessibilityLabel={t.appMenu.homeBtn}
          style={({ pressed }) => [
            styles.homeHeaderBtn,
            pressed && styles.btnPressed,
          ]}
        >
          <HomeIcon color={shellTheme.textPrimary} size={13} />
          <Text style={styles.homeHeaderBtnText}>{t.appMenu.homeBtn}</Text>
        </Pressable>
      }
      scrollable
      contentContainerStyle={styles.menuBody}
    >
      {/* 1. Продолжить */}
      <Pressable
        onPress={onClose}
        style={({ pressed }) => [
          styles.menuCard,
          styles.menuCardFeatured,
          pressed && styles.btnPressed,
        ]}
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
      </Pressable>

      {/* 2. Уровни (единый хаб: Кампания / Моя библиотека / Сообщество) */}
      <Pressable
        onPress={onOpenLevelsHub}
        style={({ pressed }) => [styles.menuCard, pressed && styles.btnPressed]}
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
      </Pressable>

      {/* 3. Редактор уровней */}
      <Pressable
        onPress={onOpenLevelEditor}
        style={({ pressed }) => [styles.menuCard, pressed && styles.btnPressed]}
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
      </Pressable>

      {/* 4. Достижения */}
      <Pressable
        onPress={onOpenAchievements}
        style={({ pressed }) => [styles.menuCard, pressed && styles.btnPressed]}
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
      </Pressable>

      {/* 5. Настройки */}
      <Pressable
        onPress={onOpenAppSettings}
        style={({ pressed }) => [styles.menuCard, pressed && styles.btnPressed]}
      >
        <View style={styles.menuIconWrap}>
          <GearIcon color={shellTheme.textPrimary} size={17} />
        </View>
        <View style={styles.menuTextCol}>
          <View style={styles.menuTitleRow}>
            <Text style={styles.menuItemTitle}>{t.appMenu.settingsTitle}</Text>
            <View style={styles.summaryBadge}>
              <Text style={styles.summaryBadgeText}>
                {t.appMenu.settingsBadge(language, themeMode)}
              </Text>
            </View>
          </View>
          <Text style={styles.menuItemSubtitle}>
            {t.appMenu.settingsSubtitle}
          </Text>
        </View>
      </Pressable>
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    homeHeaderBtn: {
      height: 28,
      paddingHorizontal: 8,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    homeHeaderBtnText: {
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.5,
      color: shell.textPrimary,
    },
    menuBody: {
      padding: 14,
      gap: 9,
    },
    menuCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      paddingVertical: 11,
      paddingHorizontal: 12,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    menuCardFeatured: {
      borderLeftWidth: 6,
      borderLeftColor: BOARD_COLORS.orangePortal,
    },
    menuIconWrap: {
      width: 30,
      height: 30,
      borderWidth: 1.5,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    menuTextCol: {
      flex: 1,
      gap: 3,
    },
    menuTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    menuItemTitle: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    menuItemSubtitle: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    summaryBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      backgroundColor: shell.accentFill,
    },
    summaryBadgeText: {
      fontSize: 9,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.5,
    },
  });
}
