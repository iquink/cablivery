import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Нижняя граница, чтобы шапка и хотя бы одна строка списка помещались даже в альбомной ориентации. */
const MIN_SHEET_HEIGHT = 200;

/**
 * Возвращает абсолютный `maxHeight` (в пикселях) для карточки модального окна.
 *
 * Процентный `maxHeight` у карточки зависит от того, как родитель-подложка резолвит проценты
 * (на разных платформах и при `KeyboardAvoidingView` результат отличается), из‑за чего вложенный
 * `ScrollView`/`FlatList` получает «бесконечную» высоту и содержимое вылезает за рамку окна.
 * Явное число от реальной высоты окна с вычетом вырезов (`safe area`) делает ограничение
 * детерминированным: шапка фиксирована, а прокручиваемая область (`flexShrink: 1`) занимает остаток.
 */
export function useModalSheetMaxHeight(fraction: number): number {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const usable = height - insets.top - insets.bottom;
  return Math.max(MIN_SHEET_HEIGHT, Math.floor(usable * fraction));
}
