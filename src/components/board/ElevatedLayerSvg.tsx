import React from 'react';
import {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Rect,
} from 'react-native-svg';
import {
  CrateEntity,
  EdgeKey,
  GridPos,
  MonsterEntity,
  SignalChannel,
  StudioMode,
} from '../../types/game';
import {
  CHANNEL_COLORS,
  CHANNEL_LEFT_COLORS,
  CHANNEL_RIGHT_COLORS,
  SWISS_COLORS,
} from '../../theme/swissTheme';
import { getMonsterKind } from '../../core';
import {
  bilerpQuad,
  clamp,
  diamondPoints,
  getBarrierBaseCorners,
  getCubeGeometry,
  gridToWorld,
  pointsAttr,
} from './isoMath';
import { ElevatedRenderItem, WallSubBlock } from './sceneGraph';

export interface ElevatedLayerSvgProps {
  readonly mode: StudioMode;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
  readonly hasSpool: boolean;
  readonly hasPortalGun: boolean;
  readonly isVictory?: boolean;
  readonly victoryCableProgress?: number;
  readonly matrixTick?: number;
  readonly elevatedItems: readonly ElevatedRenderItem[];
}

/** Палитра и параметры потоков зелёных псевдосимволов («Матрица») на мониторе сервера EXIT. */
const MATRIX_COLUMNS = [
  { offset: 0, speed: 1.0 },
  { offset: 3, speed: 1.35 },
  { offset: 6, speed: 0.85 },
  { offset: 2, speed: 1.5 },
  { offset: 5, speed: 1.1 },
  { offset: 1, speed: 1.25 },
] as const;

