import React from 'react';
import { G, Line, Path, Rect } from 'react-native-svg';
import { RepeaterNode } from '../../../types/game';
import { SWISS_COLORS } from '../../../theme/swissTheme';
import { gridToWorld } from '../isoMath';

export interface RepeaterNodeSvgProps {
  readonly repeater: RepeaterNode;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
}

/**
 * Отрисовка репитера в виде плоской швейцарской вилки/розетки (контур `#111111`):
 * - не подключён: вилка сдвинута влево и разомкнута, между вилкой и розеткой виден разрыв со штрихами;
 * - подключён: вилка плотно состыкована с розеткой в единый непрерывный контур.
 */
export const RepeaterNodeSvg: React.FC<RepeaterNodeSvgProps> = ({
  repeater,
  baseStepX,
  hw,
  hh,
}) => {
  const { wx: cx, wy: cy } = gridToWorld(
    repeater.pos.x,
    repeater.pos.y,
    baseStepX,
  );
  const bh = Math.max(4.4, hh * 0.34);
  const pinDy = bh * 0.44;
  const cordLen = hw * 0.13;

  if (repeater.isConnected) {
    // Состыкованная вилка и розетка: единый непрерывный контур `#111111` без разрыва
    const halfW = hw * 0.36;
    const leftX = cx - halfW;
    const rightX = cx + halfW;
    const stepX = hw * 0.14;
    const collarY = bh * 0.72;
    const joinedPath = [
      `M ${(leftX - stepX).toFixed(2)} ${(cy - collarY).toFixed(2)}`,
      `L ${leftX.toFixed(2)} ${(cy - collarY).toFixed(2)}`,
      `L ${leftX.toFixed(2)} ${(cy - bh).toFixed(2)}`,
      `L ${rightX.toFixed(2)} ${(cy - bh).toFixed(2)}`,
      `L ${rightX.toFixed(2)} ${(cy - collarY).toFixed(2)}`,
      `L ${(rightX + stepX).toFixed(2)} ${(cy - collarY).toFixed(2)}`,
      `L ${(rightX + stepX).toFixed(2)} ${(cy + collarY).toFixed(2)}`,
      `L ${rightX.toFixed(2)} ${(cy + collarY).toFixed(2)}`,
      `L ${rightX.toFixed(2)} ${(cy + bh).toFixed(2)}`,
      `L ${leftX.toFixed(2)} ${(cy + bh).toFixed(2)}`,
      `L ${leftX.toFixed(2)} ${(cy + collarY).toFixed(2)}`,
      `L ${(leftX - stepX).toFixed(2)} ${(cy + collarY).toFixed(2)}`,
      'Z',
    ].join(' ');

    return (
      <G>
        <Line
          x1={leftX - stepX - cordLen}
          y1={cy}
          x2={leftX - stepX}
          y2={cy}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2.2}
          strokeLinecap="square"
        />
        <Line
          x1={rightX + stepX}
          y1={cy}
          x2={rightX + stepX + cordLen}
          y2={cy}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2.2}
          strokeLinecap="square"
        />
        <Path
          d={joinedPath}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2.1}
          strokeLinejoin="miter"
        />
        <Line
          x1={cx}
          y1={cy - bh}
          x2={cx}
          y2={cy + bh}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.7}
        />
      </G>
    );
  }

  // Не подключён: вилка сдвинута влево с укороченными штырьками, справа розетка
  const gapHalf = hw * 0.145;
  const plugW = hw * 0.25;
  const sockW = hw * 0.25;
  const plugRight = cx - gapHalf;
  const plugLeft = plugRight - plugW;
  const sockLeft = cx + gapHalf;
  const sockRight = sockLeft + sockW;
  const prongLen = hw * 0.095;
  const gapCenter = (plugRight + prongLen + sockLeft) * 0.5;
  const tickSpread = hw * 0.065;
  const tickInnerY = bh + 1.1;
  const tickOuterY = bh + 3.6;

  return (
    <G>
      <Line
        x1={plugLeft - cordLen}
        y1={cy}
        x2={plugLeft}
        y2={cy}
        stroke={SWISS_COLORS.ink}
        strokeWidth={2}
        strokeLinecap="square"
      />
      <Line
        x1={sockRight}
        y1={cy}
        x2={sockRight + cordLen}
        y2={cy}
        stroke={SWISS_COLORS.ink}
        strokeWidth={2}
        strokeLinecap="square"
      />

      <Rect
        x={plugLeft}
        y={cy - bh}
        width={plugW}
        height={bh * 2}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.9}
      />
      <Line
        x1={plugRight}
        y1={cy - pinDy}
        x2={plugRight + prongLen}
        y2={cy - pinDy}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.85}
        strokeLinecap="square"
      />
      <Line
        x1={plugRight}
        y1={cy + pinDy}
        x2={plugRight + prongLen}
        y2={cy + pinDy}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.85}
        strokeLinecap="square"
      />

      <Rect
        x={sockLeft}
        y={cy - bh}
        width={sockW}
        height={bh * 2}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.9}
      />
      <Line
        x1={sockLeft}
        y1={cy - pinDy}
        x2={sockLeft + sockW * 0.34}
        y2={cy - pinDy}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.7}
        strokeLinecap="square"
      />
      <Line
        x1={sockLeft}
        y1={cy + pinDy}
        x2={sockLeft + sockW * 0.34}
        y2={cy + pinDy}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.7}
        strokeLinecap="square"
      />

      {/* Штрихи разрыва сверху и снизу между вилкой и розеткой */}
      <Line
        x1={gapCenter - tickSpread}
        y1={cy - tickOuterY}
        x2={gapCenter - tickSpread * 0.25}
        y2={cy - tickInnerY}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.45}
        strokeLinecap="square"
      />
      <Line
        x1={gapCenter + tickSpread}
        y1={cy - tickOuterY}
        x2={gapCenter + tickSpread * 0.25}
        y2={cy - tickInnerY}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.45}
        strokeLinecap="square"
      />
      <Line
        x1={gapCenter - tickSpread}
        y1={cy + tickOuterY}
        x2={gapCenter - tickSpread * 0.25}
        y2={cy + tickInnerY}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.45}
        strokeLinecap="square"
      />
      <Line
        x1={gapCenter + tickSpread}
        y1={cy + tickOuterY}
        x2={gapCenter + tickSpread * 0.25}
        y2={cy + tickInnerY}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.45}
        strokeLinecap="square"
      />
    </G>
  );
};
