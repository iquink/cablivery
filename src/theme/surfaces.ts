import { ViewStyle } from 'react-native';
import { ShellTheme } from './swissTheme';

/**
 * Токены геометрии поверхностей (радиусы, толщины рамок, прозрачности и архитектурные тени).
 * По умолчанию используется строгий швейцарский угол (`RADII.none = 0`) без размытых скруглений.
 */
export const RADII = {
  none: 0,
  xs: 2,
  sm: 4,
  pill: 999,
} as const;

export const BORDERS = {
  hairline: 1,
  thin: 1.5,
  medium: 1.8,
  strong: 2,
  accentStrip: 6,
} as const;

export const INTERACTION = {
  pressedOpacity: 0.74,
} as const;

export type SurfaceElevation = 'none' | 'card' | 'modal';

/** Возвращает жёсткую геометрическую тень/подъём для `Light / Dark` оболочки без нарушения Swiss minimalism. */
export function getShellElevation(
  shell: ShellTheme,
  level: SurfaceElevation,
): ViewStyle {
  if (level === 'none') {
    return {};
  }
  const isDark = shell.mode === 'dark';
  if (level === 'card') {
    return {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.32 : 0.1,
      shadowRadius: 0,
      elevation: 2,
    };
  }
  return {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: isDark ? 0.52 : 0.22,
    shadowRadius: 0,
    elevation: 8,
  };
}
