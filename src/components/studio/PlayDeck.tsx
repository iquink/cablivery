import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse } from 'react-native-svg';
import { GameState, PortalColor } from '../../types/game';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { BrokenFlagIcon, HeartIcon } from './StudioIcons';

export interface OutcomeCardProps {
  readonly gameState: GameState;
  readonly isCampaignLevel: boolean;
  readonly hasNextCampaignStage: boolean;
  readonly isCommunityLevel: boolean;
  readonly isCommunityUnsaved: boolean;
  readonly communityLikesCount: number;
  readonly isCommunityLiked: boolean;
  readonly isCommunityBrokenReported: boolean;
  readonly isVotingCommunity: boolean;
  readonly onUndo: () => void;
  readonly onRestart: () => void;
  readonly onNextCampaignStage: () => void;
  readonly onOpenCampaignStages: () => void;
  readonly onEdit: () => void;
  readonly onSaveCommunityCopy: () => void;
  readonly onLikeCommunityLevel: () => void;
  readonly onRequestReportBroken: () => void;
}

/**
 * Карточка завершения раунда (`VICTORY` / `DEFEAT`) поверх нижней кромки изометрической сцены.
 * На уровне из комьюнити в окне победы отображает кнопку «Лайк» (со счётчиком и защитой от повтора)
 * и кнопку «Сохранить» вместо `Edit` до сохранения копии в локальную библиотеку (без кнопки «Непроходимо»).
 */
