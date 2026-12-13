import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import appConfig from '../../../app.json';
import { ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { ModalShell } from './ModalShell';
import { MoonIcon, SunIcon } from './StudioIcons';

const APP_VERSION = appConfig.expo.version;

export interface AppSettingsModalProps {
  readonly visible: boolean;
  /** Передаётся только если есть куда вернуться (например, из меню). */
  readonly onBack?: () => void;
  readonly onClose: () => void;
  readonly onOpenPrivacy: () => void;
  readonly onOpenTerms: () => void;
}

/**
 * Модальное окно глобальных настроек приложения Cablivery на общем каркасе `ModalShell`:
 * переключение языка (`ru` / `en`), темы оболочки (`light` / `dark`),
 * доступ к правовой информации (политика конфиденциальности и условия/лицензия)
 * и отображение номера версии по центру в самом низу прямо над кнопкой «Готово».
 */
export const AppSettingsModal: React.FC<AppSettingsModalProps> = ({
  visible,
  onBack,
  onClose,
  onOpenPrivacy,
  onOpenTerms,
}) => {
  const { language, themeMode, shellTheme, t, setLanguage, setThemeMode } =
    useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <ModalShell
      visible={visible}
      animationType="fade"
      title={t.appSettings.title}
      onBack={onBack}
      onClose={onClose}
      scrollable
      contentContainerStyle={styles.settingsBody}
      footer={
        <View style={styles.footerWrap}>
          <Text style={styles.versionText}>
            {t.appSettings.versionLabel(APP_VERSION)}
          </Text>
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
      }
    >
      <View style={styles.settingSection}>
        <Text style={styles.settingLabel}>{t.appSettings.languageLabel}</Text>
        <Text style={styles.settingHint}>{t.appSettings.languageHint}</Text>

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
        <Text style={styles.settingLabel}>{t.appSettings.themeLabel}</Text>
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

      <View style={styles.settingSection}>
        <Text style={styles.settingLabel}>{t.appSettings.legalLabel}</Text>
        <View style={styles.legalList}>
          <Pressable
            onPress={onOpenPrivacy}
            style={({ pressed }) => [
              styles.legalRowBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.legalRowText}>{t.appSettings.privacyBtn}</Text>
            <Text style={styles.legalRowArrow}>→</Text>
          </Pressable>

          <Pressable
            onPress={onOpenTerms}
            style={({ pressed }) => [
              styles.legalRowBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.legalRowText}>{t.appSettings.termsBtn}</Text>
            <Text style={styles.legalRowArrow}>→</Text>
          </Pressable>
        </View>
      </View>
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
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
    legalList: {
      gap: 7,
      marginTop: 2,
    },
    legalRowBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 11,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    legalRowText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '700',
      color: shell.textPrimary,
    },
    legalRowArrow: {
      fontSize: 13,
      fontWeight: '900',
      color: shell.textSecondary,
    },
    footerWrap: {
      gap: 8,
    },
    versionText: {
      textAlign: 'center',
      fontSize: 11,
      fontWeight: '800',
      color: shell.textSecondary,
      letterSpacing: 0.5,
    },
    doneBtn: {
      paddingVertical: 11,
      backgroundColor: shell.accentFill,
      borderWidth: 2,
      borderColor: shell.accentFill,
      alignItems: 'center',
    },
    doneBtnText: {
      color: shell.accentText,
      fontSize: 12,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
  });
}
