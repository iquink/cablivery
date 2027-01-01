import { SignalChannel, ThemeMode } from '../types/game';

/**
 * Неизменяемая светлая палитра игрового поля (`IsoBoard`) в эстетике Swiss minimalism:
 * тёплая чертёжная бумага (`paper`), плотный графитовый контур (`ink`),
 * чистые белые плоскости плиток и функциональные сигнальные акценты без градиентов.
 *
 * Инвариант визуальной читаемости: доска `IsoBoard` всегда рендерится в этой светлой палитре
 * независимо от выбранной пользователем темы оболочки (`light` / `dark`), чтобы графитовые
 * торцы плиток, открытый кабель, монстры-баги и пунктирная разметка конструктора сохраняли
 * максимальный контраст.
 */
export const BOARD_COLORS = {
  paper: '#F4F4F0',
  white: '#FFFFFF',
  ink: '#111111',
  subtleSide: '#E7E7E0',

  // Семантические акценты статусов (победа / подключение / ошибка / поражение)
  greenTop: '#2E8B57',
  redTop: '#D9381E',

  // Архитектурные стены с автосоединением (верхняя и две освещённые боковые грани)
  wallTop: '#B8BFC7',
  wallLeft: '#959DA6',
  wallRight: '#7A828C',

  // Подвижный деревянный ящик (верх, боковины и диагональная распорка рамы)
  crateTop: '#E0A458',
  crateLeft: '#C4863D',
  crateRight: '#A66D2B',
  crateBrace: '#5C3A14',

  // Портальная пара и индикаторы муфт
  orangePortal: '#FF5500',
  bluePortal: '#0066FF',

  // Контрастный глаз-шеврон патрульного монстра-бага
  monsterEye: '#FF331F',

  // Баг-охотник: спокойный зелёный, активный красный и яркая линия маршрута преследования
  hunterCalmTop: '#2E8B57',
  hunterCalmLeft: '#236B42',
  hunterCalmRight: '#1A5232',
  hunterActiveTop: '#E52521',
  hunterActiveLeft: '#BF1C18',
  hunterActiveRight: '#961310',
  hunterPathLine: '#FF2424',

  // Вспомогательные технические тона для сетки конструктора и заблокированного EXIT
  ghostStroke: '#9E9E96',
  lockedStroke: '#8A8A82',
  lockedFill: '#EAEAE2',
} as const;

/** Обратно совместимый псевдоним палитры доски для компонентов `IsoBoard` и мини-превью. */
export const SWISS_COLORS = BOARD_COLORS;

/** Основные цвета сигнальных каналов `A / B / C` (верхние грани кнопок, шлагбаумов и трасс). */
export const CHANNEL_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#FFB800',
  B: '#00A3FF',
  C: '#B833FF',
};

/** Боковая юбка нажимной плиты соответствующего канала. */
export const CHANNEL_SIDE_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#C99000',
  B: '#007CC4',
  C: '#8B20C9',
};

/** Левая освещённая грань объёмного шлагбаума (`BARRIER_WALL`). */
export const CHANNEL_LEFT_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#E5A400',
  B: '#008CE0',
  C: '#9D28DF',
};

/** Правая теневая грань объёмного шлагбаума (`BARRIER_WALL`). */
export const CHANNEL_RIGHT_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#C48B00',
  B: '#0073B8',
  C: '#801BB8',
};

/**
 * Токены оформления внешней оболочки приложения (шапка, нижние панели, кнопки,
 * карточки, поля ввода и модальные окна), изолированные от палитры игрового поля `BOARD_COLORS`.
 */
