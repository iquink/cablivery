import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LevelData, SignalChannel } from '../../types/game';
import {
  BOARD_COLORS,
  CHANNEL_COLORS,
  ShellTheme,
} from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { ALL_SIGNAL_CHANNELS, MAX_GRID_SIZE, MIN_GRID_SIZE } from '../../core';
import { ModalShell } from './ModalShell';

const SLIDER_TICKS = [4, 8, 12, 16, 20] as const;
const THUMB_SIZE = 24;

function clampInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export interface OccupiedGridBoundingBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly usedCols: number;
  readonly usedRows: number;
}

/**
 * Вычисляет реальный ограничивающий прямоугольник (bounding box) всех занятых плиток пола
 * и активных элементов поля. Возвращает `null`, если поле полностью пустое.
 */
export function computeOccupiedBoundingBox(
  level: LevelData,
): OccupiedGridBoundingBox | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const includePos = (
    pos: { readonly x: number; readonly y: number } | null,
  ) => {
    if (!pos) return;
    if (pos.x < minX) minX = pos.x;
    if (pos.x > maxX) maxX = pos.x;
    if (pos.y < minY) minY = pos.y;
    if (pos.y > maxY) maxY = pos.y;
  };

  for (const tile of level.tiles) includePos(tile);
  includePos(level.playerStart);
  includePos(level.exitPos);
  includePos(level.portalGunPos);
  for (const crate of level.crates) includePos(crate.pos);
  for (const wall of level.walls) includePos(wall);
  for (const monster of level.monsters) includePos(monster.pos);
  for (const rep of level.repeaters) includePos(rep);
  for (const stand of level.spoolStands) includePos(stand);
  for (const plate of level.pressurePlates) includePos(plate.pos);

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    usedCols: maxX - minX + 1,
    usedRows: maxY - minY + 1,
  };
}

/** Запас в 1 свободную клетку для экспансии у краёв изометрического ромба при безопасном уменьшении сетки. */
export const SAFE_EXPANSION_MARGIN = 1;

/**
 * Вычисляет минимально допустимые ширину (`minCols`) и высоту (`minRows`) сетки:
 * - сохраняет `+ 1` свободную клетку со стороны нижнего правого (`x = cols - 1`, после `maxX`)
 *   и нижнего левого (`y = rows - 1`, после `maxY`) краёв ромба;
 * - если со стороны верхних краёв (`x = 0` / `y = 0`) уже есть пустая полоса (`minX > 0` / `minY > 0`),
 *   сохраняет и по 1 свободной клетке там, чтобы нижние края не резались вплотную за счёт верхнего отступа;
 * - ограничивает результат снизу `MIN_GRID_SIZE`, а сверху текущими размерами сетки и `MAX_GRID_SIZE`.
 */
export function computeSafeMinGridBounds(level: LevelData): {
  readonly minCols: number;
  readonly minRows: number;
} {
  const bbox = computeOccupiedBoundingBox(level);
  if (!bbox) {
    return {
      minCols: MIN_GRID_SIZE,
      minRows: MIN_GRID_SIZE,
    };
  }

  const maxAllowedCols = Math.max(
    MIN_GRID_SIZE,
    Math.min(MAX_GRID_SIZE, level.width),
  );
  const maxAllowedRows = Math.max(
    MIN_GRID_SIZE,
    Math.min(MAX_GRID_SIZE, level.height),
  );

  const leadingMarginX = bbox.minX > 0 ? SAFE_EXPANSION_MARGIN : 0;
  const leadingMarginY = bbox.minY > 0 ? SAFE_EXPANSION_MARGIN : 0;

  return {
    minCols: clampInt(
      bbox.usedCols + leadingMarginX + SAFE_EXPANSION_MARGIN,
      MIN_GRID_SIZE,
      maxAllowedCols,
    ),
    minRows: clampInt(
      bbox.usedRows + leadingMarginY + SAFE_EXPANSION_MARGIN,
      MIN_GRID_SIZE,
      maxAllowedRows,
    ),
  };
}

