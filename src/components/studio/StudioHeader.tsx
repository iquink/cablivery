import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  GameState,
  LevelData,
  SignalChannel,
  StudioMode,
} from '../../types/game';
import {
  BORDERS,
  CHANNEL_COLORS,
  CONTROL_HEIGHTS,
  GAP,
  INTERACTION,
  ShellTheme,
  SPACING,
  TYPOGRAPHY,
} from '../../theme';
import { canUndoGame, getRemainingUndos, isUndoLimitExhausted } from '../../core';
import { useAppPreferences } from '../../i18n';
import { UiButton, UiChip, UiIconButton } from '../ui';
import {
  FolderListIcon,
  GearIcon,
  MenuBurgerIcon,
} from './StudioIcons';

/** Маркер карты из комьюнити в названии уровня шапки (вместо отдельного блока над полем). */
const COMMUNITY_TITLE_MARKER = '🌐';

/**
 * Единые размеры верхней полосы шапки между стартовым экраном и игровой студией:
 * гарантируют одинаковую высоту, отступы, рамку и масштаб бейджа бренда без рывков при переходе.
 */
export const APP_HEADER_METRICS = {
  minHeight: 46,
  paddingHorizontal: 10,
  paddingVertical: 7,
  borderBottomWidth: 2,
  brandPaddingVertical: 5,
  brandPaddingHorizontal: 7,
  brandFontSize: 10,
  brandLetterSpacing: 0.7,
} as const;

export interface StudioHeaderProps {
  readonly mode: StudioMode;
  readonly currentTitle: string;
  readonly editorLevel: LevelData;
  readonly gameState: GameState;
  readonly totalRepeaters: number;
  readonly connectedRepeaters: number;
  readonly hardcoreLimitActive: boolean;
  readonly isAtCableLimit: boolean;
  readonly activePlayChannels: Readonly<Record<SignalChannel, boolean>>;
  readonly saveIndicator: 'IDLE' | 'SAVING' | 'SAVED';
  readonly bannerMessage: string | null;
  readonly isCampaignLevel: boolean;
  readonly isCommunityLevel: boolean;
  readonly isCommunityUnsaved: boolean;
  readonly onOpenAppMenu: () => void;
  readonly onSwitchMode: (mode: StudioMode) => void;
  readonly onOpenCampaignStages: () => void;
  readonly onSaveCommunityCopy: () => void;
  readonly onOpenLevelsModal: () => void;
  readonly onOpenImportModal: () => void;
  readonly onShareLevel: () => void;
  readonly onUndo: () => void;
  readonly onRestart: () => void;
  readonly onOpenSettingsModal: () => void;
}

/**
 * Верхняя шапка студии Cablivery:
 * - в режиме кампании оставляет только меню `☰ CABLIVERY` и кнопку `ЭТАПЫ / STAGES`;
 * - при игре в уровень из комьюнити оставляет только `☰ CABLIVERY`, «Сохранить» и «Уровни»
 *   (без кнопок «Игра», «Импорт» и «Экспорт»);
 * - в редакторе/локальной библиотеке показывает переключатель `EDIT / PLAY`, «Уровни», «Импорт», «Экспорт»
 *   и строку телеметрии.
 */
