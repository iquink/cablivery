import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import appConfig from '../../../app.json';
import { BORDERS, GAP, ShellTheme, SPACING, TYPOGRAPHY } from '../../theme';
import { useAppPreferences } from '../../i18n';
import { UiButton, UiChip, UiSection } from '../ui';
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
 * Модальное окно глобальных настроек приложения Cablivery на базе `ModalShell`, `UiSection`, `UiChip` и `UiButton`:
 * переключение языка (`ru` / `en`), темы оболочки (`light` / `dark`), правовые разделы и версия приложения.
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
          <UiButton
            variant="primary"
            size="lg"
            fullWidth
            onPress={onClose}
            label={t.appSettings.doneBtn}
          />
        </View>
      }
    >
      <UiSection
        title={t.appSettings.languageLabel}
        hint={t.appSettings.languageHint}
      >
        <View style={styles.segmentedRow}>
          <UiChip
            flex
            size="md"
            active={language === 'ru'}
            onPress={() => setLanguage('ru')}
            label={t.appSettings.langRussian}
            style={styles.segmentChip}
          />
          <UiChip
            flex
            size="md"
            active={language === 'en'}
            onPress={() => setLanguage('en')}
            label={t.appSettings.langEnglish}
            style={styles.segmentChip}
          />
        </View>
      </UiSection>

      <UiSection
        title={t.appSettings.themeLabel}
        hint={t.appSettings.themeHint}
      >
        <View style={styles.segmentedRow}>
          <UiChip
            flex
            size="md"
            active={themeMode === 'light'}
            onPress={() => setThemeMode('light')}
            label={t.appSettings.themeLight}
            iconLeft={
              <SunIcon
                color={
                  themeMode === 'light'
                    ? shellTheme.accentText
                    : shellTheme.textPrimary
                }
                size={15}
              />
            }
            style={styles.segmentChip}
          />
          <UiChip
            flex
            size="md"
            active={themeMode === 'dark'}
            onPress={() => setThemeMode('dark')}
            label={t.appSettings.themeDark}
            iconLeft={
              <MoonIcon
                color={
                  themeMode === 'dark'
                    ? shellTheme.accentText
                    : shellTheme.textPrimary
                }
                size={15}
              />
            }
            style={styles.segmentChip}
          />
        </View>
      </UiSection>

      <UiSection title={t.appSettings.legalLabel}>
        <View style={styles.legalList}>
          <UiButton
            size="md"
            variant="secondary"
            fullWidth
            onPress={onOpenPrivacy}
            label={t.appSettings.privacyBtn}
            iconRight={<Text style={styles.legalRowArrow}>→</Text>}
            style={styles.legalRowBtn}
            textStyle={styles.legalRowText}
          />
          <UiButton
            size="md"
            variant="secondary"
            fullWidth
            onPress={onOpenTerms}
            label={t.appSettings.termsBtn}
            iconRight={<Text style={styles.legalRowArrow}>→</Text>}
            style={styles.legalRowBtn}
            textStyle={styles.legalRowText}
          />
        </View>
      </UiSection>
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    settingsBody: {
      padding: SPACING.xl,
      gap: GAP.section + 2,
    },
    segmentedRow: {
      flexDirection: 'row',
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      marginTop: SPACING.xxs,
    },
    segmentChip: {
      borderWidth: 0,
    },
    legalList: {
      gap: GAP.md,
    },
    legalRowBtn: {
      justifyContent: 'space-between',
    },
    legalRowText: {
      textAlign: 'left',
    },
    legalRowArrow: {
      ...TYPOGRAPHY.cardTitle,
      color: shell.textSecondary,
    },
    footerWrap: {
      gap: GAP.md,
    },
    versionText: {
      ...TYPOGRAPHY.caption,
      color: shell.textSecondary,
      textAlign: 'center',
    },
  });
}
