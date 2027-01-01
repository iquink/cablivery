import React from 'react';
import { Circle, Ellipse, G, Line, Polygon, Rect } from 'react-native-svg';
import {
  CrateEntity,
  EdgeKey,
  EliminatedMonsterInfo,
  GridPos,
  InvisibilityState,
  SignalChannel,
  StudioMode,
} from '../../types/game';
import {
  CHANNEL_COLORS,
  CHANNEL_LEFT_COLORS,
  CHANNEL_RIGHT_COLORS,
  SWISS_COLORS,
} from '../../theme/swissTheme';
import {
  IsoPoint2D,
  bilerpQuad,
  clamp,
  diamondPoints,
  getBarrierBaseCorners,
  getCubeGeometry,
  gridToWorld,
  pointsAttr,
} from './isoMath';
import { ElevatedRenderItem, WallSubBlock } from './sceneGraph';
import { ExitServerSvg } from './entities/ExitServerSvg';
import { HackRemoteSvg } from './entities/HackRemoteSvg';
import { HologramDissolveSvg } from './entities/HologramDissolveSvg';
import { InvisibilityPickupSvg } from './entities/InvisibilityPickupSvg';
import { MonsterCubeSvg } from './entities/MonsterCubeSvg';
import { PortalGunSvg } from './entities/PortalGunSvg';

export interface ElevatedLayerSvgProps {
  readonly mode: StudioMode;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
  readonly hasSpool: boolean;
  readonly hasPortalGun: boolean;
  readonly hasHackRemote?: boolean;
  readonly hackTargetIds?: readonly string[];
  readonly invisibilityState?: InvisibilityState;
  readonly isVictory?: boolean;
  readonly victoryCableProgress?: number;
  readonly matrixTick?: number;
  readonly activeThreatMonsterId?: string | null;
  readonly dissolvingEnemy?: EliminatedMonsterInfo | null;
  readonly dissolveProgress?: number;
  readonly elevatedItems: readonly ElevatedRenderItem[];
}

/**
 * Отрисовка Z-отсортированного объёмного слоя сцены:
 * управляемые барьеры-шлагбаумы, бесшовные серые стены, сервер выхода с монитором,
 * сброшенная на пол катушка, лежащая портальная пушка, куб монтажника, ящики и монстры-баги.
 */