export interface ShellTheme {
  readonly mode: ThemeMode;
  readonly bg: string;
  readonly surface: string;
  readonly surfaceElevated: string;
  readonly surfaceSubtle: string;
  readonly surfaceDisabled: string;
  readonly inputBg: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly textDisabled: string;
  readonly placeholder: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly borderDisabled: string;
  readonly modalBorder: string;
  readonly accentFill: string;
  readonly accentText: string;
  readonly brandBadgeBg: string;
  readonly brandBadgeBorder: string;
  readonly brandBadgeText: string;
  readonly bannerBg: string;
  readonly bannerText: string;
  readonly backdrop: string;
  readonly successText: string;
  readonly dangerText: string;
  readonly successBadgeBg: string;
  readonly dangerBadgeBg: string;
  readonly dangerSurface: string;
  readonly orangeAccent: string;
  readonly blueAccent: string;
  /** Фон вокруг плиток изометрического поля (светлая бумага в Light, затемнённый графит в Dark). */
  readonly boardBackdrop: string;
  /** Внешний контур нижнего 3D-торца плиток для читаемости границ на затемнённом фоне. */
  readonly boardSlabRim: string;
  /** Контур пустых пунктирных слотов конструктора `EDIT` поверх фона поля. */
  readonly boardGhostStroke: string;
}

/** Светлая тема оболочки в классической эстетике чертёжной бумаги Swiss minimalism. */
export const LIGHT_SHELL_THEME: ShellTheme = {
  mode: 'light',
  bg: '#F4F4F0',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: '#F4F4F0',
  surfaceDisabled: '#EAEAE4',
  inputBg: '#FFFFFF',
  textPrimary: '#111111',
  textSecondary: '#575752',
  textDisabled: '#8E8E86',
  placeholder: '#8C8C84',
  border: '#111111',
  borderStrong: '#111111',
  borderDisabled: '#A8A8A0',
  modalBorder: '#111111',
  accentFill: '#111111',
  accentText: '#FFFFFF',
  brandBadgeBg: '#FF5500',
  brandBadgeBorder: '#111111',
  brandBadgeText: '#FFFFFF',
  bannerBg: '#111111',
  bannerText: '#FFFFFF',
  backdrop: 'rgba(17, 17, 17, 0.55)',
  successText: '#2E8B57',
  dangerText: '#D9381E',
  successBadgeBg: '#2E8B57',
  dangerBadgeBg: '#D9381E',
  dangerSurface: '#FFFFFF',
  orangeAccent: '#FF5500',
  blueAccent: '#0066FF',
  boardBackdrop: '#F4F4F0',
  boardSlabRim: '#111111',
  boardGhostStroke: '#9E9E96',
};

/**
 * Тёмная тема оболочки в графитовой архитектурной гамме:
 * сохраняет строгие геометрические рамки и высокий контраст текста/кнопок,
 * не затрагивая светлое игровое поле `IsoBoard`.
 */
export const DARK_SHELL_THEME: ShellTheme = {
  mode: 'dark',
  bg: '#121316',
  surface: '#1D1F24',
  surfaceElevated: '#24272E',
  surfaceSubtle: '#262931',
  surfaceDisabled: '#181A1E',
  inputBg: '#16181C',
  textPrimary: '#F4F4F0',
  textSecondary: '#A8ABB3',
  textDisabled: '#5E626B',
  placeholder: '#6E727C',
  border: '#343842',
  borderStrong: '#4A4F5C',
  borderDisabled: '#2B2E36',
  modalBorder: '#636978',
  accentFill: '#F4F4F0',
  accentText: '#111111',
  brandBadgeBg: '#FF5500',
  brandBadgeBorder: '#4A4F5C',
  brandBadgeText: '#FFFFFF',
  bannerBg: '#F4F4F0',
  bannerText: '#111111',
  backdrop: 'rgba(0, 0, 0, 0.74)',
  successText: '#3CCB7F',
  dangerText: '#FF5C45',
  successBadgeBg: '#2E8B57',
  dangerBadgeBg: '#D9381E',
  dangerSurface: '#281A1A',
  orangeAccent: '#FF6B24',
  blueAccent: '#3388FF',
  boardBackdrop: '#1A1D24',
  boardSlabRim: '#4E5566',
  boardGhostStroke: '#7B8292',
};

export const SHELL_THEMES: Readonly<Record<ThemeMode, ShellTheme>> = {
  light: LIGHT_SHELL_THEME,
  dark: DARK_SHELL_THEME,
};

