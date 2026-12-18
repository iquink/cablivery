import React from 'react';
import { Circle, Ellipse, G, Line, Polygon, Rect } from 'react-native-svg';
import { EliminatedMonsterInfo } from '../../../types/game';
import { BOARD_COLORS } from '../../../theme/swissTheme';
import { getCubeGeometry, pointsAttr } from '../isoMath';

export interface HologramDissolveSvgProps {
  readonly eliminated: EliminatedMonsterInfo;
  /** Нормализованный прогресс растворения `0..1`. */
  readonly progress: number;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
}

/** Длительность эффекта цифровых помех и исчезновения голограммы (мс). */
export const HOLOGRAM_DISSOLVE_MS = 400;

/**
 * Единый визуальный эффект уничтожения часового (`SENTRY`) и охотника (`HUNTER`) сбоку/сзади:
 * горизонтальные полосы цифровых помех, мерцающий каркас голограммы и рассыпающиеся фрагменты,
 * плавно поднимающиеся вверх и исчезающие за `HOLOGRAM_DISSOLVE_MS`.
 */
export const HologramDissolveSvg: React.FC<HologramDissolveSvgProps> = ({
  eliminated,
  progress,
  baseStepX,
  hw,
  hh,
}) => {
  if (progress >= 1) {
    return null;
  }

  const g = getCubeGeometry(eliminated.pos, baseStepX, hw, hh);
  const fade = Math.max(0, 1 - progress);
  // Быстрое цифровое мерцание (чередование фаз помех без плавного затухания «в туман»)
  const flickerPhase = Math.floor(progress * 11);
  const jitterSign = flickerPhase % 2 === 0 ? 1 : -1;
  const glitchShift = (1.5 + progress * 4.5) * jitterSign;
  const liftY = progress * g.wallH * 0.65;
  const bodyCenterY = g.topMidY + g.wallH * 0.42 - liftY;
  const isSentry = eliminated.kind === 'SENTRY';

  // Горизонтальные полосы цифровых помех (scanline slices)
  const sliceOffsets = [-0.42, -0.18, 0.06, 0.28, 0.48];
  const primaryGlow = '#27E09B';
  const cyanAccent = '#00D4FF';

  return (
    <G opacity={fade * (flickerPhase % 3 === 0 ? 0.96 : 0.72)}>
      {/* Остаточное голографическое кольцо на полу */}
      <Ellipse
        cx={g.cx}
        cy={g.cy + hh * 0.04}
        rx={g.cw * (0.95 + progress * 0.28)}
        ry={g.ch * (0.95 + progress * 0.28)}
        fill={primaryGlow}
        fillOpacity={0.14 * fade}
        stroke={cyanAccent}
        strokeWidth={1.6}
        strokeDasharray="3,2.5"
        strokeOpacity={0.85 * fade}
      />

      {/* Полупрозрачный растворяющийся силуэт (круг для SENTRY, куб для HUNTER) */}
      {isSentry ? (
        <G transform={`translate(${(glitchShift * 0.45).toFixed(2)}, ${(-liftY).toFixed(2)})`}>
          <Ellipse
            cx={g.cx}
            cy={g.topMidY + g.wallH * 0.14}
            rx={g.cw * 0.86}
            ry={g.ch * 0.86}
            fill={primaryGlow}
            fillOpacity={0.22 * fade}
            stroke={BOARD_COLORS.hunterCalmTop}
            strokeWidth={1.6}
            strokeDasharray="4,2"
          />
          <Ellipse
            cx={g.cx - glitchShift * 0.6}
            cy={g.topMidY + g.wallH * 0.54}
            rx={g.cw * 0.82}
            ry={g.ch * 0.82}
            fill="none"
            stroke={cyanAccent}
            strokeWidth={1.3}
            strokeDasharray="2.5,2.5"
          />
        </G>
      ) : (
        <G transform={`translate(${(glitchShift * 0.45).toFixed(2)}, ${(-liftY).toFixed(2)})`}>
          <Polygon
            points={pointsAttr(g.topFace)}
            fill={primaryGlow}
            fillOpacity={0.22 * fade}
            stroke={cyanAccent}
            strokeWidth={1.5}
            strokeDasharray="4,2.5"
          />
          <Polygon
            points={pointsAttr(g.leftFace)}
            fill={BOARD_COLORS.hunterCalmLeft}
            fillOpacity={0.18 * fade}
            stroke={primaryGlow}
            strokeWidth={1.2}
            strokeDasharray="3,2.5"
          />
          <Polygon
            points={pointsAttr(g.rightFace)}
            fill={BOARD_COLORS.hunterCalmRight}
            fillOpacity={0.14 * fade}
            stroke={cyanAccent}
            strokeWidth={1.2}
            strokeDasharray="3,2.5"
          />
        </G>
      )}

      {/* Полосы цифровых помех со знакопеременным горизонтальным смещением */}
      {sliceOffsets.map((ratio, idx) => {
        const y = bodyCenterY + ratio * g.wallH * 1.1;
        const dir = idx % 2 === 0 ? 1 : -1;
        const sliceW = g.cw * (1.28 - Math.abs(ratio) * 0.65);
        const offsetX = dir * glitchShift * (0.65 + (idx % 3) * 0.35);
        const h = Math.max(1.5, g.wallH * 0.085);
        return (
          <Rect
            key={`glitch-slice-${idx}`}
            x={g.cx - sliceW * 0.5 + offsetX}
            y={y}
            width={sliceW}
            height={h}
            fill={idx % 2 === 0 ? cyanAccent : primaryGlow}
            fillOpacity={0.82 * fade}
          />
        );
      })}

      {/* Тонкие белые линии срыва синхронизации */}
      <Line
        x1={g.cx - g.cw * 0.9 + glitchShift}
        y1={bodyCenterY - g.wallH * 0.14}
        x2={g.cx + g.cw * 0.75 + glitchShift}
        y2={bodyCenterY - g.wallH * 0.14}
        stroke={BOARD_COLORS.white}
        strokeWidth={1.2}
        strokeOpacity={0.9 * fade}
      />
      <Line
        x1={g.cx - g.cw * 0.7 - glitchShift}
        y1={bodyCenterY + g.wallH * 0.22}
        x2={g.cx + g.cw * 0.85 - glitchShift}
        y2={bodyCenterY + g.wallH * 0.22}
        stroke={BOARD_COLORS.white}
        strokeWidth={1.1}
        strokeOpacity={0.85 * fade}
      />

      {/* Разлетающиеся пиксели-осколки голограммы */}
      {[
        [-0.7, -0.5],
        [0.65, -0.62],
        [-0.42, -0.88],
        [0.35, -0.32],
        [0.05, -0.96],
      ].map(([dx, dy], idx) => (
        <Circle
          key={`glitch-shard-${idx}`}
          cx={g.cx + dx * g.cw * (0.9 + progress * 0.7)}
          cy={g.topMidY + dy * g.wallH * (0.45 + progress * 0.9)}
          r={Math.max(1.3, g.cw * 0.09 * fade)}
          fill={idx % 2 === 0 ? cyanAccent : BOARD_COLORS.white}
          fillOpacity={0.9 * fade}
        />
      ))}
    </G>
  );
};
