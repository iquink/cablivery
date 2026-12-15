import React from 'react';
import {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Polyline,
  Rect,
} from 'react-native-svg';
import {
  CableSegment,
  CrateEntity,
  EditorTool,
  GridPos,
  PortalColor,
  PortalPair,
  PressurePlate,
  RepeaterNode,
  SignalChannel,
  StudioMode,
} from '../../types/game';
import {
  CHANNEL_COLORS,
  CHANNEL_SIDE_COLORS,
  SWISS_COLORS,
} from '../../theme/swissTheme';
import {
  getPressurePlateAt,
  hasCableJackAt,
  hasTile,
  posKey,
  samePos,
} from '../../core';
import {
  BRIDGE_HALF_WIDTH,
  diamondPoints,
  getBarrierBaseCorners,
  gridToWorld,
  pointsAttr,
  TILE_RATIO,
} from './isoMath';
import {
  AdjacentTilePair,
  GroundRenderItem,
  SignalWireTrace,
} from './sceneGraph';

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

export interface GroundLayerSvgProps {
  readonly mode: StudioMode;
  readonly activeEditorTool: EditorTool;
  readonly baseStepX: number;
  readonly baseStepY: number;
  readonly hw: number;
  readonly hh: number;
  readonly slabDepth: number;
  readonly bridgeDepth: number;
  readonly tiles: readonly GridPos[];
  readonly emptyEditSlots: readonly GridPos[];
  readonly groundItems: readonly GroundRenderItem[];
  readonly adjacentTilePairs: readonly AdjacentTilePair[];
  readonly signalWireLines: readonly SignalWireTrace[];
  readonly sortedPressurePlates: readonly PressurePlate[];
  readonly pressurePlates: readonly PressurePlate[];
  readonly sortedRepeaters: readonly RepeaterNode[];
  readonly crates: readonly CrateEntity[];
  readonly activeChannels: Readonly<Record<SignalChannel, boolean>>;
  readonly mechanismAnim: Readonly<Record<string, number>>;
  readonly mechanismTargets: Readonly<Record<string, number>>;
  readonly playerStart: GridPos | null;
  readonly exitPos: GridPos | null;
  readonly exitChannel: SignalChannel | null;
  readonly isExitLocked: boolean;
  readonly portals: PortalPair;
  readonly selectedPortalColor: PortalColor | null;
  readonly validPortalTargets: readonly GridPos[];
  readonly selectedEdgeStart: GridPos | null;
  readonly cablePath: readonly CableSegment[];
  readonly cableJacks: readonly GridPos[];
  readonly cabledNodePositions: readonly GridPos[];
  /** Яркие красные маршруты преследования активных багов-охотников в режиме `PLAY`. */
  readonly hunterChasePaths?: readonly (readonly GridPos[])[];
  readonly isVictory?: boolean;
  readonly victoryStandPos?: GridPos | null;
  readonly victoryCableProgress?: number;
}

/**
 * Отрисовка плоских и напольных слоёв изометрической сцены (слои 1–7):
 * пустые слоты конструктора, плитки пола с базой сервера `EXIT` и порталами, мостики с пазами барьеров,
 * сигнальные трассы `EDIT`, нажимные плиты, подсветка целей портальной пушки, кабельная линия
 * с муфтами, розетки-репитеры и интерактивные бейджи инструмента `Bridge`.
 */
