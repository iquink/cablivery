import { StyleProp, ViewStyle } from 'react-native';

/** Канонические размеры кнопок и контролов оболочки Cablivery. */
export type UiControlSize = 'sm' | 'md' | 'lg';

/** Компактные размеры (`sm | md`) для чипов и квадратных иконка-кнопок. */
export type UiCompactControlSize = Extract<UiControlSize, 'sm' | 'md'>;

/** Базовые цветовые роли интерактивных контролов оболочки. */
export type UiControlVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

/** Вариант цветового акцента и бейджа для карточек и превью уровней. */
export type LevelCardAccentVariant = 'completed' | 'current' | 'error';

/** Единый контракт бейджа карточки уровня в списках и оверлее предпросмотра. */
export interface LevelCardBadge {
  readonly label: string;
  readonly variant: LevelCardAccentVariant;
}

/** Сводная статистика карты сообщества для оверлея предпросмотра. */
export interface CommunityLevelStats {
  readonly likesCount: number;
  readonly isLiked: boolean;
  readonly completionsCount: number;
  readonly isCompleted: boolean;
}

/** Базовый опциональный стиль контейнера для переиспользуемых примитивов. */
export interface StyledContainerProps {
  readonly style?: StyleProp<ViewStyle>;
}
