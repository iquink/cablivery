import React from 'react';
import { Circle, Ellipse, G, Line, Polygon } from 'react-native-svg';
import { GridPos } from '../../../types/game';
import { SWISS_COLORS } from '../../../theme/swissTheme';
import { gridToWorld, pointsAttr } from '../isoMath';

export interface InvisibilityPickupSvgProps {
  readonly pos: GridPos;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
}

/**
 * Подбираемый объёмный бонус невидимости на 1 ход («ниндзя») в стиле Swiss minimalism:
 * чёрный изометрический знак-маска с узкой белой прорезью глаз и двумя лентами повязки.
 */
export const InvisibilityPickupSvg: React.FC<InvisibilityPickupSvgProps> = ({
  pos,
  baseStepX,
  hw,
  hh,
}) => {
  const { wx: cx, wy: cy } = gridToWorld(pos.x, pos.y, baseStepX);
  const bw = hw * 0.36;
  const bh = hh * 0.36;
  const bodyH = Math.max(6, hw * 0.21);
  const baseY = cy + hh * 0.04;
  const topY = baseY - bodyH;

  const topFace: [number, number][] = [
    [cx, topY - bh],
    [cx + bw, topY],
    [cx, topY + bh],
    [cx - bw, topY],
  ];
  const leftFace: [number, number][] = [
    [cx - bw, topY],
    [cx, topY + bh],
    [cx, baseY + bh],
    [cx - bw, baseY],
  ];
  const rightFace: [number, number][] = [
    [cx, topY + bh],
    [cx + bw, topY],
    [cx + bw, baseY],
    [cx, baseY + bh],
  ];

  return (
    <G>
      {/* Опорная тень */}
      <Ellipse
        cx={cx}
        cy={baseY + hh * 0.05}
        rx={bw * 1.15}
        ry={bh * 1.15}
        fill={SWISS_COLORS.ink}
        fillOpacity={0.2}
      />

      {/* Хвостики повязки ниндзя за корпусом */}
      <Line
        x1={cx - bw * 0.85}
        y1={topY - bh * 0.1}
        x2={cx - bw * 1.48}
        y2={topY - bh * 0.55}
        stroke={SWISS_COLORS.ink}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Line
        x1={cx - bw * 0.85}
        y1={topY + bh * 0.12}
        x2={cx - bw * 1.42}
        y2={topY + bh * 0.34}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.8}
        strokeLinecap="round"
      />

      {/* Тёмный объёмный блок маски */}
      <Polygon
        points={pointsAttr(leftFace)}
        fill={SWISS_COLORS.ink}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(rightFace)}
        fill="#272A32"
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(topFace)}
        fill={SWISS_COLORS.ink}
        stroke={SWISS_COLORS.white}
        strokeWidth={1.1}
        strokeLinejoin="round"
      />

      {/* Светлая полоса прорези маски и два сфокусированных глаза */}
      <Polygon
        points={pointsAttr([
          [cx - bw * 0.62, topY + bh * 0.14],
          [cx + bw * 0.62, topY + bh * 0.14],
          [cx + bw * 0.42, topY + bh * 0.62],
          [cx - bw * 0.42, topY + bh * 0.62],
        ])}
        fill={SWISS_COLORS.white}
      />
      <Circle
        cx={cx - bw * 0.22}
        cy={topY + bh * 0.38}
        r={Math.max(1.3, bw * 0.12)}
        fill={SWISS_COLORS.ink}
      />
      <Circle
        cx={cx + bw * 0.22}
        cy={topY + bh * 0.38}
        r={Math.max(1.3, bw * 0.12)}
        fill={SWISS_COLORS.ink}
      />
    </G>
  );
};