export const StudioHeader: React.FC<StudioHeaderProps> = ({
  mode,
  currentTitle,
  editorLevel,
  gameState,
  totalRepeaters,
  connectedRepeaters,
  hardcoreLimitActive,
  isAtCableLimit,
  activePlayChannels,
  saveIndicator,
  bannerMessage,
  isCampaignLevel,
  isCommunityLevel,
  isCommunityUnsaved,
  onOpenAppMenu,
  onSwitchMode,
  onOpenCampaignStages,
  onSaveCommunityCopy,
  onOpenLevelsModal,
  onOpenImportModal,
  onShareLevel,
  onUndo,
  onRestart,
  onOpenSettingsModal,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  // В режиме PLAY отображается реальный (обрезанный) размер игровой копии,
  // а в режиме EDIT — рабочая сетка конструктора.
  const gridWidth = mode === 'PLAY' ? gameState.width : editorLevel.width;
  const gridHeight = mode === 'PLAY' ? gameState.height : editorLevel.height;
  const canUndo = canUndoGame(gameState);
  const remainingUndos = getRemainingUndos(gameState);
  const undoExhausted = isUndoLimitExhausted(gameState);
  const undoButtonLabel =
    remainingUndos === null
      ? t.header.undoWithCount(gameState.history.length)
      : t.header.undoWithRemaining(remainingUndos, gameState.maxUndos);

  return (
    <>
      <View style={styles.topBar}>
        <View style={styles.brandAndModeRow}>
          <Pressable
            onPress={onOpenAppMenu}
            accessibilityRole="button"
            accessibilityLabel={t.header.brandMenuA11y}
            style={({ pressed }) => [
              styles.brandBadge,
              pressed && styles.btnPressed,
            ]}
          >
            <MenuBurgerIcon color={shellTheme.brandBadgeText} size={11} />
            <Text style={styles.brandBadgeText}>CABLIVERY</Text>
          </Pressable>

          {!isCampaignLevel && !isCommunityUnsaved && (
            <View style={styles.modeSwitch}>
              <UiChip
                size="sm"
                label={t.header.modeEdit}
                active={mode === 'EDIT'}
                onPress={() => onSwitchMode('EDIT')}
                style={styles.modeChip}
              />
              <UiChip
                size="sm"
                label={t.header.modePlay}
                active={mode === 'PLAY'}
                onPress={() => onSwitchMode('PLAY')}
                style={styles.modeChip}
              />
            </View>
          )}
        </View>

        {isCampaignLevel ? (
          <View style={styles.topActions}>
            <UiButton
              size="sm"
              variant="secondary"
              onPress={onOpenCampaignStages}
              label={t.header.campaignStagesShort}
              iconLeft={
                <FolderListIcon color={shellTheme.textPrimary} size={13} />
              }
              style={styles.headerActionBtn}
              textStyle={styles.headerActionText}
            />
          </View>
        ) : isCommunityUnsaved ? (
          <View style={styles.topActions}>
            <UiButton
              size="sm"
              variant="primary"
              onPress={onSaveCommunityCopy}
              label={t.header.saveCommunityShort}
              style={styles.headerActionBtn}
              textStyle={styles.headerActionText}
            />
            <UiButton
              size="sm"
              variant="secondary"
              onPress={onOpenLevelsModal}
              label={t.header.levels}
              iconLeft={
                <FolderListIcon color={shellTheme.textPrimary} size={13} />
              }
              style={styles.headerActionBtn}
              textStyle={styles.headerActionText}
            />
          </View>
        ) : (
          <View style={styles.topActions}>
            <UiButton
              size="sm"
              variant="secondary"
              onPress={onOpenLevelsModal}
              label={t.header.levels}
              iconLeft={
                <FolderListIcon color={shellTheme.textPrimary} size={13} />
              }
              style={styles.headerActionBtn}
              textStyle={styles.headerActionText}
            />
            <UiButton
              size="sm"
              variant="secondary"
              onPress={onOpenImportModal}
              label={t.header.import}
              style={styles.headerActionBtn}
              textStyle={styles.headerActionText}
            />
            <UiButton
              size="sm"
              variant="primary"
              onPress={onShareLevel}
              label={t.header.share}
              style={styles.headerActionBtn}
              textStyle={styles.headerActionText}
            />
          </View>
        )}
      </View>

      <View style={styles.subHeader}>
        <View style={styles.levelMetaBlock}>
          <Text numberOfLines={1} style={styles.levelTitleText}>
            {isCommunityLevel ? `${COMMUNITY_TITLE_MARKER} ` : ''}
            {currentTitle}
          </Text>

          {mode === 'PLAY' ? (
            <View style={styles.metricsRow}>
              <Text style={styles.levelSubMetaText}>
                {gridWidth}×{gridHeight} · {t.header.turn(gameState.turnCount)}
              </Text>
              <Text
                style={[
                  styles.cableMeterText,
                  isAtCableLimit && styles.cableMeterLimitReached,
                ]}
              >
                {' · '}
                {t.header.cableMeter(
                  gameState.cableLength,
                  hardcoreLimitActive ? gameState.maxCableLength : null,
                )}
              </Text>
              {totalRepeaters > 0 && (
                <Text
                  style={[
                    styles.repeaterMeterText,
                    connectedRepeaters === totalRepeaters &&
                      styles.repeaterMeterComplete,
                  ]}
                >
                  {' · '}
                  {t.header.nodesMeter(connectedRepeaters, totalRepeaters)}
                </Text>
              )}
              {gameState.exitChannel && (
                <Text
                  style={[
                    styles.repeaterMeterText,
                    {
                      color: activePlayChannels[gameState.exitChannel]
                        ? shellTheme.successText
                        : CHANNEL_COLORS[gameState.exitChannel],
                    },
                  ]}
                >
                  {' · '}
                  {t.header.exitStatus(
                    gameState.exitChannel,
                    activePlayChannels[gameState.exitChannel],
                  )}
                </Text>
              )}
            </View>
          ) : (
            <Text style={styles.levelSubMetaText}>
              {gridWidth}×{gridHeight}
              {editorLevel.repeaters.length > 0
                ? ` · ${t.header.editNodes(editorLevel.repeaters.length)}`
                : ''}
              {editorLevel.pressurePlates.length > 0
                ? ` · ${t.header.editButtons(editorLevel.pressurePlates.length)}`
                : ''}
              {editorLevel.exitChannel
                ? ` · ${t.header.editExitChannel(editorLevel.exitChannel)}`
                : ''}
              {editorLevel.portalGunPos ? ` · ${t.header.editPortalGun}` : ''}
              {editorLevel.hardcoreMode && editorLevel.maxCableLength
                ? ` · ${t.header.editBudget(editorLevel.maxCableLength)}`
                : ''}
              {!editorLevel.unlimitedUndos
                ? ` · ${t.header.editUndoLimit(editorLevel.maxUndos)}`
                : ''}
              {` · ${saveIndicator === 'SAVING' ? t.header.saving : t.header.autosaved}`}
            </Text>
          )}
        </View>

        {mode === 'PLAY' ? (
          <View style={styles.playQuickRow}>
            <UiButton
              size="sm"
              variant={undoExhausted ? 'danger' : 'secondary'}
              disabled={!canUndo}
              onPress={onUndo}
              label={undoButtonLabel}
              style={undoExhausted ? styles.undoExhaustedBtn : undefined}
              textStyle={undoExhausted ? styles.undoExhaustedText : undefined}
            />
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onRestart}
              accessibilityLabel={t.playDeck.restartBtn}
              icon={<Text style={styles.restartGlyph}>↻</Text>}
            />
          </View>
        ) : (
          <View style={styles.editSubActions}>
            <UiButton
              size="sm"
              variant="secondary"
              onPress={onOpenSettingsModal}
              label={t.header.levelParamsBtn}
              iconLeft={<GearIcon color={shellTheme.textPrimary} size={14} />}
            />
          </View>
        )}
      </View>

      {/*
        Тост рисуется поверх поля: контейнер нулевой высоты не участвует в раскладке,
        поэтому появление/скрытие сообщения не сдвигает игровое поле.
      */}
      <View pointerEvents="none" style={styles.toastAnchor}>
        {bannerMessage && (
          <View style={styles.toastBanner}>
            <Text style={styles.toastBannerText}>{bannerMessage}</Text>
          </View>
        )}
      </View>
    </>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    topBar: {
      minHeight: APP_HEADER_METRICS.minHeight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: APP_HEADER_METRICS.paddingHorizontal,
      paddingVertical: APP_HEADER_METRICS.paddingVertical,
      borderBottomWidth: APP_HEADER_METRICS.borderBottomWidth,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.bg,
      gap: 5,
    },
    brandAndModeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    brandBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: APP_HEADER_METRICS.brandPaddingVertical,
      paddingHorizontal: APP_HEADER_METRICS.brandPaddingHorizontal,
      backgroundColor: shell.brandBadgeBg,
      borderWidth: 2,
      borderColor: shell.brandBadgeBorder,
    },
    brandBadgeText: {
      fontSize: APP_HEADER_METRICS.brandFontSize,
      fontWeight: '900',
      letterSpacing: APP_HEADER_METRICS.brandLetterSpacing,
      color: shell.brandBadgeText,
    },
    modeSwitch: {
      flexDirection: 'row',
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    modeChip: {
      borderWidth: 0,
      minHeight: CONTROL_HEIGHTS.chipSm - 2,
      paddingHorizontal: SPACING.md,
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.tight,
    },
    headerActionBtn: {
      paddingHorizontal: SPACING.sm + 1,
    },
    headerActionText: {
      textTransform: 'uppercase',
    },
    btnPressed: {
      opacity: INTERACTION.pressedOpacity,
    },
    subHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.sm + 1,
      borderBottomWidth: BORDERS.hairline,
      borderBottomColor: shell.border,
      backgroundColor: shell.bg,
      gap: GAP.sm,
    },
    levelMetaBlock: {
      flex: 1,
    },
    levelTitleText: {
      ...TYPOGRAPHY.cardTitle,
      color: shell.textPrimary,
    },
    metricsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      marginTop: 1,
    },
    levelSubMetaText: {
      ...TYPOGRAPHY.caption,
      color: shell.textSecondary,
    },
    cableMeterText: {
      ...TYPOGRAPHY.caption,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    cableMeterLimitReached: {
      color: shell.dangerText,
    },
    repeaterMeterText: {
      ...TYPOGRAPHY.caption,
      fontWeight: '900',
      color: shell.orangeAccent,
    },
    repeaterMeterComplete: {
      color: shell.successText,
    },
    playQuickRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.sm,
    },
    editSubActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.sm,
    },
    undoExhaustedBtn: {
      borderColor: shell.dangerText,
    },
    undoExhaustedText: {
      color: shell.dangerText,
    },
    restartGlyph: {
      ...TYPOGRAPHY.buttonMd,
      color: shell.textPrimary,
    },
    toastAnchor: {
      height: 0,
      zIndex: 10,
      elevation: 10,
      overflow: 'visible',
    },
    toastBanner: {
      position: 'absolute',
      top: 8,
      left: 14,
      right: 14,
      paddingVertical: 7,
      paddingHorizontal: 12,
      backgroundColor: shell.bannerBg,
      borderWidth: 2,
      borderColor: shell.borderStrong,
    },
    toastBannerText: {
      color: shell.bannerText,
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.4,
      textAlign: 'center',
    },
  });
}