interface SwissIntSliderProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  /** Нижняя разрешённая граница (`min <= minAllowed <= max`): диапазон `[min..minAllowed)` подсвечивается как недоступный. */
  readonly minAllowed: number;
  readonly shellTheme: ShellTheme;
  readonly onChange: (nextValue: number) => void;
}

/**
 * Тактильный целочисленный ползунок в стиле Swiss Minimalism без сторонних нативных модулей:
 * - поддерживает визуально выделенную недоступную зону слева от `minAllowed` с чётким стоп-маркером;
 * - блокирует перетаскивание и клик по делениям ниже `minAllowed`;
 * - работает одинаково в Expo Go, iOS, Android и Web.
 */
const SwissIntSlider: React.FC<SwissIntSliderProps> = ({
  label,
  value,
  min,
  max,
  minAllowed,
  shellTheme,
  onChange,
}) => {
  const styles = useMemo(() => createSliderStyles(shellTheme), [shellTheme]);
  const [trackWidth, setTrackWidth] = useState(240);
  const trackRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const trackMetricsRef = useRef<{
    pageX: number;
    width: number;
    hasPageX: boolean;
  }>({
    pageX: 0,
    width: 240,
    hasPageX: false,
  });
  const dragStartValueRef = useRef(value);
  const valueRef = useRef(value);
  valueRef.current = value;
  const minAllowedRef = useRef(minAllowed);
  minAllowedRef.current = clampInt(minAllowed, min, max);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const effectiveMinAllowed = clampInt(minAllowed, min, max);
  const span = Math.max(1, max - min);
  const ratio = Math.max(0, Math.min(1, (value - min) / span));
  const usableTrack = Math.max(1, trackWidth - THUMB_SIZE);
  const thumbLeft = ratio * usableTrack;
  const fillEndX = thumbLeft + THUMB_SIZE * 0.5;

  const hasLockedZone = effectiveMinAllowed > min;
  const lockedRatio = Math.max(
    0,
    Math.min(1, (effectiveMinAllowed - min) / span),
  );
  const lockedEndX = hasLockedZone
    ? lockedRatio * usableTrack + THUMB_SIZE * 0.5
    : 0;
  const activeFillLeft = hasLockedZone ? lockedEndX : 0;
  const activeFillWidth = Math.max(0, fillEndX - activeFillLeft);

  const emitFromRatio = (r: number) => {
    const raw = min + Math.max(0, Math.min(1, r)) * span;
    const next = clampInt(raw, minAllowedRef.current, max);
    if (next !== valueRef.current) {
      onChangeRef.current(next);
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          const touchPageX = evt.nativeEvent.pageX;
          const touchLocalX = evt.nativeEvent.locationX;
          const usable = Math.max(1, trackMetricsRef.current.width - THUMB_SIZE);

          const applyInitial = (pageX: number, width: number) => {
            const innerW = Math.max(1, width - THUMB_SIZE);
            const r = (touchPageX - pageX - THUMB_SIZE * 0.5) / innerW;
            const next = clampInt(
              min + Math.max(0, Math.min(1, r)) * span,
              minAllowedRef.current,
              max,
            );
            dragStartValueRef.current = next;
            if (next !== valueRef.current) {
              onChangeRef.current(next);
            }
          };

          if (
            trackRef.current &&
            typeof trackRef.current.measureInWindow === 'function'
          ) {
            trackRef.current.measureInWindow((x, _y, w) => {
              if (w > 0) {
                trackMetricsRef.current = { pageX: x, width: w, hasPageX: true };
                applyInitial(x, w);
              }
            });
          } else {
            const r = (touchLocalX - THUMB_SIZE * 0.5) / usable;
            const next = clampInt(
              min + Math.max(0, Math.min(1, r)) * span,
              minAllowedRef.current,
              max,
            );
            dragStartValueRef.current = next;
            if (next !== valueRef.current) {
              onChangeRef.current(next);
            }
          }
        },
        onPanResponderMove: (_evt, gestureState) => {
          const metrics = trackMetricsRef.current;
          const innerW = Math.max(1, metrics.width - THUMB_SIZE);
          if (
            metrics.hasPageX &&
            Number.isFinite(gestureState.moveX) &&
            gestureState.moveX > 0
          ) {
            const r =
              (gestureState.moveX - metrics.pageX - THUMB_SIZE * 0.5) / innerW;
            emitFromRatio(r);
            return;
          }
          const deltaSteps = (gestureState.dx / innerW) * span;
          const next = clampInt(
            dragStartValueRef.current + deltaSteps,
            minAllowedRef.current,
            max,
          );
          if (next !== valueRef.current) {
            onChangeRef.current(next);
          }
        },
      }),
    [min, max, span],
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) {
      setTrackWidth(w);
      trackMetricsRef.current.width = w;
      if (
        trackRef.current &&
        typeof trackRef.current.measureInWindow === 'function'
      ) {
        trackRef.current.measureInWindow((x, _y, measuredW) => {
          if (measuredW > 0) {
            trackMetricsRef.current = {
              pageX: x,
              width: measuredW,
              hasPageX: true,
            };
          }
        });
      }
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.valueBadge}>
          <Text style={styles.valueBadgeText}>{value}</Text>
        </View>
      </View>

      <View
        ref={trackRef}
        onLayout={handleLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: effectiveMinAllowed, max, now: value }}
        style={styles.trackHitArea}
        {...panResponder.panHandlers}
      >
        <View pointerEvents="none" style={styles.rail}>
          {hasLockedZone && (
            <View style={[styles.railLockedZone, { width: lockedEndX }]} />
          )}
          <View
            style={[
              styles.railFill,
              { left: activeFillLeft, width: activeFillWidth },
            ]}
          />
          {hasLockedZone && (
            <View
              style={[
                styles.railLockStop,
                { left: Math.max(0, lockedEndX - 1.5) },
              ]}
            />
          )}
        </View>

        <View
          pointerEvents="none"
          style={[styles.thumb, { left: thumbLeft }]}
        >
          <View style={styles.thumbCore} />
        </View>
      </View>

      <View style={styles.ticksRow}>
        {SLIDER_TICKS.map((tick) => {
          const isSelected = tick === value;
          const isLocked = tick < effectiveMinAllowed;
          return (
            <Pressable
              key={tick}
              disabled={isLocked}
              onPress={() => onChange(tick)}
              hitSlop={6}
              style={styles.tickBtn}
            >
              <Text
                style={[
                  styles.tickText,
                  isSelected && styles.tickTextActive,
                  isLocked && styles.tickTextLocked,
                ]}
              >
                {tick}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

function createSliderStyles(shell: ShellTheme) {
  return StyleSheet.create({
    section: {
      gap: 6,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    label: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    valueBadge: {
      minWidth: 36,
      paddingVertical: 3,
      paddingHorizontal: 9,
      backgroundColor: shell.accentFill,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    valueBadgeText: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.4,
    },
    trackHitArea: {
      height: 34,
      justifyContent: 'center',
      position: 'relative',
    },
    rail: {
      height: 9,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
      overflow: 'hidden',
      position: 'relative',
    },
    railLockedZone: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      backgroundColor:
        shell.mode === 'dark'
          ? 'rgba(255, 85, 0, 0.34)'
          : 'rgba(255, 85, 0, 0.24)',
    },
    railLockStop: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 3,
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    railFill: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      backgroundColor: shell.accentFill,
    },
    thumb: {
      position: 'absolute',
      top: (34 - THUMB_SIZE) * 0.5,
      width: THUMB_SIZE,
      height: THUMB_SIZE,
      backgroundColor: shell.bg,
      borderWidth: 2.2,
      borderColor: shell.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumbCore: {
      width: 10,
      height: 10,
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    ticksRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 2,
    },
    tickBtn: {
      paddingVertical: 1,
      paddingHorizontal: 3,
    },
    tickText: {
      fontSize: 10,
      fontWeight: '700',
      color: shell.textSecondary,
    },
    tickTextActive: {
      color: shell.textPrimary,
      fontWeight: '900',
    },
    tickTextLocked: {
      color: shell.textDisabled,
      opacity: 0.55,
    },
  });
}

export interface LevelSettingsModalProps {
  readonly visible: boolean;
  readonly editorLevel: LevelData;
  readonly maxCableDraft: string;
  readonly onClose: () => void;
  readonly onChangeGridDimension: (
    cols: number,
    rows: number,
    allowCrop?: boolean,
  ) => void;
  readonly onChangeExitChannel: (channel: SignalChannel | null) => void;
  readonly onToggleHardcoreMode: (enabled: boolean) => void;
  readonly onUpdateMaxCableDraft: (text: string) => void;
  readonly onStepMaxCable: (delta: number) => void;
}

const EXIT_CHANNEL_OPTIONS: readonly (SignalChannel | null)[] = [
  null,
  ...ALL_SIGNAL_CHANNELS,
];

/**
 * Модальное окно параметров текущего уровня в конструкторе `EDIT` на общем каркасе `ModalShell`:
 * два ползунка размеров сетки (`4..20`) с защитой занятых клеток и визуальным выделением
 * недоступной зоны, чекбокс принудительной обрезки, выпадающий список привязки выхода к цветной
 * кнопке и настройка лимита метража бухты в режиме сметы.
 */
export const LevelSettingsModal: React.FC<LevelSettingsModalProps> = ({
  visible,
  editorLevel,
  maxCableDraft,
  onClose,
  onChangeGridDimension,
  onChangeExitChannel,
  onToggleHardcoreMode,
  onUpdateMaxCableDraft,
  onStepMaxCable,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const [allowCropOccupied, setAllowCropOccupied] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // При каждом закрытии модалки сбрасываем галочку обрезки в безопасное положение `false`
  useEffect(() => {
    if (!visible) {
      setAllowCropOccupied(false);
      setDropdownOpen(false);
    }
  }, [visible]);

  const safeMinBounds = useMemo(
    () => computeSafeMinGridBounds(editorLevel),
    [editorLevel],
  );
  const minAllowedCols = allowCropOccupied
    ? MIN_GRID_SIZE
    : safeMinBounds.minCols;
  const minAllowedRows = allowCropOccupied
    ? MIN_GRID_SIZE
    : safeMinBounds.minRows;

  const currentChannelLabel = editorLevel.exitChannel
    ? t.levelSettingsModal.channelItem(editorLevel.exitChannel)
    : t.levelSettingsModal.channelNone;

  return (
    <ModalShell
      visible={visible}
      animationType="fade"
      title={t.levelSettingsModal.title}
      onClose={onClose}
      scrollable
      keyboardAvoiding
      maxHeightFraction={0.84}
      contentContainerStyle={styles.settingsBody}
      primaryCloseAction={{
        label: t.levelSettingsModal.doneBtn,
        onPress: onClose,
      }}
    >
      <SwissIntSlider
        label={t.levelSettingsModal.gridWidthLabel}
        value={editorLevel.width}
        min={MIN_GRID_SIZE}
        max={MAX_GRID_SIZE}
        minAllowed={minAllowedCols}
        shellTheme={shellTheme}
        onChange={(nextCols) =>
          onChangeGridDimension(nextCols, editorLevel.height, allowCropOccupied)
        }
      />

      <SwissIntSlider
        label={t.levelSettingsModal.gridHeightLabel}
        value={editorLevel.height}
        min={MIN_GRID_SIZE}
        max={MAX_GRID_SIZE}
        minAllowed={minAllowedRows}
        shellTheme={shellTheme}
        onChange={(nextRows) =>
          onChangeGridDimension(editorLevel.width, nextRows, allowCropOccupied)
        }
      />

      <Pressable
        onPress={() => setAllowCropOccupied((prev) => !prev)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: allowCropOccupied }}
        style={({ pressed }) => [
          styles.cropCheckboxRow,
          allowCropOccupied && styles.cropCheckboxRowActive,
          pressed && styles.btnPressed,
        ]}
      >
        <View
          style={[
            styles.checkboxBox,
            allowCropOccupied && styles.checkboxBoxChecked,
          ]}
        >
          {allowCropOccupied && <Text style={styles.checkboxMark}>✓</Text>}
        </View>
        <Text style={styles.cropCheckboxLabel}>
          {t.levelSettingsModal.allowCropOccupiedLabel}
        </Text>
      </Pressable>

      <View style={styles.settingSection}>
        <Text style={styles.settingLabel}>
          {t.levelSettingsModal.exitChannelLabel}
        </Text>
        <Text style={styles.settingHint}>
          {t.levelSettingsModal.exitChannelHint}
        </Text>

        <View style={styles.dropdownWrap}>
          <Pressable
            onPress={() => setDropdownOpen((prev) => !prev)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.dropdownTrigger,
              pressed && styles.btnPressed,
            ]}
          >
            <View style={styles.dropdownOptionLeft}>
              {editorLevel.exitChannel ? (
                <View
                  style={[
                    styles.channelColorDot,
                    { backgroundColor: CHANNEL_COLORS[editorLevel.exitChannel] },
                  ]}
                />
              ) : (
                <View style={styles.channelNoneDot} />
              )}
              <Text style={styles.dropdownTriggerText}>
                {currentChannelLabel}
              </Text>
            </View>
            <Text style={styles.dropdownChevron}>
              {dropdownOpen ? '▴' : '▾'}
            </Text>
          </Pressable>

          {dropdownOpen && (
            <View style={styles.dropdownList}>
              {EXIT_CHANNEL_OPTIONS.map((option) => {
                const selected = editorLevel.exitChannel === option;
                const optionLabel = option
                  ? t.levelSettingsModal.channelItem(option)
                  : t.levelSettingsModal.channelNone;
                return (
                  <Pressable
                    key={option ?? 'NONE'}
                    onPress={() => {
                      onChangeExitChannel(option);
                      setDropdownOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.dropdownOptionRow,
                      selected && styles.dropdownOptionRowActive,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <View style={styles.dropdownOptionLeft}>
                      {option ? (
                        <View
                          style={[
                            styles.channelColorDot,
                            { backgroundColor: CHANNEL_COLORS[option] },
                          ]}
                        />
                      ) : (
                        <View
                          style={[
                            styles.channelNoneDot,
                            selected && styles.channelNoneDotActive,
                          ]}
                        />
                      )}
                      <Text
                        style={[
                          styles.dropdownOptionText,
                          selected && styles.dropdownOptionTextActive,
                        ]}
                      >
                        {optionLabel}
                      </Text>
                    </View>
                    {selected && <Text style={styles.dropdownCheck}>✓</Text>}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </View>

      <View style={styles.settingSection}>
        <View style={styles.hardcoreRow}>
          <View style={styles.hardcoreLabelCol}>
            <Text style={styles.settingLabel}>
              {t.levelSettingsModal.hardcoreLabel}
            </Text>
            <Text style={styles.settingHint}>
              {t.levelSettingsModal.hardcoreHint}
            </Text>
          </View>

          <View style={styles.modeSwitch}>
            <Pressable
              onPress={() => onToggleHardcoreMode(false)}
              style={[
                styles.modeBtn,
                !editorLevel.hardcoreMode && styles.modeBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  !editorLevel.hardcoreMode && styles.modeBtnTextActive,
                ]}
              >
                {t.levelSettingsModal.toggleOff}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onToggleHardcoreMode(true)}
              style={[
                styles.modeBtn,
                editorLevel.hardcoreMode && styles.modeBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  editorLevel.hardcoreMode && styles.modeBtnTextActive,
                ]}
              >
                {t.levelSettingsModal.toggleOn}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.settingSection}>
        <Text style={styles.settingLabel}>
          {t.levelSettingsModal.maxCableLabel}
        </Text>
        <View style={styles.cableInputRow}>
          <Pressable
            onPress={() => onStepMaxCable(-1)}
            style={styles.stepBtn}
          >
            <Text style={styles.stepBtnText}>−1</Text>
          </Pressable>

          <TextInput
            value={maxCableDraft}
            onChangeText={onUpdateMaxCableDraft}
            keyboardType="number-pad"
            placeholder={t.levelSettingsModal.noLimitPlaceholder}
            placeholderTextColor={shellTheme.placeholder}
            style={styles.cableTextInput}
          />

          <Text style={styles.meterUnitText}>
            {t.levelSettingsModal.meterUnit}
          </Text>

          <Pressable onPress={() => onStepMaxCable(1)} style={styles.stepBtn}>
            <Text style={styles.stepBtnText}>+1</Text>
          </Pressable>

          <Pressable onPress={() => onStepMaxCable(5)} style={styles.stepBtn}>
            <Text style={styles.stepBtnText}>+5</Text>
          </Pressable>
        </View>
      </View>
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    settingsBody: {
      padding: 14,
      gap: 14,
    },
    cropCheckboxRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    cropCheckboxRowActive: {
      borderColor: BOARD_COLORS.orangePortal,
    },
    checkboxBox: {
      width: 17,
      height: 17,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxBoxChecked: {
      backgroundColor: BOARD_COLORS.orangePortal,
      borderColor: BOARD_COLORS.orangePortal,
    },
    checkboxMark: {
      fontSize: 11,
      fontWeight: '900',
      color: BOARD_COLORS.white,
      lineHeight: 13,
    },
    cropCheckboxLabel: {
      flex: 1,
      fontSize: 11,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.3,
    },
    settingSection: {
      gap: 7,
    },
    settingLabel: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.6,
    },
    settingHint: {
      fontSize: 10,
      fontWeight: '600',
      color: shell.textSecondary,
    },
    dropdownWrap: {
      marginTop: 2,
    },
    dropdownTrigger: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 11,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    dropdownOptionLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      flex: 1,
    },
    dropdownTriggerText: {
      fontSize: 12,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.3,
    },
    dropdownChevron: {
      fontSize: 13,
      fontWeight: '900',
      color: shell.textSecondary,
    },
    dropdownList: {
      borderWidth: 2,
      borderTopWidth: 0,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    dropdownOptionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingVertical: 9,
      paddingHorizontal: 11,
      borderTopWidth: 1,
      borderTopColor: shell.border,
      backgroundColor: shell.surface,
    },
    dropdownOptionRowActive: {
      backgroundColor: shell.accentFill,
    },
    dropdownOptionText: {
      fontSize: 12,
      fontWeight: '700',
      color: shell.textPrimary,
    },
    dropdownOptionTextActive: {
      color: shell.accentText,
      fontWeight: '900',
    },
    dropdownCheck: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.accentText,
    },
    channelColorDot: {
      width: 13,
      height: 13,
      borderWidth: 1.6,
      borderColor: BOARD_COLORS.ink,
    },
    channelNoneDot: {
      width: 13,
      height: 13,
      borderWidth: 1.6,
      borderStyle: 'dashed',
      borderColor: shell.textSecondary,
      backgroundColor: 'transparent',
    },
    channelNoneDotActive: {
      borderColor: shell.accentText,
    },
    hardcoreRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    hardcoreLabelCol: {
      flex: 1,
      gap: 2,
    },
    modeSwitch: {
      flexDirection: 'row',
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    modeBtn: {
      paddingVertical: 5,
      paddingHorizontal: 10,
      backgroundColor: shell.surface,
    },
    modeBtnActive: {
      backgroundColor: shell.accentFill,
    },
    modeBtnText: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.7,
      color: shell.textPrimary,
    },
    modeBtnTextActive: {
      color: shell.accentText,
    },
    cableInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    stepBtn: {
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    stepBtnText: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    cableTextInput: {
      flex: 1,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.inputBg,
      paddingVertical: 6,
      paddingHorizontal: 10,
      fontSize: 14,
      fontWeight: '800',
      color: shell.textPrimary,
      textAlign: 'center',
    },
    meterUnitText: {
      fontSize: 12,
      fontWeight: '900',
      color: shell.textPrimary,
      marginHorizontal: 2,
    },
  });
}
