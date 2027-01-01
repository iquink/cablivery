import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';
import { GameState, PortalColor } from '../../types/game';
import {
  BOARD_COLORS,
  BORDERS,
  GAP,
  ShellTheme,
  SPACING,
  TYPOGRAPHY,
} from '../../theme';
import { canUndoGame, getRemainingUndos } from '../../core';
import { useAppPreferences } from '../../i18n';
import { UiBadge, UiButton, UiCard } from '../ui';
import { HeartIcon, RestartPlayIcon, UndoStepIcon } from './StudioIcons';

export interface OutcomeCardProps {
  readonly gameState: GameState;
  readonly isCampaignLevel: boolean;
  readonly hasNextCampaignStage: boolean;
  readonly isCommunityLevel: boolean;
  readonly isCommunityUnsaved: boolean;
  readonly communityLikesCount: number;
  readonly isCommunityLiked: boolean;
  readonly isVotingCommunity: boolean;
  readonly onUndo: () => void;
  readonly onRestart: () => void;
  readonly onNextCampaignStage: () => void;
  readonly onOpenCampaignStages: () => void;
  readonly onEdit: () => void;
  readonly onSaveCommunityCopy: () => void;
  readonly onLikeCommunityLevel: () => void;
}

/**
 * Карточка завершения раунда (`VICTORY` / `DEFEAT`) поверх нижней кромки изометрической сцены.
 * На уровне из комьюнити в окне победы отображает кнопку «Лайк» (со счётчиком и защитой от повтора)
 * и кнопку «Сохранить» вместо `Edit` до сохранения копии в локальную библиотеку.
 */
export const OutcomeCard: React.FC<OutcomeCardProps> = ({
  gameState,
  isCampaignLevel,
  hasNextCampaignStage,
  isCommunityLevel,
  isCommunityUnsaved,
  communityLikesCount,
  isCommunityLiked,
  isVotingCommunity,
  onUndo,
  onRestart,
  onNextCampaignStage,
  onOpenCampaignStages,
  onEdit,
  onSaveCommunityCopy,
  onLikeCommunityLevel,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const isVictory = gameState.status === 'VICTORY';
  const canUndo = canUndoGame(gameState);
  const remainingUndos = getRemainingUndos(gameState);
  const outcomeUndoLabel =
    remainingUndos === null
      ? t.playDeck.undoBtn
      : t.playDeck.undoBtnWithRemaining(remainingUndos);
  const restartIsPrimary =
    (isVictory && !(isCampaignLevel && hasNextCampaignStage)) ||
    (!isVictory && !canUndo);

  return (
    <UiCard
      elevated="card"
      accentTone={isVictory ? 'success' : 'danger'}
      padding={SPACING.lg}
      style={[
        styles.outcomeCard,
        isVictory ? styles.outcomeVictoryBorder : styles.outcomeDefeatBorder,
      ]}
    >
      <View style={styles.outcomeHeaderRow}>
        <UiBadge
          label={isVictory ? t.playDeck.victoryTag : t.playDeck.defeatTag}
          tone={isVictory ? 'success' : 'danger'}
        />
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
          <UiButton
            flex
            size="md"
            variant="primary"
            disabled={!canUndo}
            onPress={onUndo}
            label={outcomeUndoLabel}
            iconLeft={
              <UndoStepIcon
                color={
                  canUndo ? shellTheme.accentText : shellTheme.textDisabled
                }
                size={14}
              />
            }
          />
        )}

        {isVictory && isCampaignLevel && hasNextCampaignStage && (
          <UiButton
            flex
            size="md"
            variant="primary"
            onPress={onNextCampaignStage}
            label={t.playDeck.nextLevelBtn}
          />
        )}

        {isVictory && isCommunityLevel && (
          <UiButton
            flex
            size="md"
            variant="secondary"
            disabled={isCommunityLiked || isVotingCommunity}
            onPress={onLikeCommunityLevel}
            label={t.playDeck.likeBtn(communityLikesCount, isCommunityLiked)}
            iconLeft={
              <HeartIcon
                filled={isCommunityLiked}
                color={
                  isCommunityLiked
                    ? BOARD_COLORS.orangePortal
                    : shellTheme.textPrimary
                }
                size={13}
              />
            }
            style={isCommunityLiked ? styles.outcomeLikeBtnActive : undefined}
            textStyle={
              isCommunityLiked ? styles.outcomeLikeBtnTextActive : undefined
            }
          />
        )}

        <UiButton
          flex
          size="md"
          variant={restartIsPrimary ? 'primary' : 'secondary'}
          onPress={onRestart}
          label={t.playDeck.restartBtn}
          iconLeft={
            <RestartPlayIcon
              color={
                restartIsPrimary
                  ? shellTheme.accentText
                  : shellTheme.textPrimary
              }
              size={14}
            />
          }
        />

        {isCampaignLevel ? (
          <UiButton
            flex
            size="md"
            variant="secondary"
            onPress={onOpenCampaignStages}
            label={t.playDeck.campaignStagesBtn}
          />
        ) : isCommunityUnsaved ? (
          <UiButton
            flex
            size="md"
            variant="secondary"
            onPress={onSaveCommunityCopy}
            label={t.playDeck.saveBtn}
          />
        ) : (
          <UiButton
            flex
            size="md"
            variant="secondary"
            onPress={onEdit}
            label={t.playDeck.editBtn}
          />
        )}
      </View>
    </UiCard>
  );
};