const MATRIX_TRAIL_COLORS = [
  '#9BFFB0',
  '#22FF66',
  '#00C853',
  '#0E7A38',
  '#073D1D',
] as const;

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
  isVictory = false,
  victoryCableProgress = 0,
  matrixTick = 0,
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

    const topColor = CHANNEL_COLORS[channel];
    const leftColor = CHANNEL_LEFT_COLORS[channel];
    const rightColor = CHANNEL_RIGHT_COLORS[channel];

    return (
      <G key={`barrier-wall-${edgeKey}`}>
        <Polygon
          points={pointsAttr([t0, t1, c1, c0])}
          fill={leftColor}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr([t1, t2, c2, c1])}
          fill={rightColor}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr([t0, t1, t2, t3])}
          fill={topColor}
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

  /**
   * Отрисовка финиша `EXIT` в виде серверной стойки с монитором в стиле Swiss (без галочки):
   * - `revealProgress ∈ (0..1]` управляет выездом из-под земли по аналогии с барьерами:
   *   сначала из люка выдвигается монитор, затем снизу поднимается корпус серверной стойки;
   * - экран монитора — тёмный терминал со швейцарскими строками вывода без «пройденной» галочки.
   */
  const renderExitServer = (
    pos: GridPos,
    exitChannel: SignalChannel | null,
    revealProgress: number,
  ) => {
    const progress = clamp(revealProgress, 0, 1);
    if (progress <= 0.02) return null;

    const { wx: cx, wy: cy } = gridToWorld(pos.x, pos.y, baseStepX);
    const sx = cx;
    const sy = cy - hh * 0.12;

    const rw = hw * 0.42;
    const rh = hh * 0.42;
    const maxRackH = Math.max(10.5, hw * 0.36);

    // Фаза 1: из шахты появляется монитор; фаза 2: снизу выезжает корпус сервера и поднимает монитор
    const monT = clamp(progress / 0.52, 0, 1);
    const rackT = clamp((progress - 0.32) / 0.68, 0, 1);
    const curRackH = maxRackH * rackT;
    const topY = sy - curRackH;

    const topFace = diamondPoints(sx, topY, rw, rh);
    const leftFace: [number, number][] = [
      [sx - rw, topY],
      [sx, topY + rh],
      [sx, sy + rh],
      [sx - rw, sy],
    ];
    const rightFace: [number, number][] = [
      [sx, topY + rh],
      [sx + rw, topY],
      [sx + rw, sy],
      [sx, sy + rh],
    ];

    // Геометрия монитора, выезжающего из люка и поднимающегося вместе с корпусом сервера
    const monW = Math.max(16, hw * 0.62);
    const maxMonH = Math.max(10.5, hh * 0.64);
    const curMonH = maxMonH * monT;
    const neckH = Math.max(2.4, maxRackH * 0.22) * rackT;
    const monBottomY = topY - neckH;
    const monTopY = monBottomY - curMonH;
    const monLeftX = sx - monW * 0.5;

    const bezelPad = Math.max(1.8, monW * 0.11);
    const scrX = monLeftX + bezelPad;
    const scrY = monTopY + bezelPad * 0.85;
    const scrW = Math.max(6, monW - bezelPad * 2);
    const scrH = Math.max(0, curMonH - bezelPad * 1.7);

    const showMatrixScreen =
      mode === 'PLAY' &&
      isVictory &&
      victoryCableProgress >= 0.45 &&
      monT > 0.7 &&
      scrH > 1.5;
    const isPluggedIn =
      mode === 'PLAY' && isVictory && victoryCableProgress >= 0.85;
    const clipId = `exit-scr-clip-${pos.x}-${pos.y}`;

    return (
      <G key={`exit-server-${pos.x}-${pos.y}`}>
        {/* Корпус серверной стойки выезжает из-под плитки */}
        {curRackH > 0.6 && (
          <G>
            {/* Подвод финального кабеля от центра плитки прямо в нижний порт серверной стойки */}
            {isPluggedIn && (
              <Line
                x1={sx}
                y1={cy}
                x2={sx}
                y2={sy + rh * 0.42}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.2}
                strokeLinecap="round"
              />
            )}
            <Polygon
              points={pointsAttr(leftFace)}
              fill={SWISS_COLORS.ink}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.7}
              strokeLinejoin="miter"
            />
            <Polygon
              points={pointsAttr(rightFace)}
              fill={SWISS_COLORS.subtleSide}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.7}
              strokeLinejoin="miter"
            />
            <Polygon
              points={pointsAttr(topFace)}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.7}
              strokeLinejoin="miter"
            />

            {rackT > 0.42 && (
              <G>
                {/* Передние слоты юнитов сервера (1U/2U) на левой грани */}
                <Line
                  x1={sx - rw * 0.78}
                  y1={topY + rh * 0.22 + curRackH * 0.34}
                  x2={sx - rw * 0.2}
                  y2={topY + rh * 0.8 + curRackH * 0.34}
                  stroke={SWISS_COLORS.white}
                  strokeWidth={1.25}
                  strokeLinecap="square"
                />
                <Line
                  x1={sx - rw * 0.78}
                  y1={topY + rh * 0.22 + curRackH * 0.68}
                  x2={sx - rw * 0.2}
                  y2={topY + rh * 0.8 + curRackH * 0.68}
                  stroke={SWISS_COLORS.white}
                  strokeWidth={1.25}
                  strokeLinecap="square"
                />
                {exitChannel && (
                  <Line
                    x1={sx + rw * 0.24}
                    y1={topY + rh * 0.76 + curRackH * 0.25}
                    x2={sx + rw * 0.78}
                    y2={topY + rh * 0.22 + curRackH * 0.25}
                    stroke={CHANNEL_COLORS[exitChannel]}
                    strokeWidth={2.2}
                    strokeLinecap="square"
                  />
                )}
                <Circle
                  cx={sx + rw * 0.52}
                  cy={topY + rh * 0.5 + curRackH * 0.66}
                  r={Math.max(1.7, hw * 0.055)}
                  fill={
                    isPluggedIn
                      ? '#00E676'
                      : exitChannel
                        ? CHANNEL_COLORS[exitChannel]
                        : SWISS_COLORS.white
                  }
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.1}
                />
              </G>
            )}
          </G>
        )}

        {/* Стойка-ножка и корпус монитора сверху сервера (без галочки) */}
        {neckH > 0.5 && (
          <Line
            x1={sx}
            y1={topY}
            x2={sx}
            y2={monBottomY}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2.4}
            strokeLinecap="square"
          />
        )}
        {curMonH > 1.2 && (
          <G>
            <Rect
              x={monLeftX}
              y={monTopY}
              width={monW}
              height={curMonH}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.8}
            />
            {scrH > 1.5 && (
              <G>
                <Rect
                  x={scrX}
                  y={scrY}
                  width={scrW}
                  height={scrH}
                  fill={showMatrixScreen ? '#06110A' : SWISS_COLORS.ink}
                />
                {showMatrixScreen ? (
                  <G>
                    {/*
                      Микро-анимация падающих зелёных псевдосимволов («Матрица») строго в границах экрана:
                      векторные глифы вместо SVG-текста остаются чёткими при любом зуме без размытия шрифтов.
                    */}
                    <Defs>
                      <ClipPath id={clipId}>
                        <Rect x={scrX} y={scrY} width={scrW} height={scrH} />
                      </ClipPath>
                    </Defs>
                    <G clipPath={`url(#${clipId})`}>
                      {MATRIX_COLUMNS.map((col, colIdx) => {
                        const colCount = MATRIX_COLUMNS.length;
                        const padX = Math.max(1, scrW * 0.08);
                        const usableW = Math.max(4, scrW - padX * 2);
                        const colStep = usableW / Math.max(1, colCount - 1);
                        const gx = scrX + padX + colIdx * colStep;
                        const cellH = Math.max(1.5, scrH / 5.4);
                        const cycleRows = 8;
                        const headRow =
                          (Math.floor(matrixTick * col.speed) + col.offset) %
                          cycleRows;
                        const glyphW = Math.max(1.0, colStep * 0.52);

                        return MATRIX_TRAIL_COLORS.map((color, trailIdx) => {
                          const row = headRow - trailIdx;
                          if (row < 0 || row > 6) return null;
                          const gy = scrY + 0.8 + row * cellH;
                          // Детерминированный выбор формы микро-глифа для живого мерцания потока
                          const shape =
                            (colIdx * 3 + row * 5 + Math.floor(matrixTick * 0.7)) %
                            4;
                          if (shape === 0) {
                            return (
                              <Rect
                                key={`m-${colIdx}-${trailIdx}`}
                                x={gx - glyphW * 0.45}
                                y={gy}
                                width={glyphW * 0.9}
                                height={cellH * 0.62}
                                fill={color}
                              />
                            );
                          }
                          if (shape === 1) {
                            return (
                              <Path
                                key={`m-${colIdx}-${trailIdx}`}
                                d={`M ${(gx - glyphW * 0.5).toFixed(2)} ${gy.toFixed(2)} L ${(gx + glyphW * 0.5).toFixed(2)} ${gy.toFixed(2)} M ${gx.toFixed(2)} ${gy.toFixed(2)} L ${gx.toFixed(2)} ${(gy + cellH * 0.68).toFixed(2)}`}
                                stroke={color}
                                strokeWidth={0.85}
                                strokeLinecap="square"
                                fill="none"
                              />
                            );
                          }
                          if (shape === 2) {
                            return (
                              <Path
                                key={`m-${colIdx}-${trailIdx}`}
                                d={`M ${(gx - glyphW * 0.45).toFixed(2)} ${gy.toFixed(2)} L ${(gx - glyphW * 0.45).toFixed(2)} ${(gy + cellH * 0.62).toFixed(2)} L ${(gx + glyphW * 0.45).toFixed(2)} ${(gy + cellH * 0.62).toFixed(2)}`}
                                stroke={color}
                                strokeWidth={0.85}
                                strokeLinecap="square"
                                fill="none"
                              />
                            );
                          }
                          return (
                            <G key={`m-${colIdx}-${trailIdx}`}>
                              <Rect
                                x={gx - glyphW * 0.4}
                                y={gy}
                                width={glyphW * 0.8}
                                height={cellH * 0.28}
                                fill={color}
                              />
                              <Rect
                                x={gx - glyphW * 0.25}
                                y={gy + cellH * 0.4}
                                width={glyphW * 0.65}
                                height={cellH * 0.28}
                                fill={color}
                              />
                            </G>
                          );
                        });
                      })}
                    </G>
                    <Rect
                      x={scrX + 0.35}
                      y={scrY + 0.35}
                      width={Math.max(0, scrW - 0.7)}
                      height={Math.max(0, scrH - 0.7)}
                      fill="none"
                      stroke="#00C853"
                      strokeOpacity={0.42}
                      strokeWidth={0.7}
                    />
                  </G>
                ) : (
                  monT > 0.7 && (
                    <G>
                      {/* Лаконичные строки терминала на экране вместо галочки */}
                      <Line
                        x1={scrX + scrW * 0.16}
                        y1={scrY + scrH * 0.36}
                        x2={scrX + scrW * 0.82}
                        y2={scrY + scrH * 0.36}
                        stroke={SWISS_COLORS.white}
                        strokeWidth={1.2}
                        strokeLinecap="square"
                      />
                      <Line
                        x1={scrX + scrW * 0.16}
                        y1={scrY + scrH * 0.66}
                        x2={scrX + scrW * 0.56}
                        y2={scrY + scrH * 0.66}
                        stroke={SWISS_COLORS.white}
                        strokeWidth={1.2}
                        strokeLinecap="square"
                      />
                    </G>
                  )
                )}
              </G>
            )}
          </G>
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

  /**
   * Объёмная изометрическая `Tunnel Gun` в стиле Swiss minimalism:
   * плоские грани без градиентов и свечения, чёткий контур `#111111`,
   * мягкая изометрическая тень, задний аккумулятор (`#FF5500`), белый корпус
   * с парным энергоядром (`#FF5500` + `#0066FF`) и графитовый ствол с синим кольцом и «усиками».
   */
  const renderPortalGunItem = (pos: GridPos) => {
    const { wx, wy } = gridToWorld(pos.x, pos.y, baseStepX);
    const unitH = Math.max(12, hw * 0.48);

    // Локальная изометрическая проекция внутри клетки: u — вдоль ствола (+X), v — поперёк (+Y), z — вверх
    const iso = (u: number, v: number, z: number): [number, number] => [
      wx + (u - v) * hw,
      wy + (u + v) * hh - z * unitH,
    ];

    const renderIsoBox = (
      key: string,
      u0: number,
      u1: number,
      v0: number,
      v1: number,
      z0: number,
      z1: number,
      fills: {
        readonly top: string;
        readonly left: string;
        readonly right: string;
      },
      strokeWidth = 1.5,
    ) => {
      const topPoly: [number, number][] = [
        iso(u0, v0, z1),
        iso(u1, v0, z1),
        iso(u1, v1, z1),
        iso(u0, v1, z1),
      ];
      const leftPoly: [number, number][] = [
        iso(u0, v1, z1),
        iso(u1, v1, z1),
        iso(u1, v1, z0),
        iso(u0, v1, z0),
      ];
      const rightPoly: [number, number][] = [
        iso(u1, v1, z1),
        iso(u1, v0, z1),
        iso(u1, v0, z0),
        iso(u1, v1, z0),
      ];
      return (
        <G key={key}>
          <Polygon
            points={pointsAttr(leftPoly)}
            fill={fills.left}
            stroke={SWISS_COLORS.ink}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
          <Polygon
            points={pointsAttr(rightPoly)}
            fill={fills.right}
            stroke={SWISS_COLORS.ink}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
          <Polygon
            points={pointsAttr(topPoly)}
            fill={fills.top}
            stroke={SWISS_COLORS.ink}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
        </G>
      );
    };

    const shadowPoly: [number, number][] = [
      iso(-0.56, -0.25, 0),
      iso(0.64, -0.25, 0),
      iso(0.64, 0.27, 0),
      iso(-0.56, 0.27, 0),
    ];

    // Аккумуляторный элемент (#FF5500) на заднем блоке
    const rearOrangeTop: [number, number][] = [
      iso(-0.46, -0.11, 0.5),
      iso(-0.26, -0.11, 0.5),
      iso(-0.26, 0.11, 0.5),
      iso(-0.46, 0.11, 0.5),
    ];
    const rearOrangeSide: [number, number][] = [
      iso(-0.46, 0.19, 0.4),
      iso(-0.26, 0.19, 0.4),
      iso(-0.26, 0.19, 0.22),
      iso(-0.46, 0.19, 0.22),
    ];

    // Центральная камера двойного портального ядра на верхней плоскости корпуса
    const coreFrameTop: [number, number][] = [
      iso(-0.13, -0.15, 0.64),
      iso(0.21, -0.15, 0.64),
      iso(0.21, 0.15, 0.64),
      iso(-0.13, 0.15, 0.64),
    ];
    const orangeCoreTop: [number, number][] = [
      iso(-0.1, -0.11, 0.64),
      iso(0.03, -0.11, 0.64),
      iso(0.03, 0.11, 0.64),
      iso(-0.1, 0.11, 0.64),
    ];
    const blueCoreTop: [number, number][] = [
      iso(0.06, -0.11, 0.64),
      iso(0.18, -0.11, 0.64),
      iso(0.18, 0.11, 0.64),
      iso(0.06, 0.11, 0.64),
    ];

    // Боковые акцентные индикаторы корпуса (левая освещённая грань)
    const sideOrangeBar: [number, number][] = [
      iso(-0.12, 0.24, 0.46),
      iso(0.03, 0.24, 0.46),
      iso(0.03, 0.24, 0.34),
      iso(-0.12, 0.24, 0.34),
    ];
    const sideBlueBar: [number, number][] = [
      iso(0.07, 0.24, 0.46),
      iso(0.2, 0.24, 0.46),
      iso(0.2, 0.24, 0.34),
      iso(0.07, 0.24, 0.34),
    ];

    // Выходное сопло ствола и пара геометрических эмиттер-усиков
    const muzzlePort: [number, number][] = [
      iso(0.58, -0.07, 0.41),
      iso(0.58, 0.07, 0.41),
      iso(0.58, 0.07, 0.25),
      iso(0.58, -0.07, 0.25),
    ];
    const prongTopStart = iso(0.55, -0.11, 0.42);
    const prongTopEnd = iso(0.72, -0.14, 0.46);
    const prongBotStart = iso(0.55, 0.11, 0.26);
    const prongBotEnd = iso(0.72, 0.14, 0.22);

    return (
      <G key={`portal-gun-${pos.x}-${pos.y}`}>
        {/* Мягкая изометрическая тень под пушкой на плитке */}
        <Polygon
          points={pointsAttr(shadowPoly)}
          fill={SWISS_COLORS.ink}
          fillOpacity={0.14}
        />

        {/* Опорная подставка-лыжа под центральным узлом */}
        {renderIsoBox(
          'pg-stand',
          -0.28,
          0.22,
          -0.16,
          0.16,
          0.0,
          0.09,
          {
            top: '#3B4048',
            left: '#23262B',
            right: SWISS_COLORS.ink,
          },
          1.2,
        )}

        {/* Задний аккумуляторный блок */}
        {renderIsoBox(
          'pg-rear',
          -0.54,
          -0.18,
          -0.19,
          0.19,
          0.09,
          0.5,
          {
            top: '#343942',
            left: '#23272E',
            right: SWISS_COLORS.ink,
          },
          1.5,
        )}
        <Polygon
          points={pointsAttr(rearOrangeTop)}
          fill={SWISS_COLORS.orangePortal}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.1}
        />
        <Polygon
          points={pointsAttr(rearOrangeSide)}
          fill={SWISS_COLORS.orangePortal}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.0}
        />

        {/* Основной белый корпус и центральный энергоузел */}
        {renderIsoBox(
          'pg-body',
          -0.2,
          0.28,
          -0.24,
          0.24,
          0.08,
          0.64,
          {
            top: SWISS_COLORS.white,
            left: SWISS_COLORS.subtleSide,
            right: '#CFCFC7',
          },
          1.65,
        )}
        <Polygon
          points={pointsAttr(coreFrameTop)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1}
        />
        <Polygon points={pointsAttr(orangeCoreTop)} fill={SWISS_COLORS.orangePortal} />
        <Polygon points={pointsAttr(blueCoreTop)} fill={SWISS_COLORS.bluePortal} />
        <Polygon
          points={pointsAttr(sideOrangeBar)}
          fill={SWISS_COLORS.orangePortal}
          stroke={SWISS_COLORS.ink}
          strokeWidth={0.95}
        />
        <Polygon
          points={pointsAttr(sideBlueBar)}
          fill={SWISS_COLORS.bluePortal}
          stroke={SWISS_COLORS.ink}
          strokeWidth={0.95}
        />

        {/* Передний ствол и синее фокусирующее кольцо эмиттера */}
        {renderIsoBox(
          'pg-barrel-base',
          0.28,
          0.37,
          -0.14,
          0.14,
          0.18,
          0.48,
          {
            top: '#444A54',
            left: '#2B2F36',
            right: SWISS_COLORS.ink,
          },
          1.4,
        )}
        {renderIsoBox(
          'pg-collar',
          0.37,
          0.48,
          -0.16,
          0.16,
          0.16,
          0.51,
          {
            top: '#3385FF',
            left: SWISS_COLORS.bluePortal,
            right: '#004EC4',
          },
          1.4,
        )}
        {renderIsoBox(
          'pg-muzzle',
          0.48,
          0.58,
          -0.12,
          0.12,
          0.2,
          0.46,
          {
            top: '#3B4048',
            left: '#23262B',
            right: SWISS_COLORS.ink,
          },
          1.4,
        )}
        <Polygon
          points={pointsAttr(muzzlePort)}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.0}
        />

        {/* Передние эмиттер-усики ствола */}
        <Line
          x1={prongTopStart[0]}
          y1={prongTopStart[1]}
          x2={prongTopEnd[0]}
          y2={prongTopEnd[1]}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2.0}
          strokeLinecap="square"
        />
        <Line
          x1={prongBotStart[0]}
          y1={prongBotStart[1]}
          x2={prongBotEnd[0]}
          y2={prongBotEnd[1]}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2.0}
          strokeLinecap="square"
        />
      </G>
    );
  };

  const renderPlayerCube = (pos: GridPos) => {
    const g = getCubeGeometry(pos, baseStepX, hw, hh);
    const eyeW = g.cw * 0.52;
    const eyeH = g.ch * 0.48;

    return (
      <G key={`player-${pos.x}-${pos.y}`}>
        <Polygon
          points={pointsAttr(g.leftFace)}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.rightFace)}
          fill={SWISS_COLORS.subtleSide}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.topFace)}
          fill={SWISS_COLORS.white}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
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
      </G>
    );
  };

  const renderWoodenCrate = (crate: CrateEntity) => {
    const g = getCubeGeometry(crate.pos, baseStepX, hw, hh);
    const m = 0.2;

    const [t00, t10, t11, t01] = g.topFace;
    const topFrame: [number, number][] = [
      bilerpQuad(t00, t10, t11, t01, m, m),
      bilerpQuad(t00, t10, t11, t01, 1 - m, m),
      bilerpQuad(t00, t10, t11, t01, 1 - m, 1 - m),
      bilerpQuad(t00, t10, t11, t01, m, 1 - m),
    ];

    const [l00, l10, l11, l01] = g.leftFace;
    const leftFrame: [number, number][] = [
      bilerpQuad(l00, l10, l11, l01, m, m),
      bilerpQuad(l00, l10, l11, l01, 1 - m, m),
      bilerpQuad(l00, l10, l11, l01, 1 - m, 1 - m),
      bilerpQuad(l00, l10, l11, l01, m, 1 - m),
    ];

    const [r00, r10, r11, r01] = g.rightFace;
    const rightFrame: [number, number][] = [
      bilerpQuad(r00, r10, r11, r01, m, m),
      bilerpQuad(r00, r10, r11, r01, 1 - m, m),
      bilerpQuad(r00, r10, r11, r01, 1 - m, 1 - m),
      bilerpQuad(r00, r10, r11, r01, m, 1 - m),
    ];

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

  const renderMonsterCube = (monster: MonsterEntity) => {
    const g = getCubeGeometry(monster.pos, baseStepX, hw, hh);
    const isHunter = getMonsterKind(monster) === 'HUNTER';
    const isHunterAlerted = isHunter && mode === 'PLAY' && Boolean(monster.isAlerted);

    let ux = 0;
    let uy = 0;
    switch (monster.dir) {
      case 'UP_LEFT':
        ux = -1;
        uy = -1;
        break;
      case 'UP_RIGHT':
        ux = 1;
        uy = -1;
        break;
      case 'DOWN_RIGHT':
        ux = 1;
        uy = 1;
        break;
      case 'DOWN_LEFT':
        ux = -1;
        uy = 1;
        break;
    }

    const px = -uy;
    const py = ux;

    const tip: [number, number] = [
      g.cx + ux * g.cw * 0.52,
      g.topMidY + uy * g.ch * 0.52,
    ];
    const wingLeft: [number, number] = [
      g.cx - ux * g.cw * 0.24 + px * g.cw * 0.32,
      g.topMidY - uy * g.ch * 0.24 + py * g.ch * 0.32,
    ];
    const tailNotch: [number, number] = [
      g.cx - ux * g.cw * 0.08,
      g.topMidY - uy * g.ch * 0.08,
    ];
    const wingRight: [number, number] = [
      g.cx - ux * g.cw * 0.24 - px * g.cw * 0.32,
      g.topMidY - uy * g.ch * 0.24 - py * g.ch * 0.32,
    ];

    if (isHunter) {
      const topFill = isHunterAlerted
        ? SWISS_COLORS.hunterActiveTop
        : SWISS_COLORS.hunterCalmTop;
      const leftFill = isHunterAlerted
        ? SWISS_COLORS.hunterActiveLeft
        : SWISS_COLORS.hunterCalmLeft;
      const rightFill = isHunterAlerted
        ? SWISS_COLORS.hunterActiveRight
        : SWISS_COLORS.hunterCalmRight;

      return (
        <G key={`monster-${monster.id}`}>
          <Polygon
            points={pointsAttr(g.leftFace)}
            fill={leftFill}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Polygon
            points={pointsAttr(g.rightFace)}
            fill={rightFill}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Polygon
            points={pointsAttr(g.topFace)}
            fill={topFill}
            stroke={SWISS_COLORS.ink}
            strokeWidth={2}
            strokeLinejoin="round"
          />

          {/* И в спокойном (зелёном), и в активном (красном) состоянии видна точная ориентация слежки/хода */}
          <G>
            {monster.dir === 'DOWN_LEFT' && (
              <Line
                x1={g.cx - g.cw * 0.72}
                y1={g.topMidY + g.ch * 0.28 + g.wallH * 0.38}
                x2={g.cx - g.cw * 0.22}
                y2={g.topMidY + g.ch * 0.78 + g.wallH * 0.38}
                stroke={SWISS_COLORS.white}
                strokeWidth={2.6}
                strokeLinecap="round"
              />
            )}
            {monster.dir === 'DOWN_RIGHT' && (
              <Line
                x1={g.cx + g.cw * 0.22}
                y1={g.topMidY + g.ch * 0.78 + g.wallH * 0.38}
                x2={g.cx + g.cw * 0.72}
                y2={g.topMidY + g.ch * 0.28 + g.wallH * 0.38}
                stroke={SWISS_COLORS.white}
                strokeWidth={2.6}
                strokeLinecap="round"
              />
            )}
            <Polygon
              points={pointsAttr([tip, wingLeft, tailNotch, wingRight])}
              fill={SWISS_COLORS.white}
            />
          </G>
        </G>
      );
    }

    return (
      <G key={`monster-${monster.id}`}>
        <Polygon
          points={pointsAttr(g.leftFace)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.rightFace)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Polygon
          points={pointsAttr(g.topFace)}
          fill={SWISS_COLORS.ink}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Path
          d={`M ${g.cx - g.cw} ${g.topMidY} L ${g.cx} ${g.topMidY + g.ch} L ${g.cx + g.cw} ${g.topMidY} M ${g.cx} ${g.topMidY + g.ch} L ${g.cx} ${g.cy + g.ch}`}
          stroke={SWISS_COLORS.paper}
          strokeWidth={1.3}
          strokeOpacity={0.7}
          fill="none"
        />
        {monster.dir === 'DOWN_LEFT' && (
          <Line
            x1={g.cx - g.cw * 0.72}
            y1={g.topMidY + g.ch * 0.28 + g.wallH * 0.38}
            x2={g.cx - g.cw * 0.22}
            y2={g.topMidY + g.ch * 0.78 + g.wallH * 0.38}
            stroke={SWISS_COLORS.monsterEye}
            strokeWidth={2.6}
            strokeLinecap="round"
          />
        )}
        {monster.dir === 'DOWN_RIGHT' && (
          <Line
            x1={g.cx + g.cw * 0.22}
            y1={g.topMidY + g.ch * 0.78 + g.wallH * 0.38}
            x2={g.cx + g.cw * 0.72}
            y2={g.topMidY + g.ch * 0.28 + g.wallH * 0.38}
            stroke={SWISS_COLORS.monsterEye}
            strokeWidth={2.6}
            strokeLinecap="round"
          />
        )}
        <Polygon
          points={pointsAttr([tip, wingLeft, tailNotch, wingRight])}
          fill={SWISS_COLORS.monsterEye}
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
            return renderExitServer(
              item.pos,
              item.exitChannel,
              item.revealProgress,
            );
          case 'DROPPED_SPOOL':
            return renderDroppedSpool(item.pos);
          case 'PORTAL_GUN':
            return renderPortalGunItem(item.pos);
          case 'PLAYER':
            return renderPlayerCube(item.pos);
          case 'CRATE':
            return renderWoodenCrate(item.crate);
          case 'MONSTER':
            return renderMonsterCube(item.monster);
        }
      })}
    </>
  );
};

