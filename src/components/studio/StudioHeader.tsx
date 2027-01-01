import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  GameState,
  LevelData,
  SaveIndicatorState,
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
import { UiIconButton } from '../ui';
import {
  EditPencilIcon,
  GearIcon,
  HelpQuestionIcon,
  ImportBoxIcon,
  MenuBurgerIcon,
  PlayTriangleIcon,
  RestartPlayIcon,
  SaveCopyIcon,
  ShareBoxIcon,
  TileGridIcon,
  UndoStepIcon,
} from './StudioIcons';

/** Маркер карты из комьюнити в названии уровня шапки (вместо отдельного блока над полем). */
const COMMUNITY_TITLE_MARKER = '🌐';

/**
 * Единые размеры верхней полосы шапки между стартовым экраном и игровой студией:
 * гарантируют одинаковую высоту, отступы, рамку и ровную базовую линию всех контролов.
 */
export const APP_HEADER_METRICS = {
  minHeight: 46,
  paddingHorizontal: 10,
  paddingVertical: 7,
  borderBottomWidth: 2,
  controlHeight: CONTROL_HEIGHTS.iconSm,
  brandPaddingHorizontal: 8,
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
  readonly saveIndicator: SaveIndicatorState;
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
  readonly onOpenHowToPlay: () => void;
  readonly onUndo: () => void;
  readonly onRestart: () => void;
  readonly onOpenSettingsModal: () => void;
}