export interface PlayDeckProps {
  readonly gameState: GameState;
  readonly selectedPortalColor: PortalColor | null;
  readonly selectedHackRemote: boolean;
  readonly onTogglePortalButton: (color: PortalColor) => void;
  readonly onToggleHackRemote: () => void;
}

/**
 * Нижняя командная дека режима `PLAY`:
 * отображает панель прицеливания порталами (`Tunnel Gun`) и/или кнопку одноразового радиопульта взлома
 * после их подбора. Без подобранных устройств не занимает высоту, оставляя игровое поле чистым.
 */
export const PlayDeck: React.FC<PlayDeckProps> = ({
  gameState,
  selectedPortalColor,
  selectedHackRemote,
  onTogglePortalButton,
  onToggleHackRemote,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  if (!gameState.hasPortalGun && !gameState.hasHackRemote) {
    return null;
  }

  return (
    <View style={styles.bottomPlayDeck}>
      {gameState.hasPortalGun && (
        <View style={styles.portalButtonsRow}>
          <View
            style={[
              styles.portalBtnFrame,
              {
                borderColor: shellTheme.borderStrong,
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
          </View>

          <View
            style={[
              styles.portalBtnFrame,
              {
                borderColor: shellTheme.borderStrong,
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
          </View>
        </View>
      )}

      {gameState.hasHackRemote && (
        <View style={styles.portalButtonsRow}>
          <View
            style={[
              styles.portalBtnFrame,
              {
                borderColor: selectedHackRemote
                  ? BOARD_COLORS.hunterPathLine
                  : shellTheme.borderStrong,
                backgroundColor: selectedHackRemote
                  ? BOARD_COLORS.hunterPathLine
                  : shellTheme.surface,
              },
            ]}
          >
            <Pressable
              onPress={onToggleHackRemote}
              style={styles.portalBtnInner}
            >
              <View style={styles.portalBtnTopRow}>
                <Svg width={20} height={18} viewBox="0 0 18 18">
                  <Line
                    x1={11.5}
                    y1={7.5}
                    x2={11.5}
                    y2={3.5}
                    stroke={
                      selectedHackRemote
                        ? BOARD_COLORS.white
                        : shellTheme.textPrimary
                    }
                    strokeWidth={1.7}
                    strokeLinecap="round"
                  />
                  <Path
                    d="M 8.2 3.8 Q 11.5 1.1 14.8 3.8"
                    fill="none"
                    stroke={
                      selectedHackRemote
                        ? BOARD_COLORS.white
                        : BOARD_COLORS.hunterPathLine
                    }
                    strokeWidth={1.5}
                    strokeLinecap="round"
                  />
                  <Rect
                    x={3.5}
                    y={7}
                    width={11}
                    height={8.5}
                    rx={1.5}
                    fill="none"
                    stroke={
                      selectedHackRemote
                        ? BOARD_COLORS.white
                        : shellTheme.textPrimary
                    }
                    strokeWidth={1.6}
                  />
                  <Circle
                    cx={7.6}
                    cy={11.2}
                    r={2.2}
                    fill={
                      selectedHackRemote
                        ? BOARD_COLORS.white
                        : BOARD_COLORS.hunterPathLine
                    }
                  />
                </Svg>
                <Text
                  style={[
                    styles.portalBtnTitle,
                    selectedHackRemote && styles.portalBtnTitleSelected,
                  ]}
                >
                  {t.playDeck.hackRemoteTitle}
                </Text>
              </View>
              <Text
                style={[
                  styles.portalBtnStatus,
                  selectedHackRemote && styles.portalBtnTitleSelected,
                ]}
              >
                {selectedHackRemote
                  ? t.playDeck.hackRemoteAimStatus(gameState.monsters.length)
                  : t.playDeck.hackRemoteReadyStatus}
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    outcomeCard: {
      position: 'absolute',
      left: SPACING.xl,
      right: SPACING.xl,
      bottom: SPACING.lg,
      backgroundColor: shell.surfaceElevated,
      borderWidth: 2.5,
      borderColor: shell.modalBorder,
      gap: GAP.lg,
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
      gap: GAP.md,
    },
    outcomeTitle: {
      flex: 1,
      ...TYPOGRAPHY.body,
      fontWeight: '800',
      color: shell.textPrimary,
    },
    outcomeButtonsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: GAP.sm + 1,
    },
    outcomeLikeBtnActive: {
      borderColor: BOARD_COLORS.orangePortal,
    },
    outcomeLikeBtnTextActive: {
      color: shell.orangeAccent,
      fontWeight: '900',
    },
    bottomPlayDeck: {
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.sm + 1,
      paddingBottom: SPACING.base,
      borderTopWidth: BORDERS.strong,
      borderTopColor: shell.borderStrong,
      backgroundColor: shell.bg,
      gap: GAP.sm + 1,
    },
    portalButtonsRow: {
      flexDirection: 'row',
      gap: GAP.lg,
    },
    portalBtnFrame: {
      flex: 1,
      borderWidth: 2.5,
    },
    portalBtnInner: {
      paddingVertical: SPACING.md + 1,
      paddingHorizontal: SPACING.base,
      gap: GAP.xxs,
    },
    portalBtnTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.sm,
    },
    portalBtnTitle: {
      flex: 1,
      ...TYPOGRAPHY.buttonMd,
      color: shell.textPrimary,
    },
    portalBtnTitleSelected: {
      color: BOARD_COLORS.white,
    },
    portalBtnStatus: {
      ...TYPOGRAPHY.caption,
      color: shell.textSecondary,
    },
  });
}
