import { TextStyle } from 'react-native';

/**
 * Токены типографики оболочки Cablivery в эстетике Swiss minimalism:
 * высокая контрастность весов, чёткие прописные подписи и единая шкала размеров.
 */
export const FONT_WEIGHTS = {
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
} as const satisfies Record<string, TextStyle['fontWeight']>;

export const FONT_SIZES = {
  xxs: 9,
  xs: 10,
  sm: 11,
  md: 12,
  base: 13,
  lg: 14,
  xl: 16,
  title: 18,
  hero: 22,
} as const;

export const LINE_HEIGHTS = {
  xs: 13,
  sm: 15,
  md: 17,
  base: 18,
  lg: 20,
  xl: 22,
} as const;

export const LETTER_SPACING = {
  tight: 0.1,
  normal: 0.3,
  wide: 0.5,
  wider: 0.7,
  caps: 0.9,
} as const;

/** Готовые текстовые пресеты (без цвета — цвет подставляется из `ShellTheme`). */
export const TYPOGRAPHY = {
  modalTitle: {
    fontSize: FONT_SIZES.md,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.caps,
  },
  sectionLabel: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.wider,
  },
  cardTitle: {
    fontSize: FONT_SIZES.lg,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.normal,
  },
  cardMeta: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.semibold,
  },
  body: {
    fontSize: FONT_SIZES.md,
    fontWeight: FONT_WEIGHTS.semibold,
    lineHeight: LINE_HEIGHTS.md,
  },
  hint: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.semibold,
    lineHeight: LINE_HEIGHTS.sm,
  },
  caption: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.bold,
    letterSpacing: LETTER_SPACING.wide,
  },
  buttonLg: {
    fontSize: FONT_SIZES.md,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.wider,
  },
  buttonMd: {
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.wide,
  },
  buttonSm: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.wide,
  },
  chip: {
    fontSize: FONT_SIZES.xs,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.wide,
  },
  badge: {
    fontSize: FONT_SIZES.xxs,
    fontWeight: FONT_WEIGHTS.black,
    letterSpacing: LETTER_SPACING.wide,
  },
} as const satisfies Record<string, TextStyle>;
