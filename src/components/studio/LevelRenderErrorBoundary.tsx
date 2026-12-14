import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ShellTheme } from '../../theme/swissTheme';
import { AlertTriangleIcon } from './StudioIcons';

export interface LevelRenderErrorBoundaryProps {
  /** Ключ сброса ошибки при переключении карты, режима или повторном открытии. */
  readonly resetKey: string;
  readonly shellTheme: ShellTheme;
  readonly title: string;
  readonly description: string;
  readonly compact?: boolean;
  readonly primaryActionLabel?: string;
  readonly onPrimaryAction?: () => void;
  readonly secondaryActionLabel?: string;
  readonly onSecondaryAction?: () => void;
  readonly children: React.ReactNode;
}

interface LevelRenderErrorBoundaryState {
  readonly hasError: boolean;
}

/**
 * Защитная граница ошибок React вокруг рендера изометрической доски и предпросмотра карт:
 * перехватывает любые неожиданные сбои на нестандартных или повреждённых облачных уровнях,
 * не допуская падения экрана и оставляя пользователю безопасный выход в каталог или меню.
 */
export class LevelRenderErrorBoundary extends React.Component<
  LevelRenderErrorBoundaryProps,
  LevelRenderErrorBoundaryState
> {
  state: LevelRenderErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): LevelRenderErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: LevelRenderErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(): void {
    // Ошибка локализована внутри границы и отображается пользователю через fallback UI.
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const {
      shellTheme,
      title,
      description,
      compact = false,
      primaryActionLabel,
      onPrimaryAction,
      secondaryActionLabel,
      onSecondaryAction,
    } = this.props;

    return (
      <View
        style={[
          styles.container,
          compact && styles.containerCompact,
          {
            backgroundColor: shellTheme.bg,
            borderColor: compact ? shellTheme.dangerText : 'transparent',
          },
        ]}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: shellTheme.surface,
              borderColor: shellTheme.dangerText,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <AlertTriangleIcon color={shellTheme.dangerText} size={18} />
            <Text style={[styles.title, { color: shellTheme.dangerText }]}>
              {title}
            </Text>
          </View>
          <Text style={[styles.description, { color: shellTheme.textSecondary }]}>
            {description}
          </Text>

          {(primaryActionLabel || secondaryActionLabel) && (
            <View style={styles.actionsRow}>
              {primaryActionLabel && onPrimaryAction && (
                <Pressable
                  onPress={onPrimaryAction}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    {
                      backgroundColor: shellTheme.accentFill,
                      borderColor: shellTheme.accentFill,
                    },
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.primaryBtnText,
                      { color: shellTheme.accentText },
                    ]}
                  >
                    {primaryActionLabel}
                  </Text>
                </Pressable>
              )}

              {secondaryActionLabel && onSecondaryAction && (
                <Pressable
                  onPress={onSecondaryAction}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: shellTheme.surfaceSubtle,
                      borderColor: shellTheme.borderStrong,
                    },
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      { color: shellTheme.textPrimary },
                    ]}
                  >
                    {secondaryActionLabel}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  containerCompact: {
    flex: 0,
    minHeight: 160,
    padding: 12,
    borderWidth: 2,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 2,
    padding: 14,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  description: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  primaryBtn: {
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 2,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  secondaryBtn: {
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 2,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  btnPressed: {
    opacity: 0.74,
  },
});
