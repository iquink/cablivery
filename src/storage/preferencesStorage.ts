import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { AppLanguage, ThemeMode } from '../types/game';

/** Ключ хранения выбранного языка интерфейса в `AsyncStorage`. */
export const LANG_STORAGE_KEY = '@cablivery_lang';

/** Ключ хранения выбранной темы оболочки в `AsyncStorage`. */
export const THEME_STORAGE_KEY = '@cablivery_theme';

/**
 * Фолбэк языка по умолчанию для нерусских системных локалей:
 * русская локаль (`ru`, `ru-RU` и т. п.) выбирает `'ru'`, все остальные — `'en'`.
 */
export const DEFAULT_LANGUAGE: AppLanguage = 'en';
export const DEFAULT_THEME_MODE: ThemeMode = 'light';

export interface StoredPreferences {
  readonly language: AppLanguage;
  readonly themeMode: ThemeMode;
}

let prefsQueue: Promise<unknown> = Promise.resolve();

function runPrefsSerialized<T>(op: () => Promise<T>): Promise<T> {
  const next = prefsQueue.then(op, op);
  prefsQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function isAppLanguage(val: unknown): val is AppLanguage {
  return val === 'ru' || val === 'en';
}

export function isThemeMode(val: unknown): val is ThemeMode {
  return val === 'light' || val === 'dark';
}

/**
 * Преобразует код или тег системной локали (`ru`, `ru-RU`, `ru_BY`, `en-US`, `de-DE` и т. д.)
 * в поддерживаемый язык интерфейса Cablivery:
 * - любой вариант русского языка -> `'ru'`;
 * - любая другая непустая локаль -> `'en'`;
 * - пустое/невалидное значение -> `null` (чтобы перейти к следующему источнику локали).
 */
export function resolveLanguageFromLocaleTag(
  rawTagOrCode: string | null | undefined,
): AppLanguage | null {
  if (typeof rawTagOrCode !== 'string') {
    return null;
  }
  const normalized = rawTagOrCode.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  if (
    normalized === 'ru' ||
    normalized.startsWith('ru-') ||
    normalized.startsWith('ru_')
  ) {
    return 'ru';
  }
  return 'en';
}

/**
 * Определяет язык приложения по системным настройкам устройства:
 * 1) через `expo-localization` (`getLocales()[0]`);
 * 2) при недоступности нативного модуля — безопасный фолбэк через `Intl.DateTimeFormat`;
 * 3) в крайнем случае — `'en'`.
 */
export function detectSystemLanguage(): AppLanguage {
  try {
    const locales = getLocales();
    if (Array.isArray(locales) && locales.length > 0) {
      const primary = locales[0];
      const fromCode = resolveLanguageFromLocaleTag(primary?.languageCode);
      if (fromCode) {
        return fromCode;
      }
      const fromTag = resolveLanguageFromLocaleTag(primary?.languageTag);
      if (fromTag) {
        return fromTag;
      }
    }
  } catch {
    // Безопасный переход к Intl, если окружение не предоставляет нативный модуль локализации
  }

  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function') {
      const intlLocale = Intl.DateTimeFormat().resolvedOptions()?.locale;
      const fromIntl = resolveLanguageFromLocaleTag(intlLocale);
      if (fromIntl) {
        return fromIntl;
      }
    }
  } catch {
    // Игнорируем ограничения нестандартных JS-рантаймов
  }

  return DEFAULT_LANGUAGE;
}

/**
 * Инициализирует настройки языка и темы оболочки из `AsyncStorage`:
 * - если пользовательский выбор языка уже сохранён (`@cablivery_lang`), строго использует его;
 * - при первом запуске (сохранённого значения нет) определяет системный язык устройства
 *   (`ru` -> `'ru'`, иначе -> `'en'`) и сразу сохраняет его в `AsyncStorage`.
 */
export async function loadPreferences(): Promise<StoredPreferences> {
  return runPrefsSerialized(async () => {
    const fallbackLanguage = detectSystemLanguage();
    try {
      const [rawLang, rawTheme] = await Promise.all([
        AsyncStorage.getItem(LANG_STORAGE_KEY),
        AsyncStorage.getItem(THEME_STORAGE_KEY),
      ]);

      let language: AppLanguage;
      if (isAppLanguage(rawLang)) {
        language = rawLang;
      } else {
        language = fallbackLanguage;
        try {
          await AsyncStorage.setItem(LANG_STORAGE_KEY, language);
        } catch {
          // Сбой записи при первом старте не должен блокировать запуск интерфейса
        }
      }

      return {
        language,
        themeMode: isThemeMode(rawTheme) ? rawTheme : DEFAULT_THEME_MODE,
      };
    } catch {
      return {
        language: fallbackLanguage,
        themeMode: DEFAULT_THEME_MODE,
      };
    }
  });
}

/** Асинхронно фиксирует выбранный вручную язык интерфейса в `AsyncStorage`. */
export async function saveLanguagePreference(
  language: AppLanguage,
): Promise<void> {
  return runPrefsSerialized(async () => {
    try {
      await AsyncStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // Ошибка записи настроек не должна прерывать активную игровую сессию в памяти
    }
  });
}

/** Асинхронно фиксирует выбранную тему оболочки в `AsyncStorage`. */
export async function saveThemePreference(themeMode: ThemeMode): Promise<void> {
  return runPrefsSerialized(async () => {
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ошибка записи настроек не должна прерывать активную игровую сессию в памяти
    }
  });
}