/**
 * Верхняя шапка студии Cablivery с компактными иконками единой толщины штриха:
 * - все экшены шапки и подшапки (`EDIT / PLAY`, уровни, импорт, экспорт, сохранение,
 *   отмена, рестарт, настройки уровня) выполнены без текстовых подписей с `aria-label` на `RU / EN`,
 *   поэтому панель гарантированно умещается на любом экране без обрезки;
 * - кнопка `CABLIVERY`, переключатель режимов и все иконка-кнопки выровнены по единой высоте `30px`;
 * - при ограниченном числе отмен в углу иконки `Undo` выводится только одно число остатка (`4`).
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
  onOpenHowToPlay,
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

  return (
    <>
      <View style={styles.topBar}>
        <View style={styles.brandAndModeRow}>
          <Pressable
            onPress={onOpenAppMenu}
            accessibilityRole="button"
            accessibilityLabel={t.header.brandMenuA11y}
            aria-label={t.header.brandMenuA11y}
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
              <Pressable
                onPress={() => onSwitchMode('EDIT')}
                accessibilityRole="button"
                accessibilityLabel={t.header.modeEditA11y}
                aria-label={t.header.modeEditA11y}
                accessibilityState={{ selected: mode === 'EDIT' }}
                style={({ pressed }) => [
                  styles.modeSegment,
                  mode === 'EDIT' && styles.modeSegmentActive,
                  pressed && styles.btnPressed,
                ]}
              >
                <EditPencilIcon
                  color={
                    mode === 'EDIT'
                      ? shellTheme.accentText
                      : shellTheme.textPrimary
                  }
                  size={14}
                />
              </Pressable>
              <Pressable
                onPress={() => onSwitchMode('PLAY')}
                accessibilityRole="button"
                accessibilityLabel={t.header.modePlayA11y}
                aria-label={t.header.modePlayA11y}
                accessibilityState={{ selected: mode === 'PLAY' }}
                style={({ pressed }) => [
                  styles.modeSegment,
                  mode === 'PLAY' && styles.modeSegmentActive,
                  pressed && styles.btnPressed,
                ]}
              >
                <PlayTriangleIcon
                  color={
                    mode === 'PLAY'
                      ? shellTheme.accentText
                      : shellTheme.textPrimary
                  }
                  size={14}
                />
              </Pressable>
            </View>
          )}
        </View>

        {isCampaignLevel ? (
          <View style={styles.topActions}>
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onOpenCampaignStages}
              accessibilityLabel={t.header.campaignStagesShort}
              icon={<TileGridIcon color={shellTheme.textPrimary} size={14} />}
            />
          </View>
        ) : isCommunityUnsaved ? (
          <View style={styles.topActions}>
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onSaveCommunityCopy}
              accessibilityLabel={t.header.saveCommunityShort}
              icon={<SaveCopyIcon color={shellTheme.textPrimary} size={14} />}
            />
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onOpenLevelsModal}
              accessibilityLabel={t.header.levels}
              icon={<TileGridIcon color={shellTheme.textPrimary} size={14} />}
            />
          </View>
        ) : (
          <View style={styles.topActions}>
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onOpenLevelsModal}
              accessibilityLabel={t.header.levels}
              icon={<TileGridIcon color={shellTheme.textPrimary} size={14} />}
            />
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onOpenImportModal}
              accessibilityLabel={t.header.import}
              icon={<ImportBoxIcon color={shellTheme.textPrimary} size={14} />}
            />
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onShareLevel}
              accessibilityLabel={t.header.share}
              icon={<ShareBoxIcon color={shellTheme.textPrimary} size={14} />}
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
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onOpenHowToPlay}
              accessibilityLabel={t.header.howToPlayA11y}
              icon={
                <HelpQuestionIcon color={shellTheme.textPrimary} size={15} />
              }
            />
            <UiIconButton
              size="sm"
              variant="secondary"
              disabled={!canUndo}
              onPress={onUndo}
              accessibilityLabel={t.header.undoA11y(remainingUndos)}
              icon={
                <UndoStepIcon
                  color={
                    canUndo ? shellTheme.textPrimary : shellTheme.textDisabled
                  }
                  size={15}
                />
              }
              badge={
                remainingUndos !== null ? (
                  <View
                    style={[
                      styles.undoCornerBadge,
                      undoExhausted && styles.undoCornerBadgeExhausted,
                    ]}
                  >
                    <Text
                      style={[
                        styles.undoCornerBadgeText,
                        undoExhausted && styles.undoCornerBadgeTextExhausted,
                      ]}
                    >
                      {remainingUndos}
                    </Text>
                  </View>
                ) : null
              }
            />
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onRestart}
              accessibilityLabel={t.header.restartA11y}
              icon={
                <RestartPlayIcon color={shellTheme.textPrimary} size={15} />
              }
            />
          </View>
        ) : (
          <View style={styles.editSubActions}>
            <UiIconButton
              size="sm"
              variant="secondary"
              onPress={onOpenSettingsModal}
              accessibilityLabel={t.header.levelParamsA11y}
              icon={<GearIcon color={shellTheme.textPrimary} size={15} />}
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
      gap: GAP.sm,
    },
    brandAndModeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.sm,
    },
    brandBadge: {
      height: APP_HEADER_METRICS.controlHeight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: GAP.tight + 1,
      paddingHorizontal: APP_HEADER_METRICS.brandPaddingHorizontal,
      backgroundColor: shell.brandBadgeBg,
      borderWidth: BORDERS.strong,
      borderColor: shell.brandBadgeBorder,
    },
    brandBadgeText: {
      fontSize: APP_HEADER_METRICS.brandFontSize,
      fontWeight: '900',
      letterSpacing: APP_HEADER_METRICS.brandLetterSpacing,
      color: shell.brandBadgeText,
      includeFontPadding: false,
    },
    modeSwitch: {
      height: APP_HEADER_METRICS.controlHeight,
      flexDirection: 'row',
      alignItems: 'stretch',
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    modeSegment: {
      width: APP_HEADER_METRICS.controlHeight,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: shell.surface,
    },
    modeSegmentActive: {
      backgroundColor: shell.accentFill,
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.sm,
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
      minWidth: 0,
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
      gap: GAP.md,
    },
    editSubActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.sm,
    },
    undoCornerBadge: {
      minWidth: 14,
      height: 14,
      paddingHorizontal: 3,
      backgroundColor: shell.accentFill,
      borderWidth: 1,
      borderColor: shell.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    undoCornerBadgeExhausted: {
      backgroundColor: shell.surfaceDisabled,
      borderColor: shell.borderDisabled,
    },
    undoCornerBadgeText: {
      fontSize: 8.5,
      fontWeight: '900',
      lineHeight: 10,
      color: shell.accentText,
      includeFontPadding: false,
    },
    undoCornerBadgeTextExhausted: {
      color: shell.textDisabled,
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
