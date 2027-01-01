import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GameState, SignalChannel } from '../../types/game';
import {
  BORDERS,
  CHANNEL_COLORS,
  GAP,
  ShellTheme,
  SPACING,
  TYPOGRAPHY,
} from '../../theme';
import { getRemainingUndos } from '../../core';
import { useAppPreferences } from '../../i18n';
import { ModalShell } from './ModalShell';

export interface LevelStatsModalProps {
  readonly visible: boolean;
  readonly levelTitle: string;
  readonly gameState: GameState;
  readonly totalRepeaters: number;
  readonly connectedRepeaters: number;
  readonly hardcoreLimitActive: boolean;
  readonly isAtCableLimit: boolean;
  readonly activePlayChannels: Readonly<Record<SignalChannel, boolean>>;
  readonly onClose: () => void;
}

/**
 * Компактная модалка текущей статистики раунда в режиме `PLAY` (открывается кнопкой слева от `?`).
 * Переносит сетку, ход, метраж кабеля, статус розеток, канала выхода, отмен и активных устройств
 * из заголовка в структурированный швейцарский список без показа внутренней сложности.
 */
export const LevelStatsModal: React.FC<LevelStatsModalProps> = ({
  visible,
  levelTitle,
  gameState,
  totalRepeaters,
  connectedRepeaters,
  hardcoreLimitActive,
  isAtCableLimit,
  activePlayChannels,
  onClose,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const remainingUndos = getRemainingUndos(gameState);

  const cableValue = t.header.cableMeter(
    gameState.cableLength,
    hardcoreLimitActive ? gameState.maxCableLength : null,
  );
  const undoValue =
    remainingUndos === null
      ? t.levelStatsModal.unlimitedValue
      : `${remainingUndos} / ${gameState.maxUndos}`;
  const spoolValue = gameState.hasSpool
    ? t.levelStatsModal.spoolInHand
    : gameState.spoolPos
      ? t.levelStatsModal.spoolDropped(gameState.spoolPos.x, gameState.spoolPos.y)
      : t.levelStatsModal.spoolDroppedFallback;

  const activeGear: string[] = [];
  if (gameState.hasPortalGun) {
    activeGear.push(t.levelStatsModal.gearPortalGun);
  }
  if (gameState.hasHackRemote) {
    activeGear.push(t.levelStatsModal.gearHackRemote);
  }
  if (gameState.invisibilityState === 'ACTIVE') {
    activeGear.push(
      t.levelStatsModal.gearNinjaActive(gameState.invisibilityTurnsLeft),
    );
  } else if (gameState.hasInvisibility) {
    activeGear.push(t.levelStatsModal.gearNinjaReady);
  }

  return (
    <ModalShell
      visible={visible}
      title={t.levelStatsModal.title}
      onClose={onClose}
      dismissOnBackdrop
      showCloseButton
      maxHeightFraction={0.78}
      scrollable
      contentContainerStyle={styles.body}
      primaryCloseAction={{
        label: t.levelStatsModal.closeBtn,
        onPress: onClose,
      }}
    >
      <Text numberOfLines={2} style={styles.levelHeading}>
        {levelTitle}
      </Text>

      <View style={styles.statsList}>
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>{t.levelStatsModal.gridLabel}</Text>
          <Text style={styles.statValue}>
            {gameState.width}×{gameState.height}
          </Text>
        </View>

        <View style={styles.statRow}>
          <Text style={styles.statLabel}>{t.levelStatsModal.turnLabel}</Text>
          <Text style={styles.statValue}>{gameState.turnCount}</Text>
        </View>

        <View style={styles.statRow}>
          <Text style={styles.statLabel}>{t.levelStatsModal.cableLabel}</Text>
          <Text
            style={[
              styles.statValue,
              isAtCableLimit && styles.statValueDanger,
            ]}
          >
            {cableValue}
          </Text>
        </View>

        <View style={styles.statRow}>
          <Text style={styles.statLabel}>{t.levelStatsModal.spoolLabel}</Text>
          <Text style={styles.statValue}>{spoolValue}</Text>
        </View>

        {totalRepeaters > 0 && (
          <View style={styles.statRow}>
            <Text style={styles.statLabel}>
              {t.levelStatsModal.repeatersLabel}
            </Text>
            <Text
              style={[
                styles.statValue,
                connectedRepeaters === totalRepeaters
                  ? styles.statValueSuccess
                  : styles.statValueAccent,
              ]}
            >
              {connectedRepeaters} / {totalRepeaters}
            </Text>
          </View>
        )}

        {gameState.exitChannel && (
          <View style={styles.statRow}>
            <Text style={styles.statLabel}>
              {t.levelStatsModal.exitChannelLabel}
            </Text>
            <Text
              style={[
                styles.statValue,
                {
                  color: activePlayChannels[gameState.exitChannel]
                    ? shellTheme.successText
                    : CHANNEL_COLORS[gameState.exitChannel],
                },
              ]}
            >
              {t.header.exitStatus(
                gameState.exitChannel,
                activePlayChannels[gameState.exitChannel],
              )}
            </Text>
          </View>
        )}

        <View style={styles.statRow}>
          <Text style={styles.statLabel}>{t.levelStatsModal.undosLabel}</Text>
          <Text
            style={[
              styles.statValue,
              remainingUndos === 0 && styles.statValueDanger,
            ]}
          >
            {undoValue}
          </Text>
        </View>

        {activeGear.length > 0 && (
          <View style={[styles.statRow, styles.statRowLast]}>
            <Text style={styles.statLabel}>{t.levelStatsModal.gearLabel}</Text>
            <Text style={styles.statValue}>{activeGear.join(' · ')}</Text>
          </View>
        )}
      </View>
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    body: {
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.lg,
      gap: GAP.lg,
    },
    levelHeading: {
      ...TYPOGRAPHY.cardTitle,
      color: shell.textPrimary,
    },
    statsList: {
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    statRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
      borderBottomWidth: BORDERS.hairline,
      borderBottomColor: shell.border,
      gap: GAP.md,
    },
    statRowLast: {
      borderBottomWidth: 0,
    },
    statLabel: {
      ...TYPOGRAPHY.caption,
      color: shell.textSecondary,
      fontWeight: '700',
    },
    statValue: {
      ...TYPOGRAPHY.body,
      fontWeight: '900',
      color: shell.textPrimary,
      textAlign: 'right',
      flexShrink: 1,
    },
    statValueDanger: {
      color: shell.dangerText,
    },
    statValueSuccess: {
      color: shell.successText,
    },
    statValueAccent: {
      color: shell.orangeAccent,
    },
  });
}
