import React, { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { StudioMode } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import {
  CommunityGlobeIcon,
  FolderListIcon,
  GearIcon,
  HomeGridIcon,
  ImportBoxIcon,
  ShareBoxIcon,
} from './StudioIcons';

export interface AppMenuModalProps {
  readonly visible: boolean;
  readonly mode: StudioMode;
  readonly levelsCount: number;
  readonly onClose: () => void;
  readonly onReturnToStartScreen: () => void;
  readonly onOpenCommunityModal: () => void;
  readonly onOpenAppSettings: () => void;
  readonly onOpenLevelsModal: () => void;
  readonly onOpenImportModal: () => void;
  readonly onShareLevel: () => void;
  readonly onOpenLevelSettingsModal: () => void;
}

/**
 * Главное меню Cablivery, открываемое кнопкой `☰ CABLIVERY` в левом верхнем углу шапки.
 * Служит единой точкой входа в глобальные настройки приложения (язык и тема оболочки)
 * и быстрые операции студии без загромождения главного экрана лишними кнопками.
 */
export const AppMenuModal: React.FC<AppMenuModalProps> = ({
  visible,
  mode,
  levelsCount,
  onClose,
  onReturnToStartScreen,
  onOpenCommunityModal,
  onOpenAppSettings,
  onOpenLevelsModal,
  onOpenImportModal,
  onShareLevel,
  onOpenLevelSettingsModal,
}) => {
  const { language, themeMode, shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.menuDialog} onPress={() => undefined}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{t.appMenu.title}</Text>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.menuBody}>
            <Pressable
              onPress={onReturnToStartScreen}
              style={({ pressed }) => [
                styles.menuCard,
                styles.menuCardFeatured,
                pressed && styles.btnPressed,
              ]}
            >
              <View style={styles.menuIconWrap}>
                <HomeGridIcon color={shellTheme.textPrimary} size={16} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuItemTitle}>
                  {t.appMenu.homeTitle}
                </Text>
                <Text style={styles.menuItemSubtitle}>
                  {t.appMenu.homeSubtitle}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={onOpenCommunityModal}
              style={({ pressed }) => [
                styles.menuCard,
                pressed && styles.btnPressed,
              ]}
            >
              <View style={styles.menuIconWrap}>
                <CommunityGlobeIcon color={shellTheme.textPrimary} size={17} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuItemTitle}>
                  {t.appMenu.communityTitle}
                </Text>
                <Text style={styles.menuItemSubtitle}>
                  {t.appMenu.communitySubtitle}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={onOpenAppSettings}
              style={({ pressed }) => [
                styles.menuCard,
                pressed && styles.btnPressed,
              ]}
            >
              <View style={styles.menuIconWrap}>
                <GearIcon color={shellTheme.textPrimary} size={17} />
              </View>
              <View style={styles.menuTextCol}>
                <View style={styles.menuTitleRow}>
                  <Text style={styles.menuItemTitle}>
                    {t.appMenu.settingsTitle}
                  </Text>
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

            <Pressable
              onPress={onOpenLevelsModal}
              style={({ pressed }) => [
                styles.menuCard,
                pressed && styles.btnPressed,
              ]}
            >
              <View style={styles.menuIconWrap}>
                <FolderListIcon color={shellTheme.textPrimary} size={17} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuItemTitle}>
                  {t.appMenu.levelsTitle(levelsCount)}
                </Text>
                <Text style={styles.menuItemSubtitle}>
                  {t.appMenu.levelsSubtitle}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={onOpenImportModal}
              style={({ pressed }) => [
                styles.menuCard,
                pressed && styles.btnPressed,
              ]}
            >
              <View style={styles.menuIconWrap}>
                <ImportBoxIcon color={shellTheme.textPrimary} size={17} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuItemTitle}>
                  {t.appMenu.importTitle}
                </Text>
                <Text style={styles.menuItemSubtitle}>
                  {t.appMenu.importSubtitle}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={onShareLevel}
              style={({ pressed }) => [
                styles.menuCard,
                pressed && styles.btnPressed,
              ]}
            >
              <View style={styles.menuIconWrap}>
                <ShareBoxIcon color={shellTheme.textPrimary} size={17} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuItemTitle}>{t.appMenu.shareTitle}</Text>
                <Text style={styles.menuItemSubtitle}>
                  {t.appMenu.shareSubtitle}
                </Text>
              </View>
            </Pressable>

            {mode === 'EDIT' && (
              <Pressable
                onPress={onOpenLevelSettingsModal}
                style={({ pressed }) => [
                  styles.menuCard,
                  pressed && styles.btnPressed,
                ]}
              >
                <View style={styles.menuIconWrap}>
                  <GearIcon color={shellTheme.textPrimary} size={17} />
                </View>
                <View style={styles.menuTextCol}>
                  <Text style={styles.menuItemTitle}>
                    {t.appMenu.levelParamsTitle}
                  </Text>
                  <Text style={styles.menuItemSubtitle}>
                    {t.appMenu.levelParamsSubtitle}
                  </Text>
                </View>
              </Pressable>
            )}

            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeActionBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.closeActionText}>{t.appMenu.closeBtn}</Text>
            </Pressable>
          </View>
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
    menuDialog: {
      backgroundColor: shell.bg,
      borderWidth: 2.5,
      borderColor: shell.modalBorder,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    modalTitle: {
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
    closeActionBtn: {
      marginTop: 3,
      paddingVertical: 10,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    closeActionText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.8,
    },
  });
}

