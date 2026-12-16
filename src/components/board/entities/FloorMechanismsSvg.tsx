import React from 'react';
import { G, Line, Path, Polygon } from 'react-native-svg';
import { GridPos, PressurePlate, SignalChannel } from '../../../types/game';
import {
  CHANNEL_COLORS,
  CHANNEL_SIDE_COLORS,
  SWISS_COLORS,
} from '../../../theme/swissTheme';
import {
  BRIDGE_HALF_WIDTH,
  diamondPoints,
  getBarrierBaseCorners,
  gridToWorld,
  pointsAttr,
  TILE_RATIO,
} from '../isoMath';

/**
 * Геометрический глиф буквы канала `A / B / C` на чистых SVG-линиях `<Path>`.
 * Не зависит от системных шрифтов платформы и одинаково центрируется в любом масштабе.
 */
export function renderChannelGlyph(
  cx: number,
  cy: number,
  halfSize: number,
  channel: SignalChannel,
  strokeColor: string,
  strokeWidth = 1.4,
): React.ReactElement {
  const w = halfSize * 0.78;
  const h = halfSize;

  if (channel === 'A') {
    const d = `M ${(cx - w).toFixed(2)} ${(cy + h).toFixed(2)} L ${cx.toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx + w).toFixed(2)} ${(cy + h).toFixed(2)} M ${(cx - w * 0.58).toFixed(2)} ${(cy + h * 0.28).toFixed(2)} L ${(cx + w * 0.58).toFixed(2)} ${(cy + h * 0.28).toFixed(2)}`;
    return (
      <Path
        d={d}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }

  if (channel === 'B') {
    const d = `M ${(cx - w * 0.75).toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx + w * 0.35).toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx + w * 0.72).toFixed(2)} ${(cy - h * 0.52).toFixed(2)} L ${(cx + w * 0.35).toFixed(2)} ${cy.toFixed(2)} L ${(cx - w * 0.75).toFixed(2)} ${cy.toFixed(2)} M ${(cx + w * 0.35).toFixed(2)} ${cy.toFixed(2)} L ${(cx + w * 0.78).toFixed(2)} ${(cy + h * 0.52).toFixed(2)} L ${(cx + w * 0.35).toFixed(2)} ${(cy + h).toFixed(2)} L ${(cx - w * 0.75).toFixed(2)} ${(cy + h).toFixed(2)} Z`;
    return (
      <Path
        d={d}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }

  const d = `M ${(cx + w * 0.72).toFixed(2)} ${(cy - h * 0.65).toFixed(2)} L ${(cx + w * 0.28).toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx - w * 0.42).toFixed(2)} ${(cy - h).toFixed(2)} L ${(cx - w * 0.78).toFixed(2)} ${(cy - h * 0.45).toFixed(2)} L ${(cx - w * 0.78).toFixed(2)} ${(cy + h * 0.45).toFixed(2)} L ${(cx - w * 0.42).toFixed(2)} ${(cy + h).toFixed(2)} L ${(cx + w * 0.28).toFixed(2)} ${(cy + h).toFixed(2)} L ${(cx + w * 0.72).toFixed(2)} ${(cy + h * 0.65).toFixed(2)}`;
  return (
    <Path
      d={d}
      fill="none"
      stroke={strokeColor}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

export interface BridgeSvgProps {
  readonly a: GridPos;
  readonly axis: 'X' | 'Y';
  readonly barrierChannel: SignalChannel | null;
  readonly baseStepX: number;
  readonly baseStepY: number;
  readonly bridgeDepth: number;
}

/** Пешеходный мостик между соседними плитками (опционально с утопленным пазом барьера канала `A/B/C`). */
export const BridgeSvg: React.FC<BridgeSvgProps> = ({
  a,
  axis,
  barrierChannel,
  baseStepX,
  baseStepY,
  bridgeDepth,
}) => {
  const { wx: ax, wy: ay } = gridToWorld(a.x, a.y, baseStepX);
  const t0 = TILE_RATIO * 0.5;
  const t1 = 1 - TILE_RATIO * 0.5;
  const bw = BRIDGE_HALF_WIDTH;

  const barrierCorners = barrierChannel
    ? getBarrierBaseCorners(a, axis, baseStepX)
    : null;
  const chanColor = barrierChannel ? CHANNEL_COLORS[barrierChannel] : null;

  const recessedSlot =
    barrierCorners && chanColor ? (
      <Polygon
        points={pointsAttr([
          barrierCorners.c0,
          barrierCorners.c1,
          barrierCorners.c2,
          barrierCorners.c3,
        ])}
        fill={chanColor}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.35}
        strokeLinejoin="round"
      />
    ) : null;

  const p1: [number, number] =
    axis === 'X'
      ? [ax + (t0 - bw) * baseStepX, ay + (t0 + bw) * baseStepY]
      : [ax + (-t0 - bw) * baseStepX, ay + (t0 - bw) * baseStepY];
  const p2: [number, number] =
    axis === 'X'
      ? [ax + (t0 + bw) * baseStepX, ay + (t0 - bw) * baseStepY]
      : [ax + (-t0 + bw) * baseStepX, ay + (t0 + bw) * baseStepY];
  const p3: [number, number] =
    axis === 'X'
      ? [ax + (t1 + bw) * baseStepX, ay + (t1 - bw) * baseStepY]
      : [ax + (-t1 + bw) * baseStepX, ay + (t1 + bw) * baseStepY];
  const p4: [number, number] =
    axis === 'X'
      ? [ax + (t1 - bw) * baseStepX, ay + (t1 + bw) * baseStepY]
      : [ax + (-t1 - bw) * baseStepX, ay + (t1 - bw) * baseStepY];

  // Видимая передняя тень торца мостика зависит от направления ребра в изометрии
  const shadowStart = axis === 'X' ? p1 : p2;
  const shadowEnd = axis === 'X' ? p4 : p3;
  const sideShadow: [number, number][] = [
    shadowStart,
    shadowEnd,
    [shadowEnd[0], shadowEnd[1] + bridgeDepth],
    [shadowStart[0], shadowStart[1] + bridgeDepth],
  ];

  return (
    <G>
      <Polygon
        points={pointsAttr(sideShadow)}
        fill={SWISS_COLORS.ink}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <Polygon points={pointsAttr([p1, p2, p3, p4])} fill={SWISS_COLORS.white} />
      <Line
        x1={p1[0]}
        y1={p1[1]}
        x2={p4[0]}
        y2={p4[1]}
        stroke={SWISS_COLORS.ink}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Line
        x1={p2[0]}
        y1={p2[1]}
        x2={p3[0]}
        y2={p3[1]}
        stroke={SWISS_COLORS.ink}
        strokeWidth={2}
        strokeLinecap="round"
      />
      {recessedSlot}
    </G>
  );
};

export interface PressurePlateSvgProps {
  readonly plate: PressurePlate;
  readonly pressProgress: number;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
}

/** Нажимная кнопка канала `A/B/C` с анимированной глубиной утапливания `pressProgress ∈ [0..1]`. */
export const PressurePlateSvg: React.FC<PressurePlateSvgProps> = ({
  plate,
  pressProgress,
  baseStepX,
  hw,
  hh,
}) => {
  const { wx: cx, wy: cy } = gridToWorld(plate.pos.x, plate.pos.y, baseStepX);
  const chColor = CHANNEL_COLORS[plate.channel];
  const sideColor = CHANNEL_SIDE_COLORS[plate.channel];

  const outerHw = hw * 0.46;
  const outerHh = hh * 0.46;
  const capHw = hw * 0.35;
  const capHh = hh * 0.35;

  const maxLift = Math.max(3.4, hh * 0.24);
  const lift = maxLift * (1 - pressProgress);
  const capCy = cy - lift;

  const capTop = diamondPoints(cx, capCy, capHw, capHh);
  const leftSkirt: [number, number][] = [
    [cx - capHw, capCy],
    [cx, capCy + capHh],
    [cx, cy + capHh],
    [cx - capHw, cy],
  ];
  const rightSkirt: [number, number][] = [
    [cx, capCy + capHh],
    [cx + capHw, capCy],
    [cx + capHw, cy],
    [cx, cy + capHh],
  ];

  const isFullyDown = pressProgress > 0.75;

  return (
    <G>
      <Polygon
        points={pointsAttr(diamondPoints(cx, cy, outerHw, outerHh))}
        fill={SWISS_COLORS.subtleSide}
        stroke={chColor}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(
          diamondPoints(cx, cy, outerHw * 0.84, outerHh * 0.84),
        )}
        fill={SWISS_COLORS.ink}
        fillOpacity={0.18}
      />

      {lift > 0.35 && (
        <G>
          <Polygon
            points={pointsAttr(leftSkirt)}
            fill={sideColor}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
          <Polygon
            points={pointsAttr(rightSkirt)}
            fill={SWISS_COLORS.ink}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
        </G>
      )}

      <Polygon
        points={pointsAttr(capTop)}
        fill={isFullyDown ? chColor : SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(diamondPoints(cx, capCy, capHw * 0.72, capHh * 0.72))}
        fill="none"
        stroke={isFullyDown ? SWISS_COLORS.ink : chColor}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      {renderChannelGlyph(
        cx,
        capCy,
        Math.max(2.6, capHh * 0.32),
        plate.channel,
        SWISS_COLORS.ink,
        1.35,
      )}
    </G>
  );
};
