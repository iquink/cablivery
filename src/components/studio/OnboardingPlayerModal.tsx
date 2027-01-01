import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Polygon,
  Polyline,
  Rect,
} from 'react-native-svg';
import { OnboardingTipKind } from '../../storage/onboardingStorage';
import {
  BOARD_COLORS,
  BORDERS,
  GAP,
  ShellTheme,
  SPACING,
  SWISS_COLORS,
  TYPOGRAPHY,
} from '../../theme';
import { useAppPreferences } from '../../i18n';
import {
  TILE_RATIO,
  clamp,
  diamondPoints,
  gridToWorld,
  pointsAttr,
} from '../board/isoMath';
import { ModalShell } from './ModalShell';

export interface OnboardingPlayerModalProps {
  readonly kind: OnboardingTipKind | null;
  readonly onClose: () => void;
}

const LOOP_MS: Readonly<Record<OnboardingTipKind, number>> = {
  SWIPE: 2500,
  SPOOL: 3300,
  PORTAL_GUN: 4400,
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Отрисовка плитки пола в изометрической мини-диораме плеера. */
function renderMiniTile(
  gx: number,
  gy: number,
  originX: number,
  originY: number,
  stepX: number,
  key: string,
) {
  const hw = stepX * TILE_RATIO;
  const hh = stepX * 0.5 * TILE_RATIO;
  const slab = 5;
  const w = gridToWorld(gx, gy, stepX);
  const cx = originX + w.wx;
  const cy = originY + w.wy;

  const topFace = diamondPoints(cx, cy, hw, hh);
  const base: [number, number][] = [
    [cx - hw, cy],
    [cx, cy + hh],
    [cx + hw, cy],
    [cx + hw, cy + slab],
    [cx, cy + hh + slab],
    [cx - hw, cy + slab],
  ];

  return (
    <G key={key}>
      <Polygon
        points={pointsAttr(base)}
        fill={SWISS_COLORS.ink}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(topFace)}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </G>
  );
}

/** Отрисовка мостика между двумя соседними плитками мини-диорамы по оси X. */
function renderMiniBridgeX(
  gx: number,
  gy: number,
  originX: number,
  originY: number,
  stepX: number,
  key: string,
) {
  const bw = 0.22;
  const p0 = gridToWorld(gx + 0.36, gy - bw, stepX);
  const p1 = gridToWorld(gx + 0.64, gy - bw, stepX);
  const p2 = gridToWorld(gx + 0.64, gy + bw, stepX);
  const p3 = gridToWorld(gx + 0.36, gy + bw, stepX);
  const pts: [number, number][] = [
    [originX + p0.wx, originY + p0.wy],
    [originX + p1.wx, originY + p1.wy],
    [originX + p2.wx, originY + p2.wy],
    [originX + p3.wx, originY + p3.wy],
  ];
  return (
    <Polygon
      key={key}
      points={pointsAttr(pts)}
      fill={SWISS_COLORS.white}
      stroke={SWISS_COLORS.ink}
      strokeWidth={1.5}
      strokeLinejoin="round"
    />
  );
}

