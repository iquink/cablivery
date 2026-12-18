import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BORDERS, GAP, ShellTheme, SPACING, TYPOGRAPHY } from '../../theme';
import { useAppPreferences } from '../../i18n';
import { UiButton, UiChip } from '../ui';

export interface PaginationBarProps {
  readonly page: number;
  readonly totalPages: number;
  readonly onChangePage: (page: number) => void;
}

type PageToken = number | 'gap-left' | 'gap-right';

/**
 * Строит компактный ряд номеров: первая и последняя страницы всегда видны,
 * вокруг текущей — по одному соседу, пропуски заменяются многоточием.
 */
function buildPageTokens(page: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const tokens: PageToken[] = [1];
  const from = Math.max(2, page - 1);
  const to = Math.min(totalPages - 1, page + 1);
  if (from > 2) tokens.push('gap-left');
  for (let n = from; n <= to; n += 1) tokens.push(n);
  if (to < totalPages - 1) tokens.push('gap-right');
  tokens.push(totalPages);
  return tokens;
}

/**
 * Нумерованная постраничная навигация `‹ НАЗАД 1 2 3 … ВПЕРЁД ›` на базе `UiButton` и `UiChip`.
 */
export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  totalPages,
  onChangePage,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const tokens = useMemo(
    () => buildPageTokens(page, totalPages),
    [page, totalPages],
  );

  if (totalPages <= 1) return null;

  const canGoPrev = page > 1;
  const canGoNext = page < totalPages;

  return (
    <View style={styles.bar}>
      <UiButton
        size="sm"
        variant="secondary"
        disabled={!canGoPrev}
        onPress={() => onChangePage(page - 1)}
        label={t.pagination.prevBtn}
      />

      <View style={styles.numbersRow}>
        {tokens.map((token) =>
          typeof token === 'number' ? (
            <UiChip
              key={token}
              size="sm"
              active={token === page}
              onPress={() => onChangePage(token)}
              label={String(token)}
              accessibilityLabel={t.pagination.pageA11y(token, totalPages)}
              style={styles.numberChip}
            />
          ) : (
            <Text key={token} style={styles.gapText}>
              …
            </Text>
          ),
        )}
      </View>

      <UiButton
        size="sm"
        variant="secondary"
        disabled={!canGoNext}
        onPress={() => onChangePage(page + 1)}
        label={t.pagination.nextBtn}
      />
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: GAP.sm,
      paddingHorizontal: SPACING.base,
      paddingVertical: SPACING.md,
      borderTopWidth: BORDERS.strong,
      borderTopColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    numbersRow: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      flexWrap: 'wrap',
      gap: GAP.tight,
    },
    numberChip: {
      minWidth: 28,
      paddingHorizontal: SPACING.sm,
    },
    gapText: {
      ...TYPOGRAPHY.body,
      color: shell.textSecondary,
      paddingHorizontal: SPACING.xxs,
    },
  });
}