export const OutcomeCard: React.FC<OutcomeCardProps> = ({
  gameState,
  isCampaignLevel,
  hasNextCampaignStage,
  isCommunityLevel,
  isCommunityUnsaved,
  communityLikesCount,
  isCommunityLiked,
  isCommunityBrokenReported,
  isVotingCommunity,
  onUndo,
  onRestart,
  onNextCampaignStage,
  onOpenCampaignStages,
  onEdit,
  onSaveCommunityCopy,
  onLikeCommunityLevel,
  onRequestReportBroken,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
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
                ? shellTheme.successBadgeBg
                : shellTheme.dangerBadgeBg,
            },
          ]}
        >
          <Text style={styles.outcomeTagText}>
            {isVictory ? t.playDeck.victoryTag : t.playDeck.defeatTag}
          </Text>
        </View>
        <Text style={styles.outcomeTitle}>
          {isVictory
            ? t.playDeck.victorySummary(
                gameState.cableLength,
                gameState.turnCount,
              )
            : gameState.defeatReason === 'CABLE_CUT'
              ? t.playDeck.defeatCableCut
              : t.playDeck.defeatMonsterCaught}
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
            <Text style={styles.outcomeBtnPrimaryText}>
              {t.playDeck.undoBtn}
            </Text>
          </Pressable>
        )}

        {isVictory && isCampaignLevel && hasNextCampaignStage && (
          <Pressable
            onPress={onNextCampaignStage}
            style={({ pressed }) => [
              styles.outcomeBtn,
              styles.outcomeBtnPrimary,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.outcomeBtnPrimaryText}>
              {t.playDeck.nextLevelBtn}
            </Text>
          </Pressable>
        )}

        {isVictory && isCommunityLevel && (
          <Pressable
            disabled={isCommunityLiked || isVotingCommunity}
            onPress={onLikeCommunityLevel}
            style={({ pressed }) => [
              styles.outcomeBtn,
              isCommunityLiked && styles.outcomeLikeBtnActive,
              pressed && !isCommunityLiked && styles.btnPressed,
            ]}
          >
            <HeartIcon
              filled={isCommunityLiked}
              color={
                isCommunityLiked
                  ? BOARD_COLORS.orangePortal
                  : shellTheme.textPrimary
              }
              size={13}
            />
            <Text
              style={[
                styles.outcomeBtnText,
                isCommunityLiked && styles.outcomeLikeBtnTextActive,
              ]}
            >
              {t.playDeck.likeBtn(communityLikesCount, isCommunityLiked)}
            </Text>
          </Pressable>
        )}

        <Pressable
          onPress={onRestart}
          style={({ pressed }) => [
            styles.outcomeBtn,
            isVictory &&
              !(isCampaignLevel && hasNextCampaignStage) &&
              styles.outcomeBtnPrimary,
            pressed && styles.btnPressed,
          ]}
        >
          <Text
            style={
              isVictory && !(isCampaignLevel && hasNextCampaignStage)
                ? styles.outcomeBtnPrimaryText
                : styles.outcomeBtnText
            }
          >
            {t.playDeck.restartBtn}
          </Text>
        </Pressable>

        {!isVictory && isCommunityLevel && isCommunityUnsaved && (
          <Pressable
            disabled={isCommunityBrokenReported || isVotingCommunity}
            onPress={onRequestReportBroken}
            style={({ pressed }) => [
              styles.outcomeBtn,
              styles.outcomeReportBtn,
              isCommunityBrokenReported && styles.outcomeReportBtnDisabled,
              pressed && !isCommunityBrokenReported && styles.btnPressed,
            ]}
          >
            <BrokenFlagIcon
              color={
                isCommunityBrokenReported
                  ? shellTheme.textDisabled
                  : shellTheme.dangerText
              }
              size={12}
            />
            <Text
              style={[
                styles.outcomeReportBtnText,
                isCommunityBrokenReported &&
                  styles.outcomeReportBtnTextDisabled,
              ]}
            >
              {t.playDeck.reportBrokenBtn(isCommunityBrokenReported)}
            </Text>
          </Pressable>
        )}

        {isCampaignLevel ? (
          <Pressable
            onPress={onOpenCampaignStages}
            style={({ pressed }) => [
              styles.outcomeBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.outcomeBtnText}>
              {t.playDeck.campaignStagesBtn}
            </Text>
          </Pressable>
        ) : isCommunityUnsaved ? (
          <Pressable
            onPress={onSaveCommunityCopy}
            style={({ pressed }) => [
              styles.outcomeBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.outcomeBtnText}>{t.playDeck.saveBtn}</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={onEdit}
            style={({ pressed }) => [
              styles.outcomeBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.outcomeBtnText}>{t.playDeck.editBtn}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

export interface PlayDeckProps {
  readonly gameState: GameState;
  readonly playHintText: string;
  readonly selectedPortalColor: PortalColor | null;
  readonly onTogglePortalButton: (color: PortalColor) => void;
}

/**
 * Нижняя командная дека режима `PLAY`:
 * контекстная строка-подсказка и панель прицеливания оранжевым/синим порталом.
 * В момент подбора `Tunnel Gun` рамка оранжевого блока мигает 3 раза оранжевым,
 * а рамка синего блока — 3 раза синим без добавления лишних текстовых баннеров.
 */
export const PlayDeck: React.FC<PlayDeckProps> = ({
  gameState,
  playHintText,
  selectedPortalColor,
  onTogglePortalButton,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  const portalBorderFlash = useRef(new Animated.Value(0)).current;
  const prevHasPortalGunRef = useRef(gameState.hasPortalGun);

  useEffect(() => {
    const justPickedUp = !prevHasPortalGunRef.current && gameState.hasPortalGun;
    prevHasPortalGunRef.current = gameState.hasPortalGun;

    if (!justPickedUp) {
      if (!gameState.hasPortalGun) {
        portalBorderFlash.stopAnimation();
        portalBorderFlash.setValue(0);
      }
      return;
    }

    // Короткая 3-кратная вспышка рамок оранжевого и синего блоков при подборе Tunnel Gun
    portalBorderFlash.stopAnimation();
    portalBorderFlash.setValue(0);

    const makePulse = (endDuration: number) =>
      Animated.sequence([
        Animated.timing(portalBorderFlash, {
          toValue: 1,
          duration: 110,
          useNativeDriver: false,
        }),
        Animated.delay(85),
        Animated.timing(portalBorderFlash, {
          toValue: 0,
          duration: endDuration,
          useNativeDriver: false,
        }),
        Animated.delay(65),
      ]);

    const anim = Animated.sequence([
      makePulse(110),
      makePulse(110),
      makePulse(140),
    ]);
    anim.start();

    return () => {
      anim.stop();
    };
  }, [gameState.hasPortalGun, portalBorderFlash]);

  const orangeFlashBorderColor = useMemo(
    () =>
      portalBorderFlash.interpolate({
        inputRange: [0, 1],
        outputRange: [shellTheme.borderStrong, BOARD_COLORS.orangePortal],
      }),
    [portalBorderFlash, shellTheme.borderStrong],
  );

  const blueFlashBorderColor = useMemo(
    () =>
      portalBorderFlash.interpolate({
        inputRange: [0, 1],
        outputRange: [shellTheme.borderStrong, BOARD_COLORS.bluePortal],
      }),
    [portalBorderFlash, shellTheme.borderStrong],
  );

  return (
    <View style={styles.bottomPlayDeck}>
      <Text
        numberOfLines={2}
        style={[
          styles.deckHintText,
          (gameState.lastEvent === 'EXIT_LOCKED_REPEATERS' ||
            gameState.lastEvent === 'EXIT_LOCKED_CHANNEL') &&
            styles.deckHintWarning,
        ]}
      >
        {playHintText}
      </Text>

      {gameState.hasPortalGun && (
        <View style={styles.portalButtonsRow}>
          <Animated.View
            style={[
              styles.portalBtnFrame,
              {
                borderColor:
                  selectedPortalColor === 'ORANGE'
                    ? shellTheme.borderStrong
                    : orangeFlashBorderColor,
                backgroundColor:
                  selectedPortalColor === 'ORANGE'
                    ? BOARD_COLORS.orangePortal
                    : shellTheme.surface,
              },
            ]}
          >
            <Pressable
              onPress={() => onTogglePortalButton('ORANGE')}
              style={styles.portalBtnInner}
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
                        ? BOARD_COLORS.orangePortal
                        : 'none'
                    }
                    fillOpacity={gameState.portals.orange ? 0.25 : 0}
                    stroke={
                      selectedPortalColor === 'ORANGE'
                        ? BOARD_COLORS.white
                        : BOARD_COLORS.orangePortal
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
                  {t.playDeck.orangePortalTitle}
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
                  ? t.playDeck.portalSelectedStatus
                  : gameState.portals.orange
                    ? t.playDeck.portalPlacedStatus(
                        gameState.portals.orange.x,
                        gameState.portals.orange.y,
                      )
                    : t.playDeck.portalNotPlacedStatus}
              </Text>
            </Pressable>
          </Animated.View>

          <Animated.View
            style={[
              styles.portalBtnFrame,
              {
                borderColor:
                  selectedPortalColor === 'BLUE'
                    ? shellTheme.borderStrong
                    : blueFlashBorderColor,
                backgroundColor:
                  selectedPortalColor === 'BLUE'
                    ? BOARD_COLORS.bluePortal
                    : shellTheme.surface,
              },
            ]}
          >
            <Pressable
              onPress={() => onTogglePortalButton('BLUE')}
              style={styles.portalBtnInner}
            >
              <View style={styles.portalBtnTopRow}>
                <Svg width={22} height={16} viewBox="0 0 22 16">
                  <Ellipse
                    cx={11}
                    cy={8}
                    rx={8.5}
                    ry={5}
                    fill={
                      gameState.portals.blue ? BOARD_COLORS.bluePortal : 'none'
                    }
                    fillOpacity={gameState.portals.blue ? 0.25 : 0}
                    stroke={
                      selectedPortalColor === 'BLUE'
                        ? BOARD_COLORS.white
                        : BOARD_COLORS.bluePortal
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
                  {t.playDeck.bluePortalTitle}
                </Text>
              </View>
              <Text
                style={[
                  styles.portalBtnStatus,
                  selectedPortalColor === 'BLUE' &&
                    styles.portalBtnTitleSelected,
                ]}
              >
                {selectedPortalColor === 'BLUE'
                  ? t.playDeck.portalSelectedStatus
                  : gameState.portals.blue
                    ? t.playDeck.portalPlacedStatus(
                        gameState.portals.blue.x,
                        gameState.portals.blue.y,
                      )
                    : t.playDeck.portalNotPlacedStatus}
              </Text>
            </Pressable>
          </Animated.View>
        </View>
      )}
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.72,
    },
    outcomeCard: {
      position: 'absolute',
      left: 14,
      right: 14,
      bottom: 12,
      backgroundColor: shell.surfaceElevated,
      borderWidth: 2.5,
      borderColor: shell.modalBorder,
      padding: 12,
      gap: 10,
    },
    outcomeVictoryBorder: {
      borderLeftWidth: 8,
      borderLeftColor: shell.successBadgeBg,
    },
    outcomeDefeatBorder: {
      borderLeftWidth: 8,
      borderLeftColor: shell.dangerBadgeBg,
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
      color: BOARD_COLORS.white,
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
    outcomeTitle: {
      flex: 1,
      fontSize: 13,
      fontWeight: '800',
      color: shell.textPrimary,
    },
    outcomeButtonsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
    },
    outcomeBtn: {
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    outcomeBtnPrimary: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    outcomeBtnText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.5,
    },
    outcomeBtnPrimaryText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.accentText,
      letterSpacing: 0.5,
    },
    outcomeLikeBtnActive: {
      borderColor: BOARD_COLORS.orangePortal,
    },
    outcomeLikeBtnTextActive: {
      color: shell.orangeAccent,
      fontWeight: '900',
    },
    outcomeReportBtn: {
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
    },
    outcomeReportBtnDisabled: {
      borderColor: shell.borderDisabled,
      backgroundColor: shell.surfaceDisabled,
    },
    outcomeReportBtnText: {
      fontSize: 11,
      fontWeight: '800',
      color: shell.dangerText,
      letterSpacing: 0.4,
    },
    outcomeReportBtnTextDisabled: {
      color: shell.textDisabled,
    },
    bottomPlayDeck: {
      paddingHorizontal: 14,
      paddingTop: 7,
      paddingBottom: 10,
      borderTopWidth: 2,
      borderTopColor: shell.borderStrong,
      backgroundColor: shell.bg,
      gap: 7,
    },
    deckHintText: {
      fontSize: 10,
      fontWeight: '700',
      color: shell.textSecondary,
      letterSpacing: 0.4,
      lineHeight: 14,
      textAlign: 'center',
    },
    deckHintWarning: {
      color: shell.dangerText,
      fontWeight: '900',
    },
    portalButtonsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    portalBtnFrame: {
      flex: 1,
      borderWidth: 2.5,
    },
    portalBtnInner: {
      paddingVertical: 9,
      paddingHorizontal: 10,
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
      color: shell.textPrimary,
      letterSpacing: 0.5,
    },
    portalBtnTitleSelected: {
      color: BOARD_COLORS.white,
    },
    portalBtnStatus: {
      fontSize: 10,
      fontWeight: '700',
      color: shell.textSecondary,
      letterSpacing: 0.3,
    },
  });
}
