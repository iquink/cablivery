import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppLanguage, ThemeMode } from '../types/game';
import { SHELL_THEMES, ShellTheme } from '../theme/swissTheme';
import { TRANSLATIONS, Translations } from './translations';
import {
  DEFAULT_LANGUAGE,
  DEFAULT_THEME_MODE,
  detectSystemLanguage,
  loadPreferences,
  saveLanguagePreference,
  saveThemePreference,
} from '../storage/preferencesStorage';

export interface AppPreferencesContextValue {
  readonly language: AppLanguage;
  readonly themeMode: ThemeMode;
  readonly shellTheme: ShellTheme;
  readonly t: Translations;
  readonly setLanguage: (lang: AppLanguage) => void;
  readonly setThemeMode: (mode: ThemeMode) => void;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue>({
  language: DEFAULT_LANGUAGE,
  themeMode: DEFAULT_THEME_MODE,
  shellTheme: SHELL_THEMES[DEFAULT_THEME_MODE],
  t: TRANSLATIONS[DEFAULT_LANGUAGE],
  setLanguage: () => undefined,
  setThemeMode: () => undefined,
});

/**
 * Провайдер глобальных пользовательских настроек оболочки (`language` + `themeMode`).
 *
 * Почему начальный стейт языка синхронно берётся из `detectSystemLanguage()`:
 * при самом первом запуске до завершения чтения `AsyncStorage` интерфейс сразу рендерится
 * на системном языке устройства без однокадрового мелькания чужой локали, а если в `AsyncStorage`
 * уже сохранён ручной выбор пользователя, он имеет безусловный приоритет.
 */
export const AppPreferencesProvider: React.FC<{
  readonly children: React.ReactNode;
}> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() =>
    detectSystemLanguage(),
  );
  const [themeMode, setThemeModeState] =
    useState<ThemeMode>(DEFAULT_THEME_MODE);

  const manualLangChosenInSessionRef = useRef(false);
  const manualThemeChosenInSessionRef = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await loadPreferences();
      if (!active) return;
      if (!manualLangChosenInSessionRef.current) {
        setLanguageState(stored.language);
      }
      if (!manualThemeChosenInSessionRef.current) {
        setThemeModeState(stored.themeMode);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((nextLang: AppLanguage) => {
    manualLangChosenInSessionRef.current = true;
    setLanguageState(nextLang);
    void saveLanguagePreference(nextLang);
  }, []);

  const setThemeMode = useCallback((nextMode: ThemeMode) => {
    manualThemeChosenInSessionRef.current = true;
    setThemeModeState(nextMode);
    void saveThemePreference(nextMode);
  }, []);

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      language,
      themeMode,
      shellTheme: SHELL_THEMES[themeMode],
      t: TRANSLATIONS[language],
      setLanguage,
      setThemeMode,
    }),
    [language, themeMode, setLanguage, setThemeMode],
  );

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
};

export function useAppPreferences(): AppPreferencesContextValue {
  return useContext(AppPreferencesContext);
}