export const ElevatedLayerSvg: React.FC<ElevatedLayerSvgProps> = ({
  mode,
  baseStepX,
  hw,
  hh,
  hasSpool,
  hasPortalGun,
  hasHackRemote = false,
  hackTargetIds = [],
  invisibilityState = 'NONE',
  isVictory = false,
  victoryCableProgress = 0,
  matrixTick = 0,
  activeThreatMonsterId = null,
  dissolvingEnemy = null,
  dissolveProgress = 1,
  elevatedItems,
}) => {
  const renderBarrierWall = (
    a: GridPos,
    axis: 'X' | 'Y',
    edgeKey: EdgeKey,
    channel: SignalChannel,
    openProgress: number,
  ) => {
    const maxWallH = Math.max(7.5, baseStepX * 0.22);
    const wallH = maxWallH * (1 - openProgress);
    if (wallH <= 0.4) return null;

    const { c0, c1, c2, c3 } = getBarrierBaseCorners(a, axis, baseStepX);
    const t0: [number, number] = [c0[0], c0[1] - wallH];
    const t1: [number, number] = [c1[0], c1[1] - wallH];
    const t2: [number, number] = [c2[0], c2[1] - wallH];
    const t3: [number, number] = [c3[0], c3[1] - wallH];

    return (
      <G key={`barrier-wall-${edgeKey}`}>
        <Polygon
          points={pointsAttr([t0, t1, c1, c0])}
          fill={CHANNEL_LEFT_COLORS[channel]}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr([t1, t2, c2, c1])}
          fill={CHANNEL_RIGHT_COLORS[channel]}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr([t0, t1, t2, t3])}
          fill={CHANNEL_COLORS[channel]}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </G>
    );
  };

  /**
   * Рендерит один субблок архитектурной стены.
   * Боковые грани и контурные рёбра рисуются ТОЛЬКО там, где у субблока нет соседа,
   * либо на внутренних вогнутых углах (`diag*`), что визуально сливает соседние стены в единый монолит.
   */
  const renderWallSubBlock = (block: WallSubBlock) => {
    const wallH = clamp(baseStepX * 0.35, 14, 18);
    const baseOffsetY = hh * 0.04;

    const pTopRaw = gridToWorld(block.fx0, block.fy0, baseStepX);
    const pRightRaw = gridToWorld(block.fx1, block.fy0, baseStepX);
    const pBotRaw = gridToWorld(block.fx1, block.fy1, baseStepX);
    const pLeftRaw = gridToWorld(block.fx0, block.fy1, baseStepX);

    const bTop: [number, number] = [pTopRaw.wx, pTopRaw.wy + baseOffsetY];
    const bRight: [number, number] = [pRightRaw.wx, pRightRaw.wy + baseOffsetY];
    const bBot: [number, number] = [pBotRaw.wx, pBotRaw.wy + baseOffsetY];
    const bLeft: [number, number] = [pLeftRaw.wx, pLeftRaw.wy + baseOffsetY];

    const tTop: [number, number] = [bTop[0], bTop[1] - wallH];
    const tRight: [number, number] = [bRight[0], bRight[1] - wallH];
    const tBot: [number, number] = [bBot[0], bBot[1] - wallH];
    const tLeft: [number, number] = [bLeft[0], bLeft[1] - wallH];

    const showLeftFace = !block.hasPosY;
    const showRightFace = !block.hasPosX;

    return (
      <G key={`wall-${block.key}`}>
        {showLeftFace && (
          <G>
            <Polygon
              points={pointsAttr([tLeft, tBot, bBot, bLeft])}
              fill={SWISS_COLORS.wallLeft}
              stroke={SWISS_COLORS.wallLeft}
              strokeWidth={0.6}
              strokeLinejoin="miter"
            />
            <Line
              x1={bLeft[0]}
              y1={bLeft[1]}
              x2={bBot[0]}
              y2={bBot[1]}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
            {(!block.hasNegX || block.diagNegXPosY) && (
              <Line
                x1={tLeft[0]}
                y1={tLeft[1]}
                x2={bLeft[0]}
                y2={bLeft[1]}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
            {block.hasPosX && block.diagPosXPosY && (
              <Line
                x1={tBot[0]}
                y1={tBot[1]}
                x2={bBot[0]}
                y2={bBot[1]}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
          </G>
        )}

        {showRightFace && (
          <G>
            <Polygon
              points={pointsAttr([tBot, tRight, bRight, bBot])}
              fill={SWISS_COLORS.wallRight}
              stroke={SWISS_COLORS.wallRight}
              strokeWidth={0.6}
              strokeLinejoin="miter"
            />
            <Line
              x1={bBot[0]}
              y1={bBot[1]}
              x2={bRight[0]}
              y2={bRight[1]}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
            {(!block.hasNegY || block.diagPosXNegY) && (
              <Line
                x1={tRight[0]}
                y1={tRight[1]}
                x2={bRight[0]}
                y2={bRight[1]}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
            {(!block.hasPosY || block.diagPosXPosY) && (
              <Line
                x1={tBot[0]}
                y1={tBot[1]}
                x2={bBot[0]}
                y2={bBot[1]}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
          </G>
        )}

        <Polygon
          points={pointsAttr([tTop, tRight, tBot, tLeft])}
          fill={SWISS_COLORS.wallTop}
          stroke={SWISS_COLORS.wallTop}
          strokeWidth={0.7}
          strokeLinejoin="miter"
        />
        {!block.hasNegX && (
          <Line
            x1={tTop[0]}
            y1={tTop[1]}
            x2={tLeft[0]}
            y2={tLeft[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        )}
        {!block.hasNegY && (
          <Line
            x1={tTop[0]}
            y1={tTop[1]}
            x2={tRight[0]}
            y2={tRight[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        )}
        {!block.hasPosY && (
          <Line
            x1={tLeft[0]}
            y1={tLeft[1]}
            x2={tBot[0]}
            y2={tBot[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        )}
        {!block.hasPosX && (
          <Line
            x1={tBot[0]}
            y1={tBot[1]}
            x2={tRight[0]}
            y2={tRight[1]}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        )}
      </G>
    );
  };

  /** Отрисовка свободно оставленной на плитке пола катушки кабеля в стиле Swiss (без стойки). */
  const renderDroppedSpool = (pos: GridPos) => {
    const { wx: sx, wy: sy } = gridToWorld(pos.x, pos.y, baseStepX);
    const rx = hw * 0.4;
    const ry = hh * 0.4;
    const cylH = rx * 0.84;
    const spoolBotY = sy - 1;
    const spoolTopY = spoolBotY - cylH;

    return (
      <G key={`dropped-spool-${pos.x}-${pos.y}`}>
        <Ellipse
          cx={sx}
          cy={sy + hh * 0.06}
          rx={rx * 1.06}
          ry={ry * 1.06}
          fill={SWISS_COLORS.ink}
          fillOpacity={0.16}
        />
        <Ellipse
          cx={sx}
          cy={spoolBotY}
          rx={rx}
          ry={ry}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
        />
        <Rect
          x={sx - rx * 0.78}
          y={spoolTopY}
          width={rx * 1.56}
          height={cylH}
          fill={SWISS_COLORS.ink}
        />
        <Ellipse
          cx={sx}
          cy={spoolBotY - cylH * 0.14}
          rx={rx * 0.78}
          ry={ry * 0.78}
          fill={SWISS_COLORS.ink}
        />
        <Ellipse
          cx={sx}
          cy={spoolTopY}
          rx={rx}
          ry={ry}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
        />
        <Ellipse
          cx={sx}
          cy={spoolTopY}
          rx={rx * 0.46}
          ry={ry * 0.46}
          fill={SWISS_COLORS.orangePortal}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
        />
        <Circle
          cx={sx}
          cy={spoolTopY}
          r={Math.max(1.6, rx * 0.16)}
          fill={SWISS_COLORS.ink}
        />
      </G>
    );
  };

  const renderPlayerCube = (pos: GridPos) => {
    const g = getCubeGeometry(pos, baseStepX, hw, hh);
    const eyeW = g.cw * 0.52;
    const eyeH = g.ch * 0.48;
    const isInvisArmed = mode === 'PLAY' && invisibilityState === 'ARMED';
    const isNinjaActive = mode === 'PLAY' && invisibilityState === 'ACTIVE';

    const outerSilhouette: IsoPoint2D[] = [
      g.topFace[0],
      g.topFace[1],
      g.rightFace[2],
      g.rightFace[3],
      g.leftFace[3],
      g.leftFace[0],
    ];

    // Верхняя полоса объёмной маски «ниндзя» на левой и правой гранях куба
    const maskBandRatio = 0.44;
    const maskLeftFace: IsoPoint2D[] = [
      g.leftFace[0],
      g.leftFace[1],
      [g.leftFace[1][0], g.leftFace[1][1] + g.wallH * maskBandRatio],
      [g.leftFace[0][0], g.leftFace[0][1] + g.wallH * maskBandRatio],
    ];
    const maskRightFace: IsoPoint2D[] = [
      g.rightFace[0],
      g.rightFace[1],
      [g.rightFace[1][0], g.rightFace[1][1] + g.wallH * maskBandRatio],
      [g.rightFace[0][0], g.rightFace[0][1] + g.wallH * maskBandRatio],
    ];

    return (
      <G key={`player-${pos.x}-${pos.y}`}>
        {/* 1-я стадия невидимости (`ARMED`): жирный чёрный контур на полу и вокруг куба игрока */}
        {isInvisArmed && (
          <Polygon
            points={pointsAttr(diamondPoints(g.cx, g.cy + hh * 0.04, hw * 0.84, hh * 0.84))}
            fill={SWISS_COLORS.ink}
            fillOpacity={0.1}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2.6}
          />
        )}

        {/* В активном режиме «ниндзя» за кубом развеваются хвостики повязки */}
        {isNinjaActive && (
          <G>
            <Polygon
              points={pointsAttr(diamondPoints(g.cx, g.cy + hh * 0.04, hw * 0.82, hh * 0.82))}
              fill={SWISS_COLORS.ink}
              fillOpacity={0.14}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.8}
              strokeDasharray="3.5,2.5"
            />
            <Line
              x1={g.topFace[3][0]}
              y1={g.topFace[3][1] + g.wallH * 0.16}
              x2={g.topFace[3][0] - g.cw * 0.65}
              y2={g.topFace[3][1] - g.wallH * 0.28}
              stroke={SWISS_COLORS.ink}
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            <Line
              x1={g.topFace[3][0]}
              y1={g.topFace[3][1] + g.wallH * 0.26}
              x2={g.topFace[3][0] - g.cw * 0.56}
              y2={g.topFace[3][1] + g.wallH * 0.22}
              stroke={SWISS_COLORS.ink}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          </G>
        )}

        <Polygon
          points={pointsAttr(g.leftFace)}
          fill={isNinjaActive ? '#E3E5EA' : SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.rightFace)}
          fill={isNinjaActive ? '#C7CBD4' : SWISS_COLORS.subtleSide}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.topFace)}
          fill={isNinjaActive ? SWISS_COLORS.ink : SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {isNinjaActive ? (
          /* Объёмная маска «ниндзя»: чёрная повязка на верхних гранях и узкая белая прорезь глаз */
          <G>
            <Polygon
              points={pointsAttr(maskLeftFace)}
              fill={SWISS_COLORS.ink}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
            <Polygon
              points={pointsAttr(maskRightFace)}
              fill="#23262E"
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
            {/* Узкая световая прорезь маски на верхнем капюшоне */}
            <Polygon
              points={pointsAttr([
                [g.cx - g.cw * 0.44, g.topMidY - g.ch * 0.14],
                [g.cx + g.cw * 0.44, g.topMidY - g.ch * 0.14],
                [g.cx + g.cw * 0.34, g.topMidY + g.ch * 0.28],
                [g.cx - g.cw * 0.34, g.topMidY + g.ch * 0.28],
              ])}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1}
            />
            <Circle
              cx={g.cx - g.cw * 0.16}
              cy={g.topMidY + g.ch * 0.06}
              r={Math.max(1.8, g.cw * 0.11)}
              fill={SWISS_COLORS.ink}
            />
            <Circle
              cx={g.cx + g.cw * 0.16}
              cy={g.topMidY + g.ch * 0.06}
              r={Math.max(1.8, g.cw * 0.11)}
              fill={SWISS_COLORS.ink}
            />
          </G>
        ) : (
          <G>
            <Polygon
              points={pointsAttr(diamondPoints(g.cx, g.topMidY, eyeW, eyeH))}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.8}
              strokeLinejoin="round"
            />
            <Circle
              cx={g.cx}
              cy={g.topMidY}
              r={Math.max(2.2, g.cw * 0.16)}
              fill={SWISS_COLORS.ink}
            />
          </G>
        )}

        {/* Жирный чёрный внешний контур куба на 1-й стадии нажатия (`ARMED`) */}
        {isInvisArmed && (
          <Polygon
            points={pointsAttr(outerSilhouette)}
            fill="none"
            stroke={SWISS_COLORS.ink}
            strokeWidth={4.4}
            strokeLinejoin="round"
          />
        )}

        {mode === 'PLAY' && hasSpool && (
          <G>
            <Circle
              cx={g.cx - g.cw * 0.48}
              cy={g.topMidY + g.ch * 0.52 + g.wallH * 0.46}
              r={Math.max(4, g.cw * 0.24)}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.7}
            />
            <Circle
              cx={g.cx - g.cw * 0.48}
              cy={g.topMidY + g.ch * 0.52 + g.wallH * 0.46}
              r={Math.max(2, g.cw * 0.11)}
              fill={SWISS_COLORS.orangePortal}
            />
          </G>
        )}

        {mode === 'PLAY' && hasPortalGun && (
          <G>
            <Circle
              cx={g.cx + g.cw * 0.36}
              cy={g.topMidY + g.ch * 0.62 + g.wallH * 0.42}
              r={Math.max(2.3, g.cw * 0.12)}
              fill={SWISS_COLORS.orangePortal}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.2}
            />
            <Circle
              cx={g.cx + g.cw * 0.64}
              cy={g.topMidY + g.ch * 0.34 + g.wallH * 0.42}
              r={Math.max(2.3, g.cw * 0.12)}
              fill={SWISS_COLORS.bluePortal}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.2}
            />
          </G>
        )}

        {mode === 'PLAY' && hasHackRemote && (
          <Circle
            cx={g.cx + g.cw * 0.5}
            cy={g.topMidY + g.ch * 0.48 + g.wallH * 0.72}
            r={Math.max(2.3, g.cw * 0.13)}
            fill={SWISS_COLORS.hunterPathLine}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.2}
          />
        )}
      </G>
    );
  };

  const renderWoodenCrate = (crate: CrateEntity) => {
    const g = getCubeGeometry(crate.pos, baseStepX, hw, hh);
    const m = 0.2;

    const insetQuad = (quad: readonly IsoPoint2D[]): IsoPoint2D[] => {
      const [p00, p10, p11, p01] = quad;
      return [
        bilerpQuad(p00, p10, p11, p01, m, m),
        bilerpQuad(p00, p10, p11, p01, 1 - m, m),
        bilerpQuad(p00, p10, p11, p01, 1 - m, 1 - m),
        bilerpQuad(p00, p10, p11, p01, m, 1 - m),
      ];
    };

    const topFrame = insetQuad(g.topFace);
    const leftFrame = insetQuad(g.leftFace);
    const rightFrame = insetQuad(g.rightFace);

    return (
      <G key={`crate-${crate.id}`}>
        <Polygon
          points={pointsAttr(g.leftFace)}
          fill={SWISS_COLORS.crateLeft}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(leftFrame)}
          fill="none"
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.15}
          strokeLinejoin="round"
        />
        <Line
          x1={leftFrame[3][0]}
          y1={leftFrame[3][1]}
          x2={leftFrame[1][0]}
          y2={leftFrame[1][1]}
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.2}
          strokeLinecap="round"
        />

        <Polygon
          points={pointsAttr(g.rightFace)}
          fill={SWISS_COLORS.crateRight}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(rightFrame)}
          fill="none"
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.15}
          strokeLinejoin="round"
        />
        <Line
          x1={rightFrame[0][0]}
          y1={rightFrame[0][1]}
          x2={rightFrame[2][0]}
          y2={rightFrame[2][1]}
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.2}
          strokeLinecap="round"
        />

        <Polygon
          points={pointsAttr(g.topFace)}
          fill={SWISS_COLORS.crateTop}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(topFrame)}
          fill="none"
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.25}
          strokeLinejoin="round"
        />
        <Line
          x1={topFrame[3][0]}
          y1={topFrame[3][1]}
          x2={topFrame[1][0]}
          y2={topFrame[1][1]}
          stroke={SWISS_COLORS.crateBrace}
          strokeWidth={1.35}
          strokeLinecap="round"
        />
      </G>
    );
  };

  return (
    <>
      {elevatedItems.map((item) => {
        switch (item.kind) {
          case 'BARRIER_WALL':
            return renderBarrierWall(
              item.a,
              item.axis,
              item.edgeKey,
              item.channel,
              item.openProgress,
            );
          case 'WALL_BLOCK':
            return renderWallSubBlock(item.block);
          case 'EXIT_SERVER':
            return (
              <ExitServerSvg
                key={`exit-server-${item.pos.x}-${item.pos.y}`}
                pos={item.pos}
                exitChannel={item.exitChannel}
                revealProgress={item.revealProgress}
                mode={mode}
                baseStepX={baseStepX}
                hw={hw}
                hh={hh}
                isVictory={isVictory}
                victoryCableProgress={victoryCableProgress}
                matrixTick={matrixTick}
              />
            );
          case 'DROPPED_SPOOL':
            return renderDroppedSpool(item.pos);
          case 'PORTAL_GUN':
            return (
              <PortalGunSvg
                key={`portal-gun-${item.pos.x}-${item.pos.y}`}
                pos={item.pos}
                baseStepX={baseStepX}
                hw={hw}
                hh={hh}
              />
            );
          case 'HACK_REMOTE':
            return (
              <HackRemoteSvg
                key={`hack-remote-${item.pos.x}-${item.pos.y}`}
                pos={item.pos}
                baseStepX={baseStepX}
                hw={hw}
                hh={hh}
              />
            );
          case 'INVISIBILITY':
            return (
              <InvisibilityPickupSvg
                key={`invisibility-${item.pos.x}-${item.pos.y}`}
                pos={item.pos}
                baseStepX={baseStepX}
                hw={hw}
                hh={hh}
              />
            );
          case 'PLAYER':
            return renderPlayerCube(item.pos);
          case 'CRATE':
            return renderWoodenCrate(item.crate);
          case 'MONSTER':
            return (
              <MonsterCubeSvg
                key={`monster-${item.monster.id}`}
                monster={item.monster}
                mode={mode}
                baseStepX={baseStepX}
                hw={hw}
                hh={hh}
                isThreatAttacking={
                  activeThreatMonsterId !== null &&
                  item.monster.id === activeThreatMonsterId
                }
                isHackTarget={
                  mode === 'PLAY' && hackTargetIds.includes(item.monster.id)
                }
              />
            );
        }
      })}
      {mode === 'PLAY' && dissolvingEnemy && dissolveProgress < 1 && (
        <HologramDissolveSvg
          eliminated={dissolvingEnemy}
          progress={dissolveProgress}
          baseStepX={baseStepX}
          hw={hw}
          hh={hh}
        />
      )}
    </>
  );
};
