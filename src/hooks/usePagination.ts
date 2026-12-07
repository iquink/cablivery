import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { FlatList } from 'react-native';

export interface PaginationResult<T> {
  /** Текущая страница (нумерация с 1), всегда в диапазоне `1..totalPages`. */
  readonly page: number;
  readonly totalPages: number;
  readonly pageItems: readonly T[];
  /** Ref для `FlatList` страницы: при смене страницы лента сбрасывается к началу. */
  readonly listRef: RefObject<FlatList<T> | null>;
  readonly goToPage: (nextPage: number) => void;
}

/**
 * Постраничная нарезка списка с нумерованной навигацией вместо бесконечного скролла.
 *
 * - Исходный массив уже отсортирован и отфильтрован снаружи, поэтому страницы всегда
 *   отражают выбранные сортировку и фильтры; сама пагинация порядок не меняет.
 * - `resetKey` (например, режим сортировки + фильтр) возвращает пользователя на страницу 1,
 *   потому что при смене выдачи старый номер страницы теряет смысл.
 * - Номер страницы зажимается в допустимый диапазон при сокращении списка (удаление уровня,
 *   обновление каталога), чтобы не показывать пустую страницу.
 */
export function usePagination<T>(
  items: readonly T[],
  pageSize: number,
  resetKey: string = '',
): PaginationResult<T> {
  const [rawPage, setRawPage] = useState(1);
  const listRef = useRef<FlatList<T>>(null);

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(Math.max(1, rawPage), totalPages);

  useEffect(() => {
    setRawPage(1);
  }, [resetKey]);

  const goToPage = useCallback(
    (nextPage: number) => {
      setRawPage(Math.min(Math.max(1, nextPage), totalPages));
    },
    [totalPages],
  );

  // Новая страница (или новая выдача после смены сортировки/фильтра) всегда открывается с начала списка,
  // иначе сохранённое смещение предыдущей страницы показало бы середину нового набора карточек.
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [page, resetKey]);

  const pageItems = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize],
  );

  return { page, totalPages, pageItems, listRef, goToPage };
}
