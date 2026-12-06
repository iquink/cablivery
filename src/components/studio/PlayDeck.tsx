import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse } from 'react-native-svg';
import { GameState, PortalColor } from '../../types/game';
import { SWISS_COLORS } from '../../theme/swissTheme';
import { SpoolIcon } from './StudioIcons';

export interface OutcomeCardProps {
  readonly gameState: GameState;
  readonly onUndo: () => void;
  readonly onRestart: () => void;
  readonly onEdit: () => void;
}

/** Карточка завершения раунда (`VICTORY` / `DEFEAT`) поверх нижней кромки изометрической сцены. */
export const OutcomeCard: React.FC<OutcomeCardProps> = ({
  gameState,
  onUndo,
  onRestart,
  onEdit,
}) => {
  const isVictory = gameState.status === 'VICTORY';

  return (
    <View
      style={[
        styles.outcomeCard,
        isVictory ? styles.outcomeVictoryBorder : styles.outcomeDefeatBorder,
      ]}
    >
      <View style={styles.outcomeHeaderRow}>
        <View
          style={[
            styles.outcomeTag,
            {
              backgroundColor: isVictory
                ? SWISS_COLORS.greenTop
                : SWISS_COLORS.redTop,
            },
          ]}
        >
          <Text style={styles.outcomeTagText}>
            {isVictory ? 'VICTORY' : 'DEFEAT'}
          </Text>
        </View>
        <Text style={styles.outcomeTitle}>
          {isVictory
            ? `Линия подключена (${gameState.cableLength} м · ${gameState.turnCount} ход.)`
            : gameState.defeatReason === 'CABLE_CUT'
              ? 'КАБЕЛЬ ПОВРЕЖДЁН'
              : 'Монстр перехватил игрока'}
        </Text>
      </View>

      <View style={styles.outcomeButtonsRow}>
        {!isVictory && gameState.history.length > 0 && (
          <Pressable
            onPress={onUndo}
            style={({ pressed }) => [
              styles.outcomeBtn,
              styles.outcomeBtnPrimary,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.outcomeBtnPrimaryText}>↶ UNDO</Text>
          </Pressable>
        )}

        <Pressable
          onPress={onRestart}
          style={({ pressed }) => [
            styles.outcomeBtn,
            isVictory && styles.outcomeBtnPrimary,
            pressed && styles.btnPressed,
          ]}
        >
          <Text
            style={
              isVictory ? styles.outcomeBtnPrimaryText : styles.outcomeBtnText
            }
          >
            ↻ RESTART
          </Text>
        </Pressable>

        <Pressable
          onPress={onEdit}
          style={({ pressed }) => [
            styles.outcomeBtn,
            pressed && styles.btnPressed,
          ]}
        >
          <Text style={styles.outcomeBtnText}>EDIT</Text>
        </Pressable>
      </View>
    </View>
  );
};

export interface PlayDeckProps {
  readonly gameState: GameState;
  readonly playHintText: string;
  readonly dropSpoolReady: boolean;
  readonly pickupSpoolReady: boolean;
  readonly selectedPortalColor: PortalColor | null;
  readonly onToggleSpool: () => void;
  readonly onTogglePortalButton: (color: PortalColor) => void;
}

/**
 * Нижняя командная дека режима `PLAY`:
 * контекстная строка-подсказка, кнопка установки/снятия катушки со стойки
 * и кнопки прицеливания оранжевым/синим порталом (появляются после подбора `PORTAL_GUN`).
 */
export const PlayDeck: React.FC<PlayDeckProps> = ({
  gameState,
  playHintText,
  dropSpoolReady,
  pickupSpoolReady,
  selectedPortalColor,
  onToggleSpool,
  onTogglePortalButton,
}) => {
  const spoolButtonEnabled = dropSpoolReady || pickupSpoolReady;

  return (
    <View style={styles.bottomPlayDeck}>
      <Text
        numberOfLines={1}
        style={[
          styles.deckHintText,
          (gameState.lastEvent === 'EXIT_LOCKED_REPEATERS' ||
            gameState.lastEvent === 'EXIT_LOCKED_CHANNEL') &&
            styles.deckHintWarning,
          gameState.lastEvent === 'PORTAL_GUN_PICKED' && styles.deckHintSuccess,
        ]}
      >
        {playHintText}
      </Text>

      <Pressable
        disabled={!spoolButtonEnabled}
        onPress={onToggleSpool}
        style={({ pressed }) => [
          styles.spoolControlBtn,
          !gameState.hasSpool && pickupSpoolReady && styles.spoolPickupReadyBtn,
          !spoolButtonEnabled && styles.spoolControlBtnDisabled,
          pressed && spoolButtonEnabled && styles.btnPressed,
        ]}
      >
        <SpoolIcon
          disabled={!spoolButtonEnabled}
          inverted={!gameState.hasSpool && pickupSpoolReady}
        />
        <Text
          style={[
            styles.spoolControlText,
            !gameState.hasSpool &&
              pickupSpoolReady &&
              styles.spoolControlTextInverted,
            !spoolButtonEnabled && styles.spoolControlTextDisabled,
          ]}
        >
          {gameState.hasSpool
            ? dropSpoolReady
              ? 'ПОЛОЖИТЬ КАТУШКУ'
              : 'ПОЛОЖИТЬ КАТУШКУ · НУЖНА СТОЙКА'
            : pickupSpoolReady
              ? 'ВЗЯТЬ КАТУШКУ'
              : gameState.spoolPos
                ? `ВЗЯТЬ КАТУШКУ · НА СТОЙКЕ (${gameState.spoolPos.x}, ${gameState.spoolPos.y})`
                : 'ВЗЯТЬ КАТУШКУ'}
        </Text>
      </Pressable>

      {gameState.hasPortalGun && (
        <View style={styles.portalButtonsRow}>
          <Pressable
            onPress={() => onTogglePortalButton('ORANGE')}
            style={[
              styles.portalBtn,
              selectedPortalColor === 'ORANGE' && {
                backgroundColor: SWISS_COLORS.orangePortal,
                borderColor: SWISS_COLORS.ink,
              },
            ]}
          >
            <View style={styles.portalBtnTopRow}>
              <Svg width={22} height={16} viewBox="0 0 22 16">
                <Ellipse
                  cx={11}
                  cy={8}
                  rx={8.5}
                  ry={5}
                  fill={
                    gameState.portals.orange
                      ? SWISS_COLORS.orangePortal
                      : 'none'
                  }
                  fillOpacity={gameState.portals.orange ? 0.25 : 0}
                  stroke={
                    selectedPortalColor === 'ORANGE'
                      ? SWISS_COLORS.white
                      : SWISS_COLORS.orangePortal
                  }
                  strokeWidth={2.8}
                />
              </Svg>
              <Text
                style={[
                  styles.portalBtnTitle,
                  selectedPortalColor === 'ORANGE' &&
                    styles.portalBtnTitleSelected,
                ]}
              >
                ОРАНЖЕВЫЙ ПОРТАЛ
              </Text>
            </View>
            <Text
              style={[
                styles.portalBtnStatus,
                selectedPortalColor === 'ORANGE' &&
                  styles.portalBtnTitleSelected,
              ]}
            >
              {selectedPortalColor === 'ORANGE'
                ? '● ВЫБРАН ДЛЯ ВЫСТРЕЛА'
                : gameState.portals.orange
                  ? `УСТАНОВЛЕН (${gameState.portals.orange.x}, ${gameState.portals.orange.y})`
                  : 'НЕ УСТАНОВЛЕН'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => onTogglePortalButton('BLUE')}
            style={[
              styles.portalBtn,
              selectedPortalColor === 'BLUE' && {
                backgroundColor: SWISS_COLORS.bluePortal,
                borderColor: SWISS_COLORS.ink,
              },
            ]}
          >
            <View style={styles.portalBtnTopRow}>
              <Svg width={22} height={16} viewBox="0 0 22 16">
                <Ellipse
                  cx={11}
                  cy={8}
                  rx={8.5}
                  ry={5}
                  fill={
                    gameState.portals.blue ? SWISS_COLORS.bluePortal : 'none'
                  }
                  fillOpacity={gameState.portals.blue ? 0.25 : 0}
                  stroke={
                    selectedPortalColor === 'BLUE'
                      ? SWISS_COLORS.white
                      : SWISS_COLORS.bluePortal
                  }
                  strokeWidth={2.8}
                />
              </Svg>
              <Text
                style={[
                  styles.portalBtnTitle,
                  selectedPortalColor === 'BLUE' &&
                    styles.portalBtnTitleSelected,
                ]}
              >
                СИНИЙ ПОРТАЛ
              </Text>
            </View>
            <Text
              style={[
                styles.portalBtnStatus,
                selectedPortalColor === 'BLUE' && styles.portalBtnTitleSelected,
              ]}
            >
              {selectedPortalColor === 'BLUE'
                ? '● ВЫБРАН ДЛЯ ВЫСТРЕЛА'
                : gameState.portals.blue
                  ? `УСТАНОВЛЕН (${gameState.portals.blue.x}, ${gameState.portals.blue.y})`
                  : 'НЕ УСТАНОВЛЕН'}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  btnPressed: {
    opacity: 0.72,
  },
  outcomeCard: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
    backgroundColor: SWISS_COLORS.white,
    borderWidth: 2.5,
    borderColor: SWISS_COLORS.ink,
    padding: 12,
    gap: 10,
  },
  outcomeVictoryBorder: {
    borderLeftWidth: 8,
    borderLeftColor: SWISS_COLORS.greenTop,
  },
  outcomeDefeatBorder: {
    borderLeftWidth: 8,
    borderLeftColor: SWISS_COLORS.redTop,
  },
  outcomeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  outcomeTag: {
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  outcomeTagText: {
    color: SWISS_COLORS.white,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  outcomeTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
  },
  outcomeButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  outcomeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    alignItems: 'center',
  },
  outcomeBtnPrimary: {
    backgroundColor: SWISS_COLORS.ink,
  },
  outcomeBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
  },
  outcomeBtnPrimaryText: {
    fontSize: 11,
    fontWeight: '800',
    color: SWISS_COLORS.white,
    letterSpacing: 0.6,
  },
  bottomPlayDeck: {
    paddingHorizontal: 14,
    paddingTop: 7,
    paddingBottom: 10,
    borderTopWidth: 2,
    borderTopColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    gap: 7,
  },
  deckHintText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#444440',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  deckHintWarning: {
    color: SWISS_COLORS.redTop,
    fontWeight: '900',
  },
  deckHintSuccess: {
    color: SWISS_COLORS.greenTop,
    fontWeight: '900',
  },
  spoolControlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  spoolPickupReadyBtn: {
    backgroundColor: SWISS_COLORS.ink,
  },
  spoolControlBtnDisabled: {
    borderColor: '#A8A8A0',
    backgroundColor: '#EAEAE4',
  },
  spoolControlText: {
    fontSize: 11,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.6,
  },
  spoolControlTextInverted: {
    color: SWISS_COLORS.white,
  },
  spoolControlTextDisabled: {
    color: '#8E8E86',
  },
  portalButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  portalBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    gap: 3,
  },
  portalBtnTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  portalBtnTitle: {
    flex: 1,
    fontSize: 11,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.5,
  },
  portalBtnTitleSelected: {
    color: SWISS_COLORS.white,
  },
  portalBtnStatus: {
    fontSize: 10,
    fontWeight: '700',
    color: '#555550',
    letterSpacing: 0.3,
  },
});

