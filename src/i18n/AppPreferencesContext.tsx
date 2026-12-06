import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppLanguage, ThemeMode } from '../types/game';
import { SHELL_THEMES, ShellTheme } from '../theme/swissTheme';
import { TRANSLATIONS, Translations } from './translations';
import {
  DEFAULT_LANGUAGE,
  DEFAULT_THEME_MODE,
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
 * Почему он вынесен над `GameStudioScreen`:
 * переключение языка и темы обновляет только контекст словаря `t` и токенов `shellTheme`,
 * не размонтируя экран студии, не сбрасывая текущий раунд `gameState`, стек `Undo`,
 * черновик редактора `editorLevel` и коллекцию уровней в `AsyncStorage`.
 */
export const AppPreferencesProvider: React.FC<{
  readonly children: React.ReactNode;
}> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(DEFAULT_LANGUAGE);
  const [themeMode, setThemeModeState] =
    useState<ThemeMode>(DEFAULT_THEME_MODE);

  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await loadPreferences();
      if (!active) return;
      setLanguageState(stored.language);
      setThemeModeState(stored.themeMode);
    })();
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((nextLang: AppLanguage) => {
    setLanguageState(nextLang);
    void saveLanguagePreference(nextLang);
  }, []);

  const setThemeMode = useCallback((nextMode: ThemeMode) => {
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

