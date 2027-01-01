import React from 'react';
import {
  Circle,
  Ellipse,
  G,
  Line,
  Polygon,
  Polyline,
  Rect,
} from 'react-native-svg';
import {
  CableSegment,
  CrateEntity,
  CrateMoveOption,
  EditorTool,
  GridDirection,
  GridPos,
  PortalColor,
  PortalPair,
  PressurePlate,
  RepeaterNode,
  SignalChannel,
  StudioMode,
  ThreatAttackSource,
} from '../../types/game';
import { ThreatAttackPhase } from '../../hooks/useThreatAttackSequence';
import { CHANNEL_COLORS, SWISS_COLORS } from '../../theme/swissTheme';
import {
  DIRECTION_VECTORS,
  getPressurePlateAt,
  hasCableJackAt,
  hasTile,
  posKey,
  samePos,
} from '../../core';
import { diamondPoints, gridToWorld, pointsAttr } from './isoMath';
import {
  AdjacentTilePair,
  GroundRenderItem,
  PortalAimCrosshair,
  SignalWireTrace,
} from './sceneGraph';
import {
  BridgeSvg,
  PressurePlateSvg,
  renderChannelGlyph,
} from './entities/FloorMechanismsSvg';
import { RepeaterNodeSvg } from './entities/RepeaterNodeSvg';

export { renderChannelGlyph };

export interface GroundLayerSvgProps {
  readonly mode: StudioMode;
  readonly activeEditorTool: EditorTool;
  readonly baseStepX: number;
  readonly baseStepY: number;
  readonly hw: number;
  readonly hh: number;
  readonly slabDepth: number;
  readonly bridgeDepth: number;
  /** Внешний контур нижнего 3D-торца плиток (усиливает читаемость границ на тёмном фоне). */
  readonly boardSlabRim?: string;
  /** Цвет пунктирной разметки пустых слотов в `EDIT`. */
  readonly ghostStroke?: string;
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
  /** Координаты монстров, подсвеченных ярко-красным контуром при прицеливании радиопульта взлома. */
  readonly hackTargetPositions?: readonly GridPos[];
  /** Полупрозрачная крестовина прострела `Tunnel Gun` по 4 направлениям при выборе портала. */
  readonly portalAimCrosshair?: PortalAimCrosshair | null;
  /** Доступные направления первого шага на первом уровне кампании (мигающие стрелки на соседних клетках). */
  readonly firstMoveHintDirections?: readonly GridDirection[];
  readonly firstMoveHintPulse?: number;
  /** Доступные направления перемещения соседних ящиков (вперёд/назад) с мигающей чёрной стрелкой. */
  readonly crateMoveOptions?: readonly CrateMoveOption[];
  readonly crateArrowPulse?: number;
  readonly playerPos?: GridPos | null;
  readonly selectedEdgeStart: GridPos | null;
  readonly cablePath: readonly CableSegment[];
  readonly cableJacks: readonly GridPos[];
  readonly cabledNodePositions: readonly GridPos[];
  /** Яркие красные маршруты преследования/контроля активных `HUNTER` и `SENTRY` в режиме `PLAY`. */
  readonly hunterChasePaths?: readonly (readonly GridPos[])[];
  /** Фаза единой реакции `ALERT → ATTACK` для визуального выделения линии и цели атаки. */
  readonly threatAttackPhase?: ThreatAttackPhase;
  readonly threatAttackSource?: ThreatAttackSource | null;
  readonly isVictory?: boolean;
  readonly victoryStandPos?: GridPos | null;
  readonly victoryCableProgress?: number;
}