/** Отрисовка куба монтажника (с катушкой на крыше или налегке без катушки). */
function renderMiniPlayer(
  fx: number,
  fy: number,
  originX: number,
  originY: number,
  stepX: number,
  hasSpool: boolean,
  opacity = 1,
) {
  const hw = stepX * TILE_RATIO;
  const hh = stepX * 0.5 * TILE_RATIO;
  const w = gridToWorld(fx, fy, stepX);
  const cx = originX + w.wx;
  const baseCy = originY + w.wy + hh * 0.06;
  const cw = hw * 0.62;
  const ch = hh * 0.62;
  const wallH = cw * 0.6;
  const topMidY = baseCy - wallH;

  const topFace: [number, number][] = [
    [cx, topMidY - ch],
    [cx + cw, topMidY],
    [cx, topMidY + ch],
    [cx - cw, topMidY],
  ];
  const leftFace: [number, number][] = [
    [cx - cw, topMidY],
    [cx, topMidY + ch],
    [cx, baseCy + ch],
    [cx - cw, baseCy],
  ];
  const rightFace: [number, number][] = [
    [cx, topMidY + ch],
    [cx + cw, topMidY],
    [cx + cw, baseCy],
    [cx, baseCy + ch],
  ];

  const spoolRx = cw * 0.52;
  const spoolRy = ch * 0.52;
  const spoolH = spoolRx * 0.72;

  return (
    <G opacity={opacity}>
      <Polygon
        points={pointsAttr(leftFace)}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(rightFace)}
        fill={SWISS_COLORS.subtleSide}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(topFace)}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      {hasSpool && (
        <G>
          <Ellipse
            cx={cx}
            cy={topMidY}
            rx={spoolRx}
            ry={spoolRy}
            fill={SWISS_COLORS.ink}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.2}
          />
          <Rect
            x={cx - spoolRx * 0.72}
            y={topMidY - spoolH}
            width={spoolRx * 1.44}
            height={spoolH}
            fill={SWISS_COLORS.orangePortal}
          />
          <Ellipse
            cx={cx}
            cy={topMidY - spoolH}
            rx={spoolRx}
            ry={spoolRy}
            fill={SWISS_COLORS.white}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.3}
          />
          <Ellipse
            cx={cx}
            cy={topMidY - spoolH}
            rx={spoolRx * 0.34}
            ry={spoolRy * 0.34}
            fill={SWISS_COLORS.ink}
          />
        </G>
      )}
    </G>
  );
}

/** Отрисовка сброшенной на пол катушки кабеля. */
function renderMiniDroppedSpool(
  gx: number,
  gy: number,
  originX: number,
  originY: number,
  stepX: number,
) {
  const hw = stepX * TILE_RATIO;
  const hh = stepX * 0.5 * TILE_RATIO;
  const w = gridToWorld(gx, gy, stepX);
  const cx = originX + w.wx;
  const cy = originY + w.wy;
  const rx = hw * 0.36;
  const ry = hh * 0.36;
  const cylH = rx * 0.76;

  return (
    <G>
      <Ellipse
        cx={cx}
        cy={cy + 1}
        rx={rx}
        ry={ry}
        fill={SWISS_COLORS.ink}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.2}
      />
      <Rect
        x={cx - rx * 0.72}
        y={cy - cylH}
        width={rx * 1.44}
        height={cylH}
        fill={SWISS_COLORS.orangePortal}
      />
      <Ellipse
        cx={cx}
        cy={cy - cylH}
        rx={rx}
        ry={ry}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.3}
      />
      <Ellipse
        cx={cx}
        cy={cy - cylH}
        rx={rx * 0.34}
        ry={ry * 0.34}
        fill={SWISS_COLORS.ink}
      />
    </G>
  );
}

/** Отрисовка пульсирующего индикатора тапа (кольцо + точка касания). */
function renderTapRipple(cx: number, cy: number, phase: number) {
  if (phase <= 0 || phase >= 1) return null;
  const r = 6 + phase * 18;
  const opacity = Math.sin(phase * Math.PI);
  return (
    <G opacity={opacity}>
      <Circle
        cx={cx}
        cy={cy}
        r={r}
        fill={SWISS_COLORS.orangePortal}
        fillOpacity={0.14}
        stroke={SWISS_COLORS.orangePortal}
        strokeWidth={2}
      />
      <Circle
        cx={cx}
        cy={cy}
        r={4.5}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.8}
      />
    </G>
  );
}

/**
 * Компактное модальное окно онбординга с векторным зацикленным мини-плеером:
 * - `SWIPE`: первый шаг на первом уровне (мигающая стрелка + анимация свайпа и укладки кабеля);
 * - `SPOOL`: сброс и подбор катушки (анимация тапа + смена статуса «с катушкой / без катушки»);
 * - `PORTAL_GUN`: подбор Tunnel Gun (кнопка портала → расстановка пары на миникарте → прыжок).
 *
 * Построено на `ModalShell`: поддерживаются закрытие по крестику `×`, тапу на фон и кнопке подтверждения.
 */
