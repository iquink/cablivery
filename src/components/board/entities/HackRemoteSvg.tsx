import React from 'react';
import { Circle, Ellipse, G, Line, Path, Polygon } from 'react-native-svg';
import { GridPos } from '../../../types/game';
import { SWISS_COLORS } from '../../../theme/swissTheme';
import { gridToWorld, pointsAttr } from '../isoMath';

export interface HackRemoteSvgProps {
  readonly pos: GridPos;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
}

/**
 * Объёмный изометрический одноразовый радиопульт взлома монстров в эстетике Swiss minimalism:
 * графитовый корпус, вертикальная антенна с красным радиоимпульсом и сигнальная кнопка взлома.
 */
export const HackRemoteSvg: React.FC<HackRemoteSvgProps> = ({
  pos,
  baseStepX,
  hw,
  hh,
}) => {
  const { wx: cx, wy: cy } = gridToWorld(pos.x, pos.y, baseStepX);
  const bw = hw * 0.34;
  const bh = hh * 0.34;
  const bodyH = Math.max(5.5, hw * 0.19);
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

  const antX = cx + bw * 0.28;
  const antBaseY = topY - bh * 0.24;
  const antTopY = antBaseY - Math.max(8, hw * 0.32);

  return (
    <G>
      {/* Опорная тень */}
      <Ellipse
        cx={cx}
        cy={baseY + hh * 0.05}
        rx={bw * 1.12}
        ry={bh * 1.12}
        fill={SWISS_COLORS.ink}
        fillOpacity={0.18}
      />

      {/* Корпус радиопульта */}
      <Polygon
        points={pointsAttr(leftFace)}
        fill={SWISS_COLORS.ink}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(rightFace)}
        fill="#32353D"
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(topFace)}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />

      {/* Красная кнопка передачи сигнала на верхней панели */}
      <Circle
        cx={cx - bw * 0.16}
        cy={topY + bh * 0.08}
        r={Math.max(2.6, bw * 0.26)}
        fill={SWISS_COLORS.hunterPathLine}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.2}
      />

      {/* Антенна и радиоволны */}
      <Line
        x1={antX}
        y1={antBaseY}
        x2={antX}
        y2={antTopY}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      <Circle
        cx={antX}
        cy={antTopY}
        r={Math.max(1.8, bw * 0.16)}
        fill={SWISS_COLORS.hunterPathLine}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1}
      />
      <Path
        d={`M ${(antX - 4.5).toFixed(1)} ${(antTopY - 2).toFixed(1)} Q ${antX.toFixed(1)} ${(antTopY - 6.5).toFixed(1)} ${(antX + 4.5).toFixed(1)} ${(antTopY - 2).toFixed(1)}`}
        fill="none"
        stroke={SWISS_COLORS.hunterPathLine}
        strokeWidth={1.4}
        strokeLinecap="round"
      />
    </G>
  );
};
