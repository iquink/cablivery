import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  GameState,
  LevelData,
  SignalChannel,
  StudioMode,
} from '../../types/game';
import { CHANNEL_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import {
  BrokenFlagIcon,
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
  readonly showReportBrokenBtn: boolean;
  readonly isBrokenReported: boolean;
  readonly onOpenAppMenu: () => void;
  readonly onSwitchMode: (mode: StudioMode) => void;
  readonly onOpenCampaignStages: () => void;
  readonly onSaveCommunityCopy: () => void;
  readonly onOpenLevelsModal: () => void;
  readonly onOpenImportModal: () => void;
  readonly onShareLevel: () => void;
  readonly onUndo: () => void;
  readonly onRestart: () => void;
  readonly onRequestReportBroken: () => void;
  readonly onOpenSettingsModal: () => void;
}

/**
 * Верхняя шапка студии Cablivery:
 * - в режиме кампании оставляет только меню `☰ CABLIVERY` и кнопку этапов `ЭТАПЫ / STAGES`
 *   (без кнопок мастерской `PLAY`, `LEVELS`, `IMPORT`, `SHARE`);
 * - в редакторе/мастерской и комьюнити показывает переключатель режимов (`EDIT`/`SAVE` + `PLAY`),
 *   быстрые действия (`Уровни`, `Импорт`, `Экспорт`) и строку телеметрии.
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
  showReportBrokenBtn,
  isBrokenReported,
  onOpenAppMenu,
  onSwitchMode,
  onOpenCampaignStages,
  onSaveCommunityCopy,
  onOpenLevelsModal,
  onOpenImportModal,
  onShareLevel,
  onUndo,
  onRestart,
  onRequestReportBroken,
  onOpenSettingsModal,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  // В режиме PLAY отображается реальный (обрезанный) размер игровой копии,
  // а в режиме EDIT — рабочая сетка конструктора.
  const gridWidth = mode === 'PLAY' ? gameState.width : editorLevel.width;
  const gridHeight = mode === 'PLAY' ? gameState.height : editorLevel.height;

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

          {!isCampaignLevel && (
            <View style={styles.modeSwitch}>
              {isCommunityUnsaved ? (
                <Pressable
                  onPress={onSaveCommunityCopy}
                  style={({ pressed }) => [
                    styles.modeBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.modeBtnText}>
                    {t.header.saveCommunityShort}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => onSwitchMode('EDIT')}
                  style={[
                    styles.modeBtn,
                    mode === 'EDIT' && styles.modeBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeBtnText,
                      mode === 'EDIT' && styles.modeBtnTextActive,
                    ]}
                  >
                    {t.header.modeEdit}
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => onSwitchMode('PLAY')}
                style={[styles.modeBtn, mode === 'PLAY' && styles.modeBtnActive]}
              >
                <Text
                  style={[
                    styles.modeBtnText,
                    mode === 'PLAY' && styles.modeBtnTextActive,
                  ]}
                >
                  {t.header.modePlay}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {isCampaignLevel ? (
          <View style={styles.topActions}>
            <Pressable
              onPress={onOpenCampaignStages}
              style={({ pressed }) => [
                styles.headerBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <FolderListIcon color={shellTheme.textPrimary} size={13} />
              <Text style={styles.headerBtnText}>
                {t.header.campaignStagesShort}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.topActions}>
            <Pressable
              onPress={onOpenLevelsModal}
              style={({ pressed }) => [
                styles.headerBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <FolderListIcon color={shellTheme.textPrimary} size={13} />
              <Text style={styles.headerBtnText}>{t.header.levels}</Text>
            </Pressable>

            <Pressable
              onPress={onOpenImportModal}
              style={({ pressed }) => [
                styles.headerBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.headerBtnText}>{t.header.import}</Text>
            </Pressable>

            <Pressable
              onPress={onShareLevel}
              style={({ pressed }) => [
                styles.headerBtn,
                styles.headerBtnAccent,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.headerBtnAccentText}>{t.header.share}</Text>
            </Pressable>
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
              {` · ${saveIndicator === 'SAVING' ? t.header.saving : t.header.autosaved}`}
            </Text>
          )}
        </View>

        {mode === 'PLAY' ? (
          <View style={styles.playQuickRow}>
            <Pressable
              disabled={gameState.history.length === 0}
              onPress={onUndo}
              style={({ pressed }) => [
                styles.smallActionBtn,
                gameState.history.length === 0 && styles.smallActionBtnDisabled,
                pressed && gameState.history.length > 0 && styles.btnPressed,
              ]}
            >
              <Text
                style={[
                  styles.smallActionText,
                  gameState.history.length === 0 &&
                    styles.smallActionTextDisabled,
                ]}
              >
                {t.header.undoWithCount(gameState.history.length)}
              </Text>
            </Pressable>

            <Pressable
              onPress={onRestart}
              style={({ pressed }) => [
                styles.smallActionBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.smallActionText}>↻</Text>
            </Pressable>

            {showReportBrokenBtn && (
              <Pressable
                disabled={isBrokenReported}
                onPress={onRequestReportBroken}
                style={({ pressed }) => [
                  styles.reportBrokenBtn,
                  isBrokenReported && styles.smallActionBtnDisabled,
                  pressed && !isBrokenReported && styles.btnPressed,
                ]}
              >
                <BrokenFlagIcon
                  color={
                    isBrokenReported
                      ? shellTheme.textDisabled
                      : shellTheme.dangerText
                  }
                  size={11}
                />
                <Text
                  style={[
                    styles.reportBrokenText,
                    isBrokenReported && styles.smallActionTextDisabled,
                  ]}
                >
                  {t.header.reportBrokenShort(isBrokenReported)}
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.editSubActions}>
            <Pressable
              onPress={onOpenSettingsModal}
              style={({ pressed }) => [
                styles.gearBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <GearIcon color={shellTheme.textPrimary} size={14} />
              <Text style={styles.smallActionText}>
                {t.header.levelParamsBtn}
              </Text>
            </Pressable>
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
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    modeBtn: {
      paddingVertical: 5,
      paddingHorizontal: 8,
      backgroundColor: shell.surface,
    },
    modeBtnActive: {
      backgroundColor: shell.accentFill,
    },
    modeBtnText: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.5,
      color: shell.textPrimary,
    },
    modeBtnTextActive: {
      color: shell.accentText,
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    headerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingVertical: 5,
      paddingHorizontal: 6,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    headerBtnAccent: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    headerBtnText: {
      fontSize: 9.5,
      fontWeight: '800',
      letterSpacing: 0.3,
      color: shell.textPrimary,
      textTransform: 'uppercase',
    },
    headerBtnAccentText: {
      fontSize: 9.5,
      fontWeight: '800',
      letterSpacing: 0.3,
      color: shell.accentText,
      textTransform: 'uppercase',
    },
    btnPressed: {
      opacity: 0.72,
    },
    subHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderBottomWidth: 1,
      borderBottomColor: shell.border,
      backgroundColor: shell.bg,
      gap: 6,
    },
    levelMetaBlock: {
      flex: 1,
    },
    levelTitleText: {
      fontSize: 14,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.3,
    },
    metricsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      marginTop: 1,
    },
    levelSubMetaText: {
      fontSize: 10,
      fontWeight: '700',
      color: shell.textSecondary,
      letterSpacing: 0.5,
    },
    cableMeterText: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.5,
    },
    cableMeterLimitReached: {
      color: shell.dangerText,
    },
    repeaterMeterText: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.orangeAccent,
      letterSpacing: 0.5,
    },
    repeaterMeterComplete: {
      color: shell.successText,
    },
    playQuickRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    editSubActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    gearBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingVertical: 5,
      paddingHorizontal: 9,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    smallActionBtn: {
      paddingVertical: 5,
      paddingHorizontal: 8,
      borderWidth: 1.5,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    smallActionBtnDisabled: {
      borderColor: shell.borderDisabled,
      backgroundColor: shell.surfaceDisabled,
    },
    smallActionText: {
      fontSize: 9.5,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.4,
    },
    smallActionTextDisabled: {
      color: shell.textDisabled,
    },
    reportBrokenBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 5,
      paddingHorizontal: 7,
      borderWidth: 1.5,
      borderColor: shell.dangerText,
      backgroundColor: shell.dangerSurface,
    },
    reportBrokenText: {
      fontSize: 9.5,
      fontWeight: '900',
      color: shell.dangerText,
      letterSpacing: 0.3,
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
