import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppLanguage, ThemeMode } from '../types/game';

/** Ключ хранения выбранного языка интерфейса в `AsyncStorage`. */
export const LANG_STORAGE_KEY = '@cablivery_lang';

/** Ключ хранения выбранной темы оболочки в `AsyncStorage`. */
export const THEME_STORAGE_KEY = '@cablivery_theme';

export const DEFAULT_LANGUAGE: AppLanguage = 'ru';
export const DEFAULT_THEME_MODE: ThemeMode = 'light';

export interface StoredPreferences {
  readonly language: AppLanguage;
  readonly themeMode: ThemeMode;
}

export function isAppLanguage(val: unknown): val is AppLanguage {
  return val === 'ru' || val === 'en';
}

export function isThemeMode(val: unknown): val is ThemeMode {
  return val === 'light' || val === 'dark';
}

/**
 * Читает сохранённые настройки языка и темы оболочки из `AsyncStorage`.
 * При первом запуске или повреждённых значениях безопасно откатывается к значениям по умолчанию,
 * не затрагивая ключ `@cablivery_levels` с коллекцией уровней.
 */
export async function loadPreferences(): Promise<StoredPreferences> {
  try {
    const [rawLang, rawTheme] = await Promise.all([
      AsyncStorage.getItem(LANG_STORAGE_KEY),
      AsyncStorage.getItem(THEME_STORAGE_KEY),
    ]);

    return {
      language: isAppLanguage(rawLang) ? rawLang : DEFAULT_LANGUAGE,
      themeMode: isThemeMode(rawTheme) ? rawTheme : DEFAULT_THEME_MODE,
    };
  } catch {
    return {
      language: DEFAULT_LANGUAGE,
      themeMode: DEFAULT_THEME_MODE,
    };
  }
}

/** Асинхронно фиксирует выбранный язык интерфейса в `AsyncStorage`. */
export async function saveLanguagePreference(
  language: AppLanguage,
): Promise<void> {
  try {
    await AsyncStorage.setItem(LANG_STORAGE_KEY, language);
  } catch {
    // Ошибка записи настроек не должна прерывать активную игровую сессию в памяти
  }
}

/** Асинхронно фиксирует выбранную тему оболочки в `AsyncStorage`. */
export async function saveThemePreference(themeMode: ThemeMode): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, themeMode);
  } catch {
    // Ошибка записи настроек не должна прерывать активную игровую сессию в памяти
  }
}

