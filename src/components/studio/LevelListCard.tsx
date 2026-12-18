import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LevelData } from '../../types/game';
import {
  BORDERS,
  GAP,
  ShellTheme,
  SPACING,
  TYPOGRAPHY,
} from '../../theme';
import { useAppPreferences } from '../../i18n';
import { MiniLevelPreview } from '../preview/MiniLevelPreview';
import { UiBadge, UiCard } from '../ui';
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
 * («Кампания», «Моя библиотека», «Уровни сообщества») на базе примитивов `UiCard` и `UiBadge`.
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

  const cardAccentTone =
    accentVariant === 'completed'
      ? 'success'
      : accentVariant === 'current'
        ? 'orange'
        : accentVariant === 'error'
          ? 'danger'
          : null;

  return (
    <UiCard
      onPress={onPress}
      accentTone={cardAccentTone}
      padding={SPACING.base}
      style={styles.cardRow}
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
            <UiBadge
              label={badge.label}
              tone={
                badge.variant === 'completed'
                  ? 'success'
                  : badge.variant === 'error'
                    ? 'danger'
                    : 'orange'
              }
            />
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
    </UiCard>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    cardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.lg,
    },
    corruptedThumb: {
      width: 54,
      height: 54,
      borderWidth: BORDERS.thin,
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    infoCol: {
      flex: 1,
      gap: GAP.xxs,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: GAP.sm,
    },
    titleText: {
      flexShrink: 1,
      ...TYPOGRAPHY.cardTitle,
      color: shell.textPrimary,
    },
    metaText: {
      ...TYPOGRAPHY.cardMeta,
      color: shell.textSecondary,
    },
    metaTextError: {
      color: shell.dangerText,
    },
  });
}
