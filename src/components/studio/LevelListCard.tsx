import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LevelData } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { MiniLevelPreview } from '../preview/MiniLevelPreview';
import { AlertTriangleIcon } from './StudioIcons';

export type LevelCardAccentVariant = 'completed' | 'current' | 'error';

export interface LevelCardBadge {
  readonly label: string;
  readonly variant: LevelCardAccentVariant;
}

export interface LevelListCardProps {
  /** Геометрия карты для миниатюры; при `null` рисуется безопасная заглушка повреждённой карты. */
  readonly level: LevelData | null;
  readonly title: string;
  readonly metaText: string;
  readonly accentVariant?: LevelCardAccentVariant | null;
  readonly badge?: LevelCardBadge | null;
  /** Дополнительная строка метрик (например, лайки и уникальные прохождения в комьюнити). */
  readonly statsSlot?: React.ReactNode;
  readonly onPress: () => void;
}

/**
 * Единая переиспользуемая карточка уровня для всех трёх разделов хаба «Уровни»
 * («Кампания», «Моя библиотека», «Уровни сообщества»).
 *
 * Не содержит встроенных кнопок действий: тап по карточке всегда открывает
 * единое окно предпросмотра (`LevelPreviewOverlay`), где размещены действия для конкретного раздела.
 */
export const LevelListCard: React.FC<LevelListCardProps> = ({
  level,
  title,
  metaText,
  accentVariant = null,
  badge = null,
  statsSlot,
  onPress,
}) => {
  const { shellTheme } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        accentVariant === 'completed' && styles.cardCompleted,
        accentVariant === 'current' && styles.cardCurrent,
        accentVariant === 'error' && styles.cardError,
        pressed && styles.btnPressed,
      ]}
    >
      {level ? (
        <MiniLevelPreview level={level} size={54} />
      ) : (
        <View style={styles.corruptedThumb}>
          <AlertTriangleIcon color={shellTheme.dangerText} size={22} />
        </View>
      )}

      <View style={styles.infoCol}>
        <View style={styles.titleRow}>
          <Text numberOfLines={1} style={styles.titleText}>
            {title}
          </Text>
          {badge && (
            <View
              style={[
                styles.badge,
                badge.variant === 'completed'
                  ? styles.badgeCompleted
                  : badge.variant === 'error'
                    ? styles.badgeError
                    : styles.badgeCurrent,
              ]}
            >
              <Text style={styles.badgeText}>{badge.label}</Text>
            </View>
          )}
        </View>

        <Text
          numberOfLines={2}
          style={[
            styles.metaText,
            accentVariant === 'error' && styles.metaTextError,
          ]}
        >
          {metaText}
        </Text>

        {statsSlot}
      </View>
    </Pressable>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    cardCompleted: {
      borderLeftWidth: 6,
      borderLeftColor: shell.successBadgeBg,
    },
    cardCurrent: {
      borderLeftWidth: 6,
      borderLeftColor: BOARD_COLORS.orangePortal,
    },
    cardError: {
      borderLeftWidth: 6,
      borderLeftColor: shell.dangerBadgeBg,
    },
    corruptedThumb: {
      width: 54,
      height: 54,
      borderWidth: 1.5,
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    infoCol: {
      flex: 1,
      gap: 3,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    titleText: {
      flexShrink: 1,
      fontSize: 14,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.25,
    },
    badge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    badgeCompleted: {
      backgroundColor: shell.successBadgeBg,
    },
    badgeCurrent: {
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    badgeError: {
      backgroundColor: shell.dangerBadgeBg,
    },
    badgeText: {
      fontSize: 9,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      letterSpacing: 0.5,
    },
    metaText: {
      fontSize: 11,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    metaTextError: {
      color: shell.dangerText,
    },
  });
}
