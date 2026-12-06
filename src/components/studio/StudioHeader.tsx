import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  GameState,
  LevelData,
  SignalChannel,
  StudioMode,
} from '../../types/game';
import { CHANNEL_COLORS, SWISS_COLORS } from '../../theme/swissTheme';
import { FolderListIcon, GearIcon } from './StudioIcons';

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
  readonly onSwitchMode: (mode: StudioMode) => void;
  readonly onOpenLevelsModal: () => void;
  readonly onOpenImportModal: () => void;
  readonly onShareLevel: () => void;
  readonly onUndo: () => void;
  readonly onRestart: () => void;
  readonly onOpenSettingsModal: () => void;
}

/**
 * Верхняя шапка студии Cablivery (переключатель `EDIT` / `PLAY`, `Levels`, `Import`, `Share`),
 * строка телеметрии раунда (`ХОД`, `КАБЕЛЬ`, `УЗЛЫ`, статус канала `EXIT`, `Undo` / `Restart`)
 * и всплывающая плашка уведомлений.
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
  onSwitchMode,
  onOpenLevelsModal,
  onOpenImportModal,
  onShareLevel,
  onUndo,
  onRestart,
  onOpenSettingsModal,
}) => {
  const gridWidth = mode === 'PLAY' ? gameState.width : editorLevel.width;
  const gridHeight = mode === 'PLAY' ? gameState.height : editorLevel.height;

  return (
    <>
      <View style={styles.topBar}>
        <View style={styles.brandAndModeRow}>
          <View style={styles.brandBadge}>
            <Text style={styles.brandBadgeText}>CABLIVERY</Text>
          </View>

          <View style={styles.modeSwitch}>
            <Pressable
              onPress={() => onSwitchMode('EDIT')}
              style={[styles.modeBtn, mode === 'EDIT' && styles.modeBtnActive]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  mode === 'EDIT' && styles.modeBtnTextActive,
                ]}
              >
                EDIT
              </Text>
            </Pressable>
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
                PLAY
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={onOpenLevelsModal}
            style={({ pressed }) => [
              styles.headerBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <FolderListIcon />
            <Text style={styles.headerBtnText}>Levels</Text>
          </Pressable>

          <Pressable
            onPress={onOpenImportModal}
            style={({ pressed }) => [
              styles.headerBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.headerBtnText}>Import</Text>
          </Pressable>

          <Pressable
            onPress={onShareLevel}
            style={({ pressed }) => [
              styles.headerBtn,
              styles.headerBtnAccent,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.headerBtnAccentText}>Share</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.subHeader}>
        <View style={styles.levelMetaBlock}>
          <Text numberOfLines={1} style={styles.levelTitleText}>
            {currentTitle}
          </Text>

          {mode === 'PLAY' ? (
            <View style={styles.metricsRow}>
              <Text style={styles.levelSubMetaText}>
                {gridWidth}×{gridHeight} · ХОД {gameState.turnCount}
              </Text>
              <Text
                style={[
                  styles.cableMeterText,
                  isAtCableLimit && styles.cableMeterLimitReached,
                ]}
              >
                {' · '}КАБЕЛЬ: {gameState.cableLength}
                {hardcoreLimitActive ? ` / ${gameState.maxCableLength}` : ''} М
              </Text>
              {totalRepeaters > 0 && (
                <Text
                  style={[
                    styles.repeaterMeterText,
                    connectedRepeaters === totalRepeaters &&
                      styles.repeaterMeterComplete,
                  ]}
                >
                  {' · '}УЗЛЫ: {connectedRepeaters}/{totalRepeaters}
                </Text>
              )}
              {gameState.exitChannel && (
                <Text
                  style={[
                    styles.repeaterMeterText,
                    {
                      color: activePlayChannels[gameState.exitChannel]
                        ? SWISS_COLORS.greenTop
                        : CHANNEL_COLORS[gameState.exitChannel],
                    },
                  ]}
                >
                  {' · '}EXIT [{gameState.exitChannel}]:{' '}
                  {activePlayChannels[gameState.exitChannel]
                    ? 'ОТКРЫТ'
                    : 'ЗАКР.'}
                </Text>
              )}
            </View>
          ) : (
            <Text style={styles.levelSubMetaText}>
              {gridWidth}×{gridHeight}
              {editorLevel.repeaters.length > 0
                ? ` · УЗЛЫ: ${editorLevel.repeaters.length}`
                : ''}
              {editorLevel.spoolStands.length > 0
                ? ` · СТОЙКИ: ${editorLevel.spoolStands.length}`
                : ''}
              {editorLevel.pressurePlates.length > 0
                ? ` · КНОПКИ: ${editorLevel.pressurePlates.length}`
                : ''}
              {editorLevel.exitChannel
                ? ` · EXIT:${editorLevel.exitChannel}`
                : ''}
              {editorLevel.portalGunPos ? ' · ПУШКА' : ''}
              {editorLevel.hardcoreMode && editorLevel.maxCableLength
                ? ` · СМЕТА ${editorLevel.maxCableLength} М`
                : ''}
              {saveIndicator === 'SAVING' ? ' · СОХРАНЕНИЕ...' : ' · АВТОСОХР.'}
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
                ↶ UNDO ({gameState.history.length})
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
              <GearIcon />
              <Text style={styles.smallActionText}>НАСТР.</Text>
            </Pressable>
          </View>
        )}
      </View>

      {bannerMessage && (
        <View style={styles.toastBanner}>
          <Text style={styles.toastBannerText}>{bannerMessage}</Text>
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    gap: 6,
  },
  brandAndModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandBadge: {
    paddingVertical: 6,
    paddingHorizontal: 7,
    backgroundColor: SWISS_COLORS.orangePortal,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
  },
  brandBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
    color: SWISS_COLORS.white,
  },
  modeSwitch: {
    flexDirection: 'row',
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  modeBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: SWISS_COLORS.white,
  },
  modeBtnActive: {
    backgroundColor: SWISS_COLORS.ink,
  },
  modeBtnText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: SWISS_COLORS.ink,
  },
  modeBtnTextActive: {
    color: SWISS_COLORS.white,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 7,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  headerBtnAccent: {
    backgroundColor: SWISS_COLORS.ink,
  },
  headerBtnText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: SWISS_COLORS.ink,
    textTransform: 'uppercase',
  },
  headerBtnAccentText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: SWISS_COLORS.white,
    textTransform: 'uppercase',
  },
  btnPressed: {
    opacity: 0.72,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    gap: 8,
  },
  levelMetaBlock: {
    flex: 1,
  },
  levelTitleText: {
    fontSize: 14,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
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
    color: '#575752',
    letterSpacing: 0.5,
  },
  cableMeterText: {
    fontSize: 10,
    fontWeight: '900',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.5,
  },
  cableMeterLimitReached: {
    color: SWISS_COLORS.redTop,
  },
  repeaterMeterText: {
    fontSize: 10,
    fontWeight: '900',
    color: SWISS_COLORS.orangePortal,
    letterSpacing: 0.5,
  },
  repeaterMeterComplete: {
    color: SWISS_COLORS.greenTop,
  },
  playQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  smallActionBtn: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderWidth: 1.5,
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
  },
  smallActionBtnDisabled: {
    borderColor: '#A8A8A0',
    backgroundColor: '#ECECE6',
  },
  smallActionText: {
    fontSize: 10,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.5,
  },
  smallActionTextDisabled: {
    color: '#999990',
  },
  toastBanner: {
    marginHorizontal: 14,
    marginTop: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: SWISS_COLORS.ink,
    borderWidth: 2,
    borderColor: SWISS_COLORS.ink,
  },
  toastBannerText: {
    color: SWISS_COLORS.white,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
});