/**
 * Отрисовка плоских и напольных слоёв изометрической сцены (слои 1–8):
 * пустые слоты конструктора, плитки пола с базой сервера `EXIT` и порталами, мостики с пазами барьеров,
 * сигнальные трассы `EDIT`, нажимные плиты, подсветка целей портальной пушки, кабельная линия
 * с муфтами, розетки-репитеры, маршруты преследования охотников и бейджи инструмента `Bridge`.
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
  boardSlabRim = SWISS_COLORS.ink,
  ghostStroke = SWISS_COLORS.ghostStroke,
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
  hackTargetPositions = [],
  portalAimCrosshair = null,
  firstMoveHintDirections = [],
  firstMoveHintPulse = 1,
  crateMoveOptions = [],
  crateArrowPulse = 1,
  playerPos = null,
  selectedEdgeStart,
  cablePath,
  cableJacks,
  cabledNodePositions,
  hunterChasePaths = [],
  threatAttackPhase = 'IDLE',
  threatAttackSource = null,
  isVictory = false,
  victoryStandPos = null,
  victoryCableProgress = 1,
}) => {
  // Пока деревянный ящик стоит на репитере, розетка скрывается под ящиком без лишней подсветки клетки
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
          stroke={boardSlabRim}
          strokeWidth={boardSlabRim === SWISS_COLORS.ink ? 2 : 1.8}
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
              stroke={ghostStroke}
              strokeWidth={1.2}
              strokeDasharray="3,3"
            />
          );
        })}

      {/* 2. Z-отсортированные плитки пола, мостики, пазы шлагбаумов и порталы */}
      {groundItems.map((item) =>
        item.kind === 'TILE' ? (
          renderTileNode(item.pos)
        ) : (
          <BridgeSvg
            key={`bridge-${item.a.x},${item.a.y}-${item.b.x},${item.b.y}`}
            a={item.a}
            axis={item.axis}
            barrierChannel={item.barrierChannel}
            baseStepX={baseStepX}
            baseStepY={baseStepY}
            bridgeDepth={bridgeDepth}
          />
        ),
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
      {sortedPressurePlates.map((plate) => {
        const k = `plate:${posKey(plate.pos)}`;
        const pressProgress = mechanismAnim[k] ?? mechanismTargets[k] ?? 0;
        return (
          <PressurePlateSvg
            key={`plate-${plate.pos.x}-${plate.pos.y}`}
            plate={plate}
            pressProgress={pressProgress}
            baseStepX={baseStepX}
            hw={hw}
            hh={hh}
          />
        );
      })}

      {/* 4.5. Полупрозрачная крестовина прострела Tunnel Gun по 4 направлениям до первого препятствия */}
      {mode === 'PLAY' &&
        selectedPortalColor !== null &&
        portalAimCrosshair !== null && (() => {
          const aimColor =
            selectedPortalColor === 'BLUE'
              ? SWISS_COLORS.bluePortal
              : SWISS_COLORS.orangePortal;
          return (
            <G key="portal-aim-crosshair">
              <Polygon
                points={portalAimCrosshair.centerPointsStr}
                fill={aimColor}
                fillOpacity={0.14}
              />
              {portalAimCrosshair.rays.map((ray) => (
                <G key={`portal-aim-ray-${ray.dir}`}>
                  <Polygon
                    points={ray.bandPointsStr}
                    fill={aimColor}
                    fillOpacity={0.14}
                  />
                  <Line
                    x1={ray.centerLine[0]}
                    y1={ray.centerLine[1]}
                    x2={ray.centerLine[2]}
                    y2={ray.centerLine[3]}
                    stroke={aimColor}
                    strokeWidth={1.6}
                    strokeOpacity={0.5}
                    strokeDasharray="4,3"
                    strokeLinecap="round"
                  />
                </G>
              ))}
            </G>
          );
        })()}

      {/* 4.6. Мигающие стрелки на соседних доступных клетках первого хода первого уровня */}
      {mode === 'PLAY' &&
        playerPos !== null &&
        firstMoveHintDirections.length > 0 && (() => {
          const fromW = gridToWorld(playerPos.x, playerPos.y, baseStepX);
          const arrowOpacity = 0.28 + 0.72 * firstMoveHintPulse;
          const tileFillOpacity = 0.05 + 0.13 * firstMoveHintPulse;
          const nudge = (firstMoveHintPulse - 0.5) * 4.5;
          return (
            <G key="first-move-hint-arrows">
              {firstMoveHintDirections.map((dir) => {
                const vec = DIRECTION_VECTORS[dir];
                const nextPos: GridPos = {
                  x: playerPos.x + vec.x,
                  y: playerPos.y + vec.y,
                };
                const toW = gridToWorld(nextPos.x, nextPos.y, baseStepX);
                const dx = toW.wx - fromW.wx;
                const dy = toW.wy - fromW.wy;
                const len = Math.max(1, Math.hypot(dx, dy));
                const ux = dx / len;
                const uy = dy / len;
                const px = -uy;
                const py = ux;
                const cx = toW.wx + ux * nudge;
                const cy = toW.wy + uy * nudge;
                const wingBack = Math.max(6, hw * 0.24);
                const wingSide = Math.max(5.5, hh * 0.38);
                const secondOffset = Math.max(5.5, hw * 0.2);

                const makeChevron = (shift: number): string => {
                  const tipX = cx + ux * shift;
                  const tipY = cy + uy * shift;
                  const leftX = tipX - ux * wingBack + px * wingSide;
                  const leftY = tipY - uy * wingBack + py * wingSide;
                  const rightX = tipX - ux * wingBack - px * wingSide;
                  const rightY = tipY - uy * wingBack - py * wingSide;
                  return pointsAttr([
                    [leftX, leftY],
                    [tipX, tipY],
                    [rightX, rightY],
                  ]);
                };

                const frontPts = makeChevron(secondOffset * 0.55);
                const backPts = makeChevron(-secondOffset * 0.55);

                return (
                  <G key={`first-move-arrow-${dir}`}>
                    <Polygon
                      points={pointsAttr(
                        diamondPoints(toW.wx, toW.wy, hw * 0.82, hh * 0.82),
                      )}
                      fill={SWISS_COLORS.orangePortal}
                      fillOpacity={tileFillOpacity}
                      stroke={SWISS_COLORS.orangePortal}
                      strokeWidth={1.8}
                      strokeOpacity={arrowOpacity * 0.75}
                      strokeDasharray="4,3"
                    />
                    <Polyline
                      points={backPts}
                      fill="none"
                      stroke={SWISS_COLORS.white}
                      strokeWidth={4.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={arrowOpacity * 0.85}
                    />
                    <Polyline
                      points={frontPts}
                      fill="none"
                      stroke={SWISS_COLORS.white}
                      strokeWidth={4.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={arrowOpacity * 0.9}
                    />
                    <Polyline
                      points={backPts}
                      fill="none"
                      stroke={SWISS_COLORS.orangePortal}
                      strokeWidth={2.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={arrowOpacity * 0.65}
                    />
                    <Polyline
                      points={frontPts}
                      fill="none"
                      stroke={SWISS_COLORS.orangePortal}
                      strokeWidth={2.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={arrowOpacity}
                    />
                  </G>
                );
              })}
            </G>
          );
        })()}

      {/* 4.7. Мигающие чёрные стрелки доступного движения ящика (вперёд / назад, клик по стрелке) */}
      {mode === 'PLAY' &&
        selectedPortalColor === null &&
        crateMoveOptions.length > 0 && (() => {
          const arrowOpacity = 0.34 + 0.66 * crateArrowPulse;
          const fillOpacity = 0.05 + 0.11 * crateArrowPulse;
          const nudge = (crateArrowPulse - 0.5) * 4;
          return (
            <G key="crate-move-arrows">
              {crateMoveOptions.map((opt) => {
                const vec = DIRECTION_VECTORS[opt.direction];
                const fromW = gridToWorld(
                  opt.arrowPos.x - vec.x,
                  opt.arrowPos.y - vec.y,
                  baseStepX,
                );
                const toW = gridToWorld(
                  opt.arrowPos.x,
                  opt.arrowPos.y,
                  baseStepX,
                );
                const dx = toW.wx - fromW.wx;
                const dy = toW.wy - fromW.wy;
                const len = Math.max(1, Math.hypot(dx, dy));
                const ux = dx / len;
                const uy = dy / len;
                const px = -uy;
                const py = ux;
                const cx = toW.wx + ux * nudge;
                const cy = toW.wy + uy * nudge;
                const tipLen = Math.max(7.5, hw * 0.28);
                const wingSide = Math.max(6, hh * 0.42);
                const notchBack = tipLen * 0.32;

                const arrowPoly = pointsAttr([
                  [cx + ux * tipLen * 0.62, cy + uy * tipLen * 0.62],
                  [
                    cx - ux * tipLen * 0.58 + px * wingSide,
                    cy - uy * tipLen * 0.58 + py * wingSide,
                  ],
                  [cx - ux * notchBack, cy - uy * notchBack],
                  [
                    cx - ux * tipLen * 0.58 - px * wingSide,
                    cy - uy * tipLen * 0.58 - py * wingSide,
                  ],
                ]);

                return (
                  <G
                    key={`crate-arrow-${opt.kind}-${opt.crateId}-${opt.direction}`}
                  >
                    <Polygon
                      points={pointsAttr(
                        diamondPoints(toW.wx, toW.wy, hw * 0.8, hh * 0.8),
                      )}
                      fill={SWISS_COLORS.ink}
                      fillOpacity={fillOpacity}
                      stroke={SWISS_COLORS.ink}
                      strokeWidth={1.7}
                      strokeOpacity={arrowOpacity * 0.72}
                      strokeDasharray="4,3"
                    />
                    <Polygon
                      points={arrowPoly}
                      fill={SWISS_COLORS.ink}
                      fillOpacity={arrowOpacity}
                      stroke={SWISS_COLORS.white}
                      strokeWidth={1.6}
                      strokeLinejoin="round"
                      strokeOpacity={arrowOpacity * 0.92}
                    />
                  </G>
                );
              })}
            </G>
          );
        })()}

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

      {/* 5.5. Ярко-красный контур плиток доступных целей одноразового радиопульта взлома */}
      {mode === 'PLAY' && hackTargetPositions.length > 0 && (
        <G key="hack-remote-targets">
          {hackTargetPositions.map((tgt) => {
            const { wx: cx, wy: cy } = gridToWorld(tgt.x, tgt.y, baseStepX);
            return (
              <Polygon
                key={`hack-target-${tgt.x}-${tgt.y}`}
                points={pointsAttr(diamondPoints(cx, cy, hw * 0.86, hh * 0.86))}
                fill={SWISS_COLORS.hunterPathLine}
                fillOpacity={0.14}
                stroke={SWISS_COLORS.hunterPathLine}
                strokeWidth={2.6}
              />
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
        repeaterOccupiedKeys.has(posKey(rep.pos)) ? null : (
          <RepeaterNodeSvg
            key={`rep-${rep.id}`}
            repeater={rep}
            baseStepX={baseStepX}
            hw={hw}
            hh={hh}
          />
        ),
      )}

      {/* 7.5. Подсветка маршрута преследования активных багов-охотников яркой красной линией */}
      {mode === 'PLAY' && hunterChasePaths.length > 0 && (
        <G>
          {hunterChasePaths.map((path, pIdx) => {
            if (path.length < 2) return null;
            const worldPts: readonly (readonly [number, number])[] = path.map(
              (pt) => {
                const { wx, wy } = gridToWorld(pt.x, pt.y, baseStepX);
                return [wx, wy] as const;
              },
            );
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

      {/* 7б. Единая визуальная реакция ALERT → ATTACK (общая для SENTRY и HUNTER) */}
      {mode === 'PLAY' &&
        threatAttackSource &&
        (threatAttackPhase === 'ALERT' || threatAttackPhase === 'ATTACK') && (() => {
          const fromW = gridToWorld(
            threatAttackSource.from.x,
            threatAttackSource.from.y,
            baseStepX,
          );
          const toW = gridToWorld(
            threatAttackSource.target.x,
            threatAttackSource.target.y,
            baseStepX,
          );
          const isStrike = threatAttackPhase === 'ATTACK';
          return (
            <G key="threat-attack-overlay">
              <Line
                x1={fromW.wx}
                y1={fromW.wy}
                x2={toW.wx}
                y2={toW.wy}
                stroke={SWISS_COLORS.white}
                strokeWidth={isStrike ? 9.5 : 7}
                strokeLinecap="round"
                strokeOpacity={0.95}
              />
              <Line
                x1={fromW.wx}
                y1={fromW.wy}
                x2={toW.wx}
                y2={toW.wy}
                stroke={SWISS_COLORS.hunterPathLine}
                strokeWidth={isStrike ? 5.6 : 3.8}
                strokeLinecap="round"
                strokeDasharray={isStrike ? undefined : '5,3'}
              />
              <Polygon
                points={pointsAttr(
                  diamondPoints(
                    toW.wx,
                    toW.wy,
                    hw * (isStrike ? 0.92 : 0.8),
                    hh * (isStrike ? 0.92 : 0.8),
                  ),
                )}
                fill={SWISS_COLORS.hunterPathLine}
                fillOpacity={isStrike ? 0.34 : 0.16}
                stroke={SWISS_COLORS.hunterPathLine}
                strokeWidth={isStrike ? 3.2 : 2.2}
              />
              {isStrike && (
                <Circle
                  cx={toW.wx}
                  cy={toW.wy}
                  r={Math.max(6, hw * 0.28)}
                  fill={SWISS_COLORS.white}
                  fillOpacity={0.9}
                  stroke={SWISS_COLORS.hunterPathLine}
                  strokeWidth={2.4}
                />
              )}
            </G>
          );
        })()}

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
