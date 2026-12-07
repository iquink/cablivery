import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';

export interface PaginationBarProps {
  readonly page: number;
  readonly totalPages: number;
  readonly onChangePage: (page: number) => void;
}

type PageToken = number | 'gap-left' | 'gap-right';

/**
 * Строит компактный ряд номеров: первая и последняя страницы всегда видны,
 * вокруг текущей — по одному соседу, пропуски заменяются многоточием.
 * Ограничение ширины нужно, чтобы ряд помещался на узком экране при десятках страниц.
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
 * Нумерованная постраничная навигация `‹ НАЗАД 1 2 3 … ВПЕРЁД ›`.
 * Скрывается, когда страница всего одна.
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
      <Pressable
        disabled={!canGoPrev}
        onPress={() => onChangePage(page - 1)}
        style={({ pressed }) => [
          styles.navBtn,
          !canGoPrev && styles.btnDisabled,
          pressed && canGoPrev && styles.btnPressed,
        ]}
      >
        <Text style={[styles.navText, !canGoPrev && styles.textDisabled]}>
          {t.pagination.prevBtn}
        </Text>
      </Pressable>

      <View style={styles.numbersRow}>
        {tokens.map((token) =>
          typeof token === 'number' ? (
            <Pressable
              key={token}
              onPress={() => onChangePage(token)}
              accessibilityRole="button"
              accessibilityLabel={t.pagination.pageA11y(token, totalPages)}
              style={({ pressed }) => [
                styles.numberBtn,
                token === page && styles.numberBtnActive,
                pressed && token !== page && styles.btnPressed,
              ]}
            >
              <Text
                style={[
                  styles.numberText,
                  token === page && styles.numberTextActive,
                ]}
              >
                {token}
              </Text>
            </Pressable>
          ) : (
            <Text key={token} style={styles.gapText}>
              …
            </Text>
          ),
        )}
      </View>

      <Pressable
        disabled={!canGoNext}
        onPress={() => onChangePage(page + 1)}
        style={({ pressed }) => [
          styles.navBtn,
          !canGoNext && styles.btnDisabled,
          pressed && canGoNext && styles.btnPressed,
        ]}
      >
        <Text style={[styles.navText, !canGoNext && styles.textDisabled]}>
          {t.pagination.nextBtn}
        </Text>
      </Pressable>
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderTopWidth: 2,
      borderTopColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    btnPressed: {
      opacity: 0.72,
    },
    btnDisabled: {
      borderColor: shell.borderDisabled,
      backgroundColor: shell.surfaceDisabled,
    },
    textDisabled: {
      color: shell.textDisabled,
    },
    navBtn: {
      paddingVertical: 6,
      paddingHorizontal: 8,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    navText: {
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.5,
      color: shell.textPrimary,
    },
    numbersRow: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      flexWrap: 'wrap',
      gap: 4,
    },
    numberBtn: {
      minWidth: 28,
      paddingVertical: 5,
      paddingHorizontal: 6,
      alignItems: 'center',
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    numberBtnActive: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    numberText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
    },
    numberTextActive: {
      color: shell.accentText,
    },
    gapText: {
      fontSize: 12,
      fontWeight: '800',
      color: shell.textSecondary,
      paddingHorizontal: 2,
    },
  });
}