export const GroundLayerSvg: React.FC<GroundLayerSvgProps> = ({
  mode,
  activeEditorTool,
  baseStepX,
  baseStepY,
  hw,
  hh,
  slabDepth,
  bridgeDepth,
  tiles,
  emptyEditSlots,
  groundItems,
  adjacentTilePairs,
  signalWireLines,
  sortedPressurePlates,
  pressurePlates,
  sortedRepeaters,
  crates,
  activeChannels,
  mechanismAnim,
  mechanismTargets,
  playerStart,
  exitPos,
  exitChannel,
  isExitLocked,
  portals,
  selectedPortalColor,
  validPortalTargets,
  selectedEdgeStart,
  cablePath,
  cableJacks,
  cabledNodePositions,
  hunterChasePaths = [],
  isVictory = false,
  victoryStandPos = null,
  victoryCableProgress = 1,
}) => {
  // Клетки, где деревянный ящик закрывает розетку-репитер: скрываем саму розетку под ящиком
  // и не подсвечиваем плитку серым, пока репитер закрыт ящиком.
  const repeaterOccupiedKeys = new Set<string>();
  for (const rep of sortedRepeaters) {
    if (crates.some((c) => samePos(c.pos, rep.pos))) {
      repeaterOccupiedKeys.add(posKey(rep.pos));
    }
  }

  const renderTileNode = (pos: GridPos) => {
    const { wx: cx, wy: cy } = gridToWorld(pos.x, pos.y, baseStepX);
    const topFace = diamondPoints(cx, cy, hw, hh);
    const slabBase: [number, number][] = [
      [cx - hw, cy],
      [cx, cy + hh],
      [cx + hw, cy],
      [cx + hw, cy + slabDepth],
      [cx, cy + hh + slabDepth],
      [cx - hw, cy + slabDepth],
    ];

    const isExit = samePos(pos, exitPos);
    const isOrangePortal = samePos(pos, portals.orange);
    const isBluePortal = samePos(pos, portals.blue);
    const isEdgeSelected =
      mode === 'EDIT' &&
      activeEditorTool === 'EDGE' &&
      samePos(pos, selectedEdgeStart);

    const exitChanColor = exitChannel ? CHANNEL_COLORS[exitChannel] : null;
    const exitChanActive =
      exitChannel !== null && (mode === 'EDIT' || activeChannels[exitChannel]);

    return (
      <G key={`tile-${pos.x}-${pos.y}`}>
        <Polygon
          points={pointsAttr(slabBase)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(topFace)}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {isEdgeSelected && (
          <Polygon
            points={pointsAttr(diamondPoints(cx, cy, hw * 0.78, hh * 0.78))}
            fill="none"
            stroke={SWISS_COLORS.orangePortal}
            strokeWidth={2}
          />
        )}

        {isExit && (
          <G>
            {/* Посадочная площадка под сервер выхода и опциональная привязка к каналу A/B/C */}
            {exitChanColor && (
              <G>
                <Polygon
                  points={pointsAttr(
                    diamondPoints(cx, cy, hw * 0.8, hh * 0.8),
                  )}
                  fill={exitChanColor}
                  fillOpacity={exitChanActive ? 0.16 : 0.06}
                  stroke={exitChanColor}
                  strokeWidth={2.2}
                  strokeDasharray={exitChanActive ? undefined : '4,2.5'}
                  strokeLinejoin="miter"
                />
                {/* Бейдж канала вынесен к переднему углу плитки, чтобы корпус сервера его не перекрывал */}
                <Circle
                  cx={cx}
                  cy={cy + hh * 0.62}
                  r={Math.max(4.4, hw * 0.145)}
                  fill={exitChanColor}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.4}
                />
                {exitChannel &&
                  renderChannelGlyph(
                    cx,
                    cy + hh * 0.62,
                    Math.max(2.2, hw * 0.075),
                    exitChannel,
                    SWISS_COLORS.ink,
                    1.2,
                  )}
              </G>
            )}

            <Polygon
              points={pointsAttr(
                diamondPoints(cx, cy + hh * 0.04, hw * 0.56, hh * 0.56),
              )}
              fill={
                isExitLocked ? SWISS_COLORS.lockedFill : SWISS_COLORS.white
              }
              stroke={
                isExitLocked ? SWISS_COLORS.lockedStroke : SWISS_COLORS.ink
              }
              strokeWidth={1.7}
              strokeDasharray={isExitLocked ? '4,3' : undefined}
              strokeLinejoin="miter"
            />
            {isExitLocked && (
              /* Закрытые створки люка серверной шахты, пока выход заблокирован */
              <Line
                x1={cx - hw * 0.34}
                y1={cy + hh * 0.04}
                x2={cx + hw * 0.34}
                y2={cy + hh * 0.04}
                stroke={SWISS_COLORS.lockedStroke}
                strokeWidth={1.4}
                strokeDasharray="3,2"
              />
            )}
          </G>
        )}

        {(isOrangePortal || isBluePortal) && (
          <G>
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.62}
              ry={hh * 0.62}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={5.2}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.62}
              ry={hh * 0.62}
              fill="none"
              stroke={
                isOrangePortal
                  ? SWISS_COLORS.orangePortal
                  : SWISS_COLORS.bluePortal
              }
              strokeWidth={3}
            />
            <Ellipse
              cx={cx}
              cy={cy}
              rx={hw * 0.46}
              ry={hh * 0.46}
              fill="none"
              stroke={
                isOrangePortal
                  ? SWISS_COLORS.orangePortal
                  : SWISS_COLORS.bluePortal
              }
              strokeWidth={1.3}
              strokeDasharray="3,2"
            />
          </G>
        )}
      </G>
    );
  };

  const renderBridge = (
    a: GridPos,
    b: GridPos,
    axis: 'X' | 'Y',
    barrierChannel: SignalChannel | null,
  ) => {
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

    if (axis === 'X') {
      const pA1: [number, number] = [
        ax + (t0 - bw) * baseStepX,
        ay + (t0 + bw) * baseStepY,
      ];
      const pA2: [number, number] = [
        ax + (t0 + bw) * baseStepX,
        ay + (t0 - bw) * baseStepY,
      ];
      const pB2: [number, number] = [
        ax + (t1 + bw) * baseStepX,
        ay + (t1 - bw) * baseStepY,
      ];
      const pB1: [number, number] = [
        ax + (t1 - bw) * baseStepX,
        ay + (t1 + bw) * baseStepY,
      ];
      const sideShadow: [number, number][] = [
        pA1,
        pB1,
        [pB1[0], pB1[1] + bridgeDepth],
        [pA1[0], pA1[1] + bridgeDepth],
      ];

      return (
        <G key={`bridge-${a.x},${a.y}-${b.x},${b.y}`}>
          <Polygon
            points={pointsAttr(sideShadow)}
            fill={SWISS_COLORS.ink}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          <Polygon
            points={pointsAttr([pA1, pA2, pB2, pB1])}
            fill={SWISS_COLORS.white}
          />
          <Line
            x1={pA1[0]}
            y1={pA1[1]}
            x2={pB1[0]}
            y2={pB1[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Line
            x1={pA2[0]}
            y1={pA2[1]}
            x2={pB2[0]}
            y2={pB2[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2}
            strokeLinecap="round"
          />
          {recessedSlot}
        </G>
      );
    }

    const qA1: [number, number] = [
      ax + (-t0 - bw) * baseStepX,
      ay + (t0 - bw) * baseStepY,
    ];
    const qA2: [number, number] = [
      ax + (-t0 + bw) * baseStepX,
      ay + (t0 + bw) * baseStepY,
    ];
    const qB2: [number, number] = [
      ax + (-t1 + bw) * baseStepX,
      ay + (t1 + bw) * baseStepY,
    ];
    const qB1: [number, number] = [
      ax + (-t1 - bw) * baseStepX,
      ay + (t1 - bw) * baseStepY,
    ];
    const sideShadow: [number, number][] = [
      qA2,
      qB2,
      [qB2[0], qB2[1] + bridgeDepth],
      [qA2[0], qA2[1] + bridgeDepth],
    ];

    return (
      <G key={`bridge-${a.x},${a.y}-${b.x},${b.y}`}>
        <Polygon
          points={pointsAttr(sideShadow)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr([qA1, qA2, qB2, qB1])}
          fill={SWISS_COLORS.white}
        />
        <Line
          x1={qA1[0]}
          y1={qA1[1]}
          x2={qB1[0]}
          y2={qB1[1]}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Line
          x1={qA2[0]}
          y1={qA2[1]}
          x2={qB2[0]}
          y2={qB2[1]}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinecap="round"
        />
        {recessedSlot}
      </G>
    );
  };

  const renderPressurePlate = (plate: PressurePlate) => {
    const { wx: cx, wy: cy } = gridToWorld(
      plate.pos.x,
      plate.pos.y,
      baseStepX,
    );
    const k = `plate:${posKey(plate.pos)}`;
    const pressProgress = mechanismAnim[k] ?? mechanismTargets[k] ?? 0;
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
      <G key={`plate-${plate.pos.x}-${plate.pos.y}`}>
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
          points={pointsAttr(
            diamondPoints(cx, capCy, capHw * 0.72, capHh * 0.72),
          )}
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

  /**
   * Отрисовка репитера в виде плоской швейцарской вилки/розетки (контур `#111111`):
   * - не подключён: вилка сдвинута влево и разомкнута, штырьки укорочены, между вилкой и розеткой
   *   виден разрыв со штрихами сверху и снизу;
   * - подключён: вилка плотно состыкована с розеткой в единый непрерывный контур.
   */
  const renderRepeaterNode = (rep: RepeaterNode) => {
    const { wx: cx, wy: cy } = gridToWorld(rep.pos.x, rep.pos.y, baseStepX);
    const bh = Math.max(4.4, hh * 0.34);
    const pinDy = bh * 0.44;
    const cordLen = hw * 0.13;

    if (rep.isConnected) {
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
        <G key={`rep-${rep.id}`}>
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
          {/* Линия стыка состыкованного разъёма */}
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

    // Не подключён: вилка сдвинута влево с укороченными штырьками, справа розетка,
    // между ними открытый разрыв со штрихами сверху и снизу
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
      <G key={`rep-${rep.id}`}>
        {/* Подвод кабеля слева к вилке и справа к розетке */}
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

        {/* Корпус сдвинутой вилки (слева) */}
        <Rect
          x={plugLeft}
          y={cy - bh}
          width={plugW}
          height={bh * 2}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.9}
        />
        {/* Укороченные штырьки вилки */}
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

        {/* Корпус розетки (справа) с посадочными гнёздами */}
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

  return (
    <>
      {/* 1. Пустые ячейки сетки в режиме EDIT */}
      {mode === 'EDIT' &&
        emptyEditSlots.map((slot) => {
          const { wx, wy } = gridToWorld(slot.x, slot.y, baseStepX);
          return (
            <Polygon
              key={`ghost-${slot.x}-${slot.y}`}
              points={pointsAttr(diamondPoints(wx, wy, hw * 0.9, hh * 0.9))}
              fill="none"
              stroke={SWISS_COLORS.ghostStroke}
              strokeWidth={1.2}
              strokeDasharray="3,3"
            />
          );
        })}

      {/* 2. Z-отсортированные плитки пола, мостики, пазы шлагбаумов и порталы */}
      {groundItems.map((item) =>
        item.kind === 'TILE'
          ? renderTileNode(item.pos)
          : renderBridge(item.a, item.b, item.axis, item.barrierChannel),
      )}

      {/* 3. Пунктирные сигнальные линии в стиле монтажной схемы (только в EDIT) */}
      {mode === 'EDIT' && signalWireLines.length > 0 && (
        <G>
          {signalWireLines.map((trace) => (
            <G key={trace.key}>
              <Polyline
                points={trace.pointsStr}
                fill="none"
                stroke={SWISS_COLORS.white}
                strokeWidth={3}
                strokeOpacity={0.65}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <Polyline
                points={trace.pointsStr}
                fill="none"
                stroke={CHANNEL_COLORS[trace.channel]}
                strokeWidth={1.6}
                strokeOpacity={0.85}
                strokeDasharray="4,3"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </G>
          ))}
        </G>
      )}

      {/* 4. Нажимные плиты каналов A / B / C */}
      {sortedPressurePlates.map((plate) => renderPressurePlate(plate))}

      {/* 5. Пунктирная подсветка доступных для выстрела клеток портальной пушки */}
      {mode === 'PLAY' &&
        selectedPortalColor !== null &&
        validPortalTargets.length > 0 && (
          <G>
            {validPortalTargets.map((tgt) => {
              const { wx: cx, wy: cy } = gridToWorld(tgt.x, tgt.y, baseStepX);
              const targetStrokeColor =
                selectedPortalColor === 'BLUE'
                  ? SWISS_COLORS.bluePortal
                  : SWISS_COLORS.orangePortal;
              const hasPlateOnTarget =
                getPressurePlateAt(pressurePlates, tgt) !== null;
              return (
                <G key={`portal-target-${tgt.x}-${tgt.y}`}>
                  <Polygon
                    points={pointsAttr(
                      diamondPoints(cx, cy, hw * 0.8, hh * 0.8),
                    )}
                    fill={targetStrokeColor}
                    fillOpacity={0.09}
                    stroke={targetStrokeColor}
                    strokeWidth={2}
                    strokeDasharray="4,3"
                  />
                  {!hasPlateOnTarget && (
                    <Circle
                      cx={cx}
                      cy={cy}
                      r={Math.max(2.4, hw * 0.08)}
                      fill={targetStrokeColor}
                    />
                  )}
                </G>
              );
            })}
          </G>
        )}

      {/* 6. Трасса кабеля, стартовый щиток и парные муфты портальных переходов */}
      {mode === 'PLAY' &&
        (cablePath.length > 0 ||
          cableJacks.length > 0 ||
          (playerStart !== null && hasTile(tiles, playerStart))) && (
          <G>
            {cablePath.map((seg, idx) => {
              const p1 = gridToWorld(seg.from.x, seg.from.y, baseStepX);
              const p2 = gridToWorld(seg.to.x, seg.to.y, baseStepX);
              // При победе последний сегмент кабеля плавно вытягивается от позиции игрока к базе сервера EXIT
              const isFinalExitSeg =
                isVictory &&
                exitPos !== null &&
                idx === cablePath.length - 1 &&
                samePos(seg.to, exitPos);
              const endX = isFinalExitSeg
                ? p1.wx + (p2.wx - p1.wx) * victoryCableProgress
                : p2.wx;
              const endY = isFinalExitSeg
                ? p1.wy + (p2.wy - p1.wy) * victoryCableProgress
                : p2.wy;
              return (
                <Line
                  key={`cable-seg-${idx}`}
                  x1={p1.wx}
                  y1={p1.wy}
                  x2={endX}
                  y2={endY}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={4}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Резервная доводка кабеля, если победа наступила через подбор катушки без нового сегмента */}
            {isVictory &&
              victoryStandPos !== null &&
              exitPos !== null &&
              !samePos(victoryStandPos, exitPos) &&
              !cablePath.some(
                (seg) =>
                  (samePos(seg.from, victoryStandPos) &&
                    samePos(seg.to, exitPos)) ||
                  (samePos(seg.to, victoryStandPos) &&
                    samePos(seg.from, exitPos)),
              ) &&
              (() => {
                const p1 = gridToWorld(
                  victoryStandPos.x,
                  victoryStandPos.y,
                  baseStepX,
                );
                const p2 = gridToWorld(exitPos.x, exitPos.y, baseStepX);
                const endX = p1.wx + (p2.wx - p1.wx) * victoryCableProgress;
                const endY = p1.wy + (p2.wy - p1.wy) * victoryCableProgress;
                return (
                  <Line
                    key="victory-exit-connector"
                    x1={p1.wx}
                    y1={p1.wy}
                    x2={endX}
                    y2={endY}
                    stroke={SWISS_COLORS.ink}
                    strokeWidth={4}
                    strokeLinecap="round"
                  />
                );
              })()}

            {cabledNodePositions.map((node) => {
              if (
                hasCableJackAt(cableJacks, node) ||
                samePos(node, playerStart) ||
                (isVictory &&
                  samePos(node, exitPos) &&
                  victoryCableProgress < 0.92)
              ) {
                return null;
              }
              const { wx, wy } = gridToWorld(node.x, node.y, baseStepX);
              return (
                <G key={`cable-node-${node.x}-${node.y}`}>
                  <Circle cx={wx} cy={wy} r={4.5} fill={SWISS_COLORS.white} />
                  <Circle cx={wx} cy={wy} r={3.3} fill={SWISS_COLORS.ink} />
                </G>
              );
            })}

            {playerStart !== null &&
              hasTile(tiles, playerStart) &&
              !hasCableJackAt(cableJacks, playerStart) &&
              (() => {
                const { wx: cx, wy: cy } = gridToWorld(
                  playerStart.x,
                  playerStart.y,
                  baseStepX,
                );
                return (
                  <Rect
                    key={`cable-start-${playerStart.x}-${playerStart.y}`}
                    x={cx - 3.5}
                    y={cy - 3.5}
                    width={7}
                    height={7}
                    fill={SWISS_COLORS.white}
                    stroke={SWISS_COLORS.ink}
                    strokeWidth={1.6}
                  />
                );
              })()}

            {cableJacks.map((jackPos, idx) => {
              if (!hasTile(tiles, jackPos)) return null;
              const { wx: cx, wy: cy } = gridToWorld(
                jackPos.x,
                jackPos.y,
                baseStepX,
              );
              const jackHalf = Math.max(5.2, hw * 0.165);
              const innerHalf = jackHalf * 0.56;
              const indicatorColor =
                idx % 2 === 0
                  ? SWISS_COLORS.orangePortal
                  : SWISS_COLORS.bluePortal;
              return (
                <G key={`cable-jack-${jackPos.x}-${jackPos.y}`}>
                  <Rect
                    x={cx - jackHalf}
                    y={cy - jackHalf}
                    width={jackHalf * 2}
                    height={jackHalf * 2}
                    fill={SWISS_COLORS.white}
                    stroke={SWISS_COLORS.ink}
                    strokeWidth={1.8}
                  />
                  <Rect
                    x={cx - innerHalf}
                    y={cy - innerHalf}
                    width={innerHalf * 2}
                    height={innerHalf * 2}
                    fill={indicatorColor}
                    stroke={SWISS_COLORS.ink}
                    strokeWidth={1}
                  />
                </G>
              );
            })}
          </G>
        )}

      {/* 7. Промежуточные коммутационные узлы (репитеры), скрытые пока сверху стоит ящик */}
      {sortedRepeaters.map((rep) =>
        repeaterOccupiedKeys.has(posKey(rep.pos))
          ? null
          : renderRepeaterNode(rep),
      )}

      {/* 7.5. Подсветка маршрута преследования активных багов-охотников яркой красной линией */}
      {mode === 'PLAY' && hunterChasePaths.length > 0 && (
        <G>
          {hunterChasePaths.map((path, pIdx) => {
            if (path.length < 2) return null;
            const worldPts = path.map((pt) => {
              const { wx, wy } = gridToWorld(pt.x, pt.y, baseStepX);
              return [wx, wy] as [number, number];
            });
            const polyStr = pointsAttr(worldPts);
            const targetPt = worldPts[worldPts.length - 1];
            return (
              <G key={`hunter-path-${pIdx}`}>
                {/* Белый контур-разделитель гарантирует читаемость красной линии поверх кабеля и стыков */}
                <Polyline
                  points={polyStr}
                  fill="none"
                  stroke={SWISS_COLORS.white}
                  strokeWidth={6}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeOpacity={0.92}
                />
                <Polyline
                  points={polyStr}
                  fill="none"
                  stroke={SWISS_COLORS.hunterPathLine}
                  strokeWidth={3.4}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {worldPts.slice(1, -1).map(([nx, ny], nIdx) => (
                  <Circle
                    key={`hunter-node-${pIdx}-${nIdx}`}
                    cx={nx}
                    cy={ny}
                    r={3.2}
                    fill={SWISS_COLORS.hunterPathLine}
                    stroke={SWISS_COLORS.white}
                    strokeWidth={1.1}
                  />
                ))}
                <Polygon
                  points={pointsAttr(
                    diamondPoints(targetPt[0], targetPt[1], hw * 0.76, hh * 0.76),
                  )}
                  fill={SWISS_COLORS.hunterPathLine}
                  fillOpacity={0.12}
                  stroke={SWISS_COLORS.hunterPathLine}
                  strokeWidth={2}
                />
              </G>
            );
          })}
        </G>
      )}

      {/* 8. Интерактивные переключатели мостиков и барьеров в инструменте Bridge (EDGE) */}
      {mode === 'EDIT' &&
        activeEditorTool === 'EDGE' &&
        adjacentTilePairs.map((pair) => {
          const mx = (pair.a.x + pair.b.x) * 0.5;
          const my = (pair.a.y + pair.b.y) * 0.5;
          const { wx, wy } = gridToWorld(mx, my, baseStepX);
          const r = Math.max(7, baseStepX * 0.17);
          const st = pair.edgeState;

          if (st.kind === 'BARRIER') {
            return (
              <G key={`edge-toggle-${pair.key}`}>
                <Circle
                  cx={wx}
                  cy={wy}
                  r={r}
                  fill={CHANNEL_COLORS[st.channel]}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.8}
                />
                {renderChannelGlyph(
                  wx,
                  wy,
                  r * 0.44,
                  st.channel,
                  SWISS_COLORS.ink,
                  1.6,
                )}
              </G>
            );
          }

          const isBridge = st.kind === 'BRIDGE';
          return (
            <G key={`edge-toggle-${pair.key}`}>
              <Circle
                cx={wx}
                cy={wy}
                r={r}
                fill={isBridge ? SWISS_COLORS.ink : SWISS_COLORS.white}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.8}
              />
              <Line
                x1={wx - r * 0.46}
                y1={wy}
                x2={wx + r * 0.46}
                y2={wy}
                stroke={isBridge ? SWISS_COLORS.white : SWISS_COLORS.ink}
                strokeWidth={1.8}
                strokeLinecap="round"
              />
              {!isBridge && (
                <Line
                  x1={wx}
                  y1={wy - r * 0.46}
                  x2={wx}
                  y2={wy + r * 0.46}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                />
              )}
            </G>
          );
        })}
    </>
  );
};

