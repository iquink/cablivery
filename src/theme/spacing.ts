/**
 * Токены ритма, отступов, паддингов, `gap` и стандартных высот контролов Cablivery.
 * Единая модульная сетка кратна 2 px, гарантируя предсказуемое выравнивание всех кнопок,
 * панелей и модальных окон в режимах `Light / Dark`.
 */
export const SPACING = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 6,
  md: 8,
  base: 10,
  lg: 12,
  xl: 14,
  xxl: 16,
  xxxl: 20,
} as const;

export const GAP = {
  xxs: 3,
  tight: 4,
  sm: 6,
  md: 8,
  lg: 10,
  xl: 12,
  section: 14,
} as const;

/** Единые высоты интерактивных контролов оболочки. */
export const CONTROL_HEIGHTS = {
  buttonSm: 30,
  buttonMd: 36,
  buttonLg: 44,
  iconSm: 30,
  iconMd: 36,
  chipSm: 28,
  chipMd: 34,
  input: 40,
  headerBar: 46,
} as const;

/** Единые горизонтальные паддинги для кнопок, чипов и бейджей. */
export const CONTROL_PADDING_X = {
  buttonSm: 9,
  buttonMd: 12,
  buttonLg: 16,
  chipSm: 8,
  chipMd: 10,
  badge: 6,
  input: 10,
} as const;