export const OnboardingPlayerModal: React.FC<OnboardingPlayerModalProps> = ({
  kind,
  onClose,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!kind) {
      setProgress(0);
      return;
    }

    let rafId: number | null = null;
    const duration = LOOP_MS[kind];
    const startTs = Date.now();
    setProgress(0);

    const tick = () => {
      const elapsed = Date.now() - startTs;
      setProgress((elapsed % duration) / duration);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [kind]);

  const title =
    kind === 'SWIPE'
      ? t.onboarding.swipeTitle
      : kind === 'SPOOL'
        ? t.onboarding.spoolTitle
        : t.onboarding.portalGunTitle;

  const renderSwipeScene = () => {
    const stepX = 36;
    const originX = 112;
    const originY = 54;
    const hw = stepX * TILE_RATIO;
    const hh = stepX * 0.5 * TILE_RATIO;

    const moveT = smoothstep(0.46, 0.72, progress);
    const swipeT = smoothstep(0.18, 0.52, progress);
    const swipeVisible = progress >= 0.14 && progress <= 0.58;
    const swipeOpacity = swipeVisible
      ? Math.sin(clamp((progress - 0.14) / 0.44, 0, 1) * Math.PI)
      : 0;
    const arrowPulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(progress * Math.PI * 6));

    const p0 = gridToWorld(0, 0, stepX);
    const p1 = gridToWorld(1, 0, stepX);
    const cableEndX = originX + p0.wx + (p1.wx - p0.wx) * moveT;
    const cableEndY = originY + p0.wy + (p1.wy - p0.wy) * moveT;

    // Координаты жеста свайпа вдоль диагонали вправо-вниз
    const swipeStartX = originX + p0.wx + 12;
    const swipeStartY = originY + p0.wy + 28;
    const swipeEndX = swipeStartX + 58;
    const swipeEndY = swipeStartY + 29;
    const fingerX = swipeStartX + (swipeEndX - swipeStartX) * swipeT;
    const fingerY = swipeStartY + (swipeEndY - swipeStartY) * swipeT;

    const arrowCx = originX + p1.wx;
    const arrowCy = originY + p1.wy;

    return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <Svg width="100%" height={148} viewBox="0 0 260 148">
            {renderMiniTile(0, 0, originX, originY, stepX, 'sw-t0')}
            {renderMiniBridgeX(0, 0, originX, originY, stepX, 'sw-b0')}
            {renderMiniTile(1, 0, originX, originY, stepX, 'sw-t1')}
            {renderMiniBridgeX(1, 0, originX, originY, stepX, 'sw-b1')}
            {renderMiniTile(2, 0, originX, originY, stepX, 'sw-t2')}

            {/* Мигающая стрелка на соседней доступной клетке до завершения шага */}
            {moveT < 0.7 && (
              <G opacity={arrowPulse * (1 - moveT)}>
                <Polygon
                  points={pointsAttr(
                    diamondPoints(arrowCx, arrowCy, hw * 0.76, hh * 0.76),
                  )}
                  fill={SWISS_COLORS.orangePortal}
                  fillOpacity={0.14}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={1.6}
                  strokeDasharray="3,2.5"
                />
                <Polyline
                  points={pointsAttr([
                    [arrowCx - 6, arrowCy - 5],
                    [arrowCx + 5, arrowCy + 2.5],
                    [arrowCx - 7, arrowCy + 5.5],
                  ])}
                  fill="none"
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </G>
            )}

            {/* Укладываемый сегмент кабеля */}
            {moveT > 0.02 && (
              <Line
                x1={originX + p0.wx}
                y1={originY + p0.wy}
                x2={cableEndX}
                y2={cableEndY}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.6}
                strokeLinecap="round"
              />
            )}

            {/* Стартовый щиток */}
            <Rect
              x={originX + p0.wx - 3}
              y={originY + p0.wy - 3}
              width={6}
              height={6}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.4}
            />

            {renderMiniPlayer(moveT, 0, originX, originY, stepX, true)}

            {/* Анимация жеста свайпа */}
            {swipeOpacity > 0.02 && (
              <G opacity={swipeOpacity}>
                <Line
                  x1={swipeStartX}
                  y1={swipeStartY}
                  x2={fingerX}
                  y2={fingerY}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeDasharray="4,3"
                />
                <Circle
                  cx={fingerX}
                  cy={fingerY}
                  r={11}
                  fill={SWISS_COLORS.orangePortal}
                  fillOpacity={0.18}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={1.8}
                />
                <Circle
                  cx={fingerX}
                  cy={fingerY}
                  r={4.5}
                  fill={SWISS_COLORS.white}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.6}
                />
              </G>
            )}
          </Svg>
        </View>
        <Text style={styles.captionText}>{t.onboarding.swipeCaption}</Text>
      </View>
    );
  };

  const renderSpoolScene = () => {
    const stepX = 40;
    const originX = 112;
    const originY = 66;

    // 0.00..0.18 с катушкой -> 0.18..0.34 тап (сброс) -> 0.34..0.68 без катушки (шаг туда и обратно без провода)
    // -> 0.68..0.84 тап (подбор) -> 0.84..1.00 снова с катушкой
    const hasSpoolNow = progress < 0.27 || progress >= 0.77;
    const tap1Phase =
      progress >= 0.16 && progress <= 0.34 ? (progress - 0.16) / 0.18 : 0;
    const tap2Phase =
      progress >= 0.66 && progress <= 0.84 ? (progress - 0.66) / 0.18 : 0;

    let playerFx = 0;
    if (progress >= 0.36 && progress < 0.5) {
      playerFx = smoothstep(0.36, 0.48, progress);
    } else if (progress >= 0.5 && progress < 0.66) {
      playerFx = 1 - smoothstep(0.52, 0.64, progress);
    }

    const p0 = gridToWorld(0, 0, stepX);

    return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <Svg width="100%" height={148} viewBox="0 0 260 148">
            {renderMiniTile(0, 0, originX, originY, stepX, 'sp-t0')}
            {renderMiniBridgeX(0, 0, originX, originY, stepX, 'sp-b0')}
            {renderMiniTile(1, 0, originX, originY, stepX, 'sp-t1')}

            {!hasSpoolNow &&
              renderMiniDroppedSpool(0, 0, originX, originY, stepX)}

            {renderMiniPlayer(
              playerFx,
              0,
              originX,
              originY,
              stepX,
              hasSpoolNow,
            )}

            {renderTapRipple(originX + p0.wx, originY + p0.wy - 4, tap1Phase)}
            {renderTapRipple(originX + p0.wx, originY + p0.wy - 4, tap2Phase)}
          </Svg>
        </View>

        <View style={styles.statusPillsRow}>
          <View
            style={[
              styles.statusPill,
              hasSpoolNow && styles.statusPillActive,
            ]}
          >
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: hasSpoolNow
                    ? BOARD_COLORS.orangePortal
                    : shellTheme.textDisabled,
                },
              ]}
            />
            <Text
              style={[
                styles.statusPillText,
                hasSpoolNow && styles.statusPillTextActive,
              ]}
            >
              {t.onboarding.spoolWithBadge}
            </Text>
          </View>

          <View
            style={[
              styles.statusPill,
              !hasSpoolNow && styles.statusPillActive,
            ]}
          >
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: !hasSpoolNow
                    ? shellTheme.accentText
                    : shellTheme.textDisabled,
                },
              ]}
            />
            <Text
              style={[
                styles.statusPillText,
                !hasSpoolNow && styles.statusPillTextActive,
              ]}
            >
              {t.onboarding.spoolWithoutBadge}
            </Text>
          </View>
        </View>

        <Text style={styles.captionText}>{t.onboarding.spoolCaption}</Text>
      </View>
    );
  };

  const renderPortalGunScene = () => {
    const stepX = 34;
    const originX = 76;
    const originY = 48;
    const hw = stepX * TILE_RATIO;
    const hh = stepX * 0.5 * TILE_RATIO;

    // 3 фазы:
    // 1) 0.00..0.28 — нажатие оранжевой кнопки -> крестовина прострела
    // 2) 0.28..0.64 — постановка оранжевого на (1,0), синяя кнопка -> постановка синего через пропасть на (3,0)
    // 3) 0.64..1.00 — шаг игрока (0,0)->(1,0) и прыжок через пропасть на (3,0) с муфтами
    const activeStep: 0 | 1 | 2 =
      progress < 0.28 ? 0 : progress < 0.64 ? 1 : 2;

    const orangeSelected = progress >= 0.08 && progress < 0.34;
    const blueSelected = progress >= 0.4 && progress < 0.62;
    const orangeBtnPressing = progress >= 0.01 && progress < 0.14;
    const blueBtnPressing = progress >= 0.35 && progress < 0.46;
    const hasOrangePortal = progress >= 0.34 && progress < 0.8;
    const hasBluePortal = progress >= 0.62 && progress < 0.8;
    const jumped = progress >= 0.8;

    const aimColor = orangeSelected
      ? SWISS_COLORS.orangePortal
      : blueSelected
        ? SWISS_COLORS.bluePortal
        : null;

    const tapOrangeTile =
      progress >= 0.22 && progress <= 0.38 ? (progress - 0.22) / 0.16 : 0;
    const tapBlueTile =
      progress >= 0.5 && progress <= 0.66 ? (progress - 0.5) / 0.16 : 0;

    const walkT = smoothstep(0.66, 0.79, progress);
    const playerFx = jumped ? 3 : walkT;

    const p0 = gridToWorld(0, 0, stepX);
    const p1 = gridToWorld(1, 0, stepX);
    const p3 = gridToWorld(3, 0, stepX);

    // Полоса прострела по оси X от (0,0) через пропасть (2,0) к (3,0)
    const bandHalf = 0.22;
    const rayPts = [
      gridToWorld(0.22, -bandHalf, stepX),
      gridToWorld(3.36, -bandHalf, stepX),
      gridToWorld(3.36, bandHalf, stepX),
      gridToWorld(0.22, bandHalf, stepX),
    ].map((pt) => [originX + pt.wx, originY + pt.wy] as const);

    const stepLabels = [
      t.onboarding.portalStepButton,
      t.onboarding.portalStepPlace,
      t.onboarding.portalStepJump,
    ];

    return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <Svg width="100%" height={142} viewBox="0 0 260 142">
            {/* Миникарта: (0,0)-(1,0), пропасть на (2,0), остров (3,0) */}
            {renderMiniTile(0, 0, originX, originY, stepX, 'pg-t0')}
            {renderMiniBridgeX(0, 0, originX, originY, stepX, 'pg-b0')}
            {renderMiniTile(1, 0, originX, originY, stepX, 'pg-t1')}
            {renderMiniTile(3, 0, originX, originY, stepX, 'pg-t3')}

            {/* Полупрозрачный луч прострела над пропастью */}
            {aimColor && (
              <G>
                <Polygon
                  points={pointsAttr(rayPts)}
                  fill={aimColor}
                  fillOpacity={0.16}
                />
                <Line
                  x1={originX + p0.wx}
                  y1={originY + p0.wy}
                  x2={originX + p3.wx}
                  y2={originY + p3.wy}
                  stroke={aimColor}
                  strokeWidth={1.6}
                  strokeOpacity={0.55}
                  strokeDasharray="4,3"
                />
                {[p1, p3].map((pt, idx) => (
                  <Polygon
                    key={`pg-tgt-${idx}`}
                    points={pointsAttr(
                      diamondPoints(
                        originX + pt.wx,
                        originY + pt.wy,
                        hw * 0.78,
                        hh * 0.78,
                      ),
                    )}
                    fill={aimColor}
                    fillOpacity={0.1}
                    stroke={aimColor}
                    strokeWidth={1.8}
                    strokeDasharray="3.5,2.5"
                  />
                ))}
              </G>
            )}

            {/* Кабель при заходе в портал */}
            {walkT > 0.02 && (
              <Line
                x1={originX + p0.wx}
                y1={originY + p0.wy}
                x2={originX + p0.wx + (p1.wx - p0.wx) * (jumped ? 1 : walkT)}
                y2={originY + p0.wy + (p1.wy - p0.wy) * (jumped ? 1 : walkT)}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.4}
                strokeLinecap="round"
              />
            )}

            {/* Оранжевый портал на (1,0) */}
            {hasOrangePortal && (
              <Ellipse
                cx={originX + p1.wx}
                cy={originY + p1.wy}
                rx={hw * 0.56}
                ry={hh * 0.56}
                fill={SWISS_COLORS.white}
                stroke={SWISS_COLORS.orangePortal}
                strokeWidth={3}
              />
            )}

            {/* Синий портал на (3,0) */}
            {hasBluePortal && (
              <Ellipse
                cx={originX + p3.wx}
                cy={originY + p3.wy}
                rx={hw * 0.56}
                ry={hh * 0.56}
                fill={SWISS_COLORS.white}
                stroke={SWISS_COLORS.bluePortal}
                strokeWidth={3}
              />
            )}

            {/* Парные кабельные муфты после прыжка */}
            {jumped && (
              <G>
                <Rect
                  x={originX + p1.wx - 4.5}
                  y={originY + p1.wy - 4.5}
                  width={9}
                  height={9}
                  fill={SWISS_COLORS.white}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.5}
                />
                <Rect
                  x={originX + p1.wx - 2.3}
                  y={originY + p1.wy - 2.3}
                  width={4.6}
                  height={4.6}
                  fill={SWISS_COLORS.orangePortal}
                />
                <Rect
                  x={originX + p3.wx - 4.5}
                  y={originY + p3.wy - 4.5}
                  width={9}
                  height={9}
                  fill={SWISS_COLORS.white}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.5}
                />
                <Rect
                  x={originX + p3.wx - 2.3}
                  y={originY + p3.wy - 2.3}
                  width={4.6}
                  height={4.6}
                  fill={SWISS_COLORS.bluePortal}
                />
              </G>
            )}

            {renderMiniPlayer(playerFx, 0, originX, originY, stepX, true)}

            {renderTapRipple(originX + p1.wx, originY + p1.wy, tapOrangeTile)}
            {renderTapRipple(originX + p3.wx, originY + p3.wy, tapBlueTile)}
          </Svg>

          {/* Мини-панель кнопок порталов под миникартой */}
          <View style={styles.miniPortalDeck}>
            <View
              style={[
                styles.miniPortalBtn,
                orangeSelected && styles.miniPortalBtnOrangeActive,
                orangeBtnPressing && styles.miniPortalBtnPressed,
              ]}
            >
              <View
                style={[
                  styles.miniPortalDot,
                  {
                    borderColor: orangeSelected
                      ? BOARD_COLORS.white
                      : BOARD_COLORS.orangePortal,
                    backgroundColor: hasOrangePortal
                      ? BOARD_COLORS.orangePortal
                      : 'transparent',
                  },
                ]}
              />
              <Text
                style={[
                  styles.miniPortalLabel,
                  orangeSelected && styles.miniPortalLabelActive,
                ]}
              >
                {t.onboarding.portalMiniOrange}
              </Text>
              {orangeBtnPressing && <View style={styles.miniBtnTapCue} />}
            </View>

            <View
              style={[
                styles.miniPortalBtn,
                blueSelected && styles.miniPortalBtnBlueActive,
                blueBtnPressing && styles.miniPortalBtnPressed,
              ]}
            >
              <View
                style={[
                  styles.miniPortalDot,
                  {
                    borderColor: blueSelected
                      ? BOARD_COLORS.white
                      : BOARD_COLORS.bluePortal,
                    backgroundColor: hasBluePortal
                      ? BOARD_COLORS.bluePortal
                      : 'transparent',
                  },
                ]}
              />
              <Text
                style={[
                  styles.miniPortalLabel,
                  blueSelected && styles.miniPortalLabelActive,
                ]}
              >
                {t.onboarding.portalMiniBlue}
              </Text>
              {blueBtnPressing && <View style={styles.miniBtnTapCue} />}
            </View>
          </View>
        </View>

        <View style={styles.stepIndicatorsRow}>
          {stepLabels.map((label, idx) => {
            const isCurrent = idx === activeStep;
            return (
              <View
                key={`step-${idx}`}
                style={[
                  styles.stepBadge,
                  isCurrent && styles.stepBadgeActive,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.stepBadgeText,
                    isCurrent && styles.stepBadgeTextActive,
                  ]}
                >
                  {label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <ModalShell
      visible={kind !== null}
      title={title}
      onClose={onClose}
      dismissOnBackdrop
      showCloseButton
      maxHeightFraction={0.78}
      bodyContainerStyle={styles.modalBody}
      primaryCloseAction={{
        label: t.onboarding.gotItBtn,
        onPress: onClose,
      }}
    >
      {kind === 'SWIPE' && renderSwipeScene()}
      {kind === 'SPOOL' && renderSpoolScene()}
      {kind === 'PORTAL_GUN' && renderPortalGunScene()}
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    modalBody: {
      padding: SPACING.xl,
    },
    sceneWrap: {
      gap: GAP.lg,
    },
    stageCard: {
      backgroundColor: BOARD_COLORS.paper,
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      overflow: 'hidden',
    },
    captionText: {
      ...TYPOGRAPHY.body,
      color: shell.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    statusPillsRow: {
      flexDirection: 'row',
      gap: GAP.md,
    },
    statusPill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: GAP.tight,
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.md,
      borderWidth: BORDERS.thin,
      borderColor: shell.borderDisabled,
      backgroundColor: shell.surface,
    },
    statusPillActive: {
      borderColor: shell.borderStrong,
      backgroundColor: shell.accentFill,
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    statusPillText: {
      ...TYPOGRAPHY.badge,
      color: shell.textSecondary,
    },
    statusPillTextActive: {
      color: shell.accentText,
    },
    miniPortalDeck: {
      flexDirection: 'row',
      gap: GAP.sm,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderTopWidth: BORDERS.thin,
      borderTopColor: BOARD_COLORS.ink,
      backgroundColor: BOARD_COLORS.white,
    },
    miniPortalBtn: {
      flex: 1,
      position: 'relative',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: GAP.tight,
      paddingVertical: SPACING.xs + 2,
      borderWidth: 1.8,
      borderColor: BOARD_COLORS.ink,
      backgroundColor: BOARD_COLORS.white,
    },
    miniPortalBtnPressed: {
      transform: [{ scale: 0.96 }],
    },
    miniBtnTapCue: {
      position: 'absolute',
      right: 8,
      width: 12,
      height: 12,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: BOARD_COLORS.white,
      backgroundColor: BOARD_COLORS.ink,
      opacity: 0.85,
    },
    miniPortalBtnOrangeActive: {
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    miniPortalBtnBlueActive: {
      backgroundColor: BOARD_COLORS.bluePortal,
    },
    miniPortalDot: {
      width: 11,
      height: 8,
      borderRadius: 5,
      borderWidth: 2,
    },
    miniPortalLabel: {
      ...TYPOGRAPHY.badge,
      color: BOARD_COLORS.ink,
    },
    miniPortalLabelActive: {
      color: BOARD_COLORS.white,
    },
    stepIndicatorsRow: {
      gap: GAP.tight,
    },
    stepBadge: {
      paddingVertical: SPACING.xs + 1,
      paddingHorizontal: SPACING.md,
      borderWidth: BORDERS.thin,
      borderColor: shell.borderDisabled,
      backgroundColor: shell.surface,
    },
    stepBadgeActive: {
      borderColor: shell.borderStrong,
      backgroundColor: shell.accentFill,
    },
    stepBadgeText: {
      ...TYPOGRAPHY.caption,
      color: shell.textSecondary,
      textAlign: 'center',
    },
    stepBadgeTextActive: {
      color: shell.accentText,
      fontWeight: '800',
    },
  });
}
