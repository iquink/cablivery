import React, { useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';

const SLIDER_TICKS = [4, 8, 12, 16, 20] as const;
const THUMB_SIZE = 24;

function clampInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export interface SwissIntSliderProps {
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
export const SwissIntSlider: React.FC<SwissIntSliderProps> = ({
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
