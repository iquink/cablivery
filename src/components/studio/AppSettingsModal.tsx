import React, { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { MoonIcon, SunIcon } from './StudioIcons';

export interface AppSettingsModalProps {
  readonly visible: boolean;
  readonly showBackToMenu?: boolean;
  readonly onBackToMenu: () => void;
  readonly onClose: () => void;
}

/**
 * Модальное окно глобальных настроек приложения Cablivery:
 * мгновенное переключение языка интерфейса (`ru` / `en`) и темы оболочки (`light` / `dark`)
 * с сохранением выбора в `AsyncStorage` без сброса активного уровня и прогресса хода.
 */
export const AppSettingsModal: React.FC<AppSettingsModalProps> = ({
  visible,
  showBackToMenu = true,
  onBackToMenu,
  onClose,
}) => {
  const { language, themeMode, shellTheme, t, setLanguage, setThemeMode } =
    useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.settingsDialog} onPress={() => undefined}>
          <View style={styles.modalHeader}>
            {showBackToMenu && (
              <Pressable
                onPress={onBackToMenu}
                style={({ pressed }) => [
                  styles.backBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.backBtnText}>
                  {t.appSettings.backToMenu}
                </Text>
              </Pressable>
            )}

            <Text
              numberOfLines={1}
              style={[
                styles.modalTitle,
                !showBackToMenu && { textAlign: 'left' },
              ]}
            >
              {t.appSettings.title}
            </Text>

            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.settingsBody}>
            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>
                {t.appSettings.languageLabel}
              </Text>
              <Text style={styles.settingHint}>
                {t.appSettings.languageHint}
              </Text>

              <View style={styles.segmentedRow}>
                <Pressable
                  onPress={() => setLanguage('ru')}
                  style={[
                    styles.segmentBtn,
                    language === 'ru' && styles.segmentBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentBtnText,
                      language === 'ru' && styles.segmentBtnTextActive,
                    ]}
                  >
                    {t.appSettings.langRussian}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setLanguage('en')}
                  style={[
                    styles.segmentBtn,
                    language === 'en' && styles.segmentBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentBtnText,
                      language === 'en' && styles.segmentBtnTextActive,
                    ]}
                  >
                    {t.appSettings.langEnglish}
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.settingSection}>
              <Text style={styles.settingLabel}>
                {t.appSettings.themeLabel}
              </Text>
              <Text style={styles.settingHint}>{t.appSettings.themeHint}</Text>

              <View style={styles.segmentedRow}>
                <Pressable
                  onPress={() => setThemeMode('light')}
                  style={[
                    styles.segmentBtn,
                    themeMode === 'light' && styles.segmentBtnActive,
                  ]}
                >
                  <SunIcon
                    color={
                      themeMode === 'light'
                        ? shellTheme.accentText
                        : shellTheme.textPrimary
                    }
                    size={15}
                  />
                  <Text
                    style={[
                      styles.segmentBtnText,
                      themeMode === 'light' && styles.segmentBtnTextActive,
                    ]}
                  >
                    {t.appSettings.themeLight}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setThemeMode('dark')}
                  style={[
                    styles.segmentBtn,
                    themeMode === 'dark' && styles.segmentBtnActive,
                  ]}
                >
                  <MoonIcon
                    color={
                      themeMode === 'dark'
                        ? shellTheme.accentText
                        : shellTheme.textPrimary
                    }
                    size={15}
                  />
                  <Text
                    style={[
                      styles.segmentBtnText,
                      themeMode === 'dark' && styles.segmentBtnTextActive,
                    ]}
                  >
                    {t.appSettings.themeDark}
                  </Text>
                </Pressable>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.doneBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.doneBtnText}>{t.appSettings.doneBtn}</Text>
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
    settingsDialog: {
      backgroundColor: shell.bg,
      borderWidth: 2.5,
      borderColor: shell.modalBorder,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 11,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    backBtn: {
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
    },
    backBtnText: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.5,
    },
    modalTitle: {
      flex: 1,
      textAlign: 'center',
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
    settingsBody: {
      padding: 14,
      gap: 16,
    },
    settingSection: {
      gap: 7,
    },
    settingLabel: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.7,
    },
    settingHint: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    segmentedRow: {
      flexDirection: 'row',
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      marginTop: 2,
    },
    segmentBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      paddingHorizontal: 10,
      backgroundColor: shell.surface,
    },
    segmentBtnActive: {
      backgroundColor: shell.accentFill,
    },
    segmentBtnText: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.5,
    },
    segmentBtnTextActive: {
      color: shell.accentText,
    },
    doneBtn: {
      paddingVertical: 11,
      backgroundColor: shell.accentFill,
      borderWidth: 2,
      borderColor: shell.accentFill,
      alignItems: 'center',
      marginTop: 2,
    },
    doneBtnText: {
      color: shell.accentText,
      fontSize: 12,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
  });
}

