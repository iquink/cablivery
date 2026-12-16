import React from 'react';
import {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  Path,
  Polygon,
  Rect,
} from 'react-native-svg';
import { GridPos, SignalChannel, StudioMode } from '../../../types/game';
import { CHANNEL_COLORS, SWISS_COLORS } from '../../../theme/swissTheme';
import { clamp, diamondPoints, gridToWorld, pointsAttr } from '../isoMath';

/** Параметры колонок падающих зелёных псевдосимволов («Матрица») на мониторе сервера EXIT. */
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

export interface ExitServerSvgProps {
  readonly pos: GridPos;
  readonly exitChannel: SignalChannel | null;
  readonly revealProgress: number;
  readonly mode: StudioMode;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
  readonly isVictory: boolean;
  readonly victoryCableProgress: number;
  readonly matrixTick: number;
}

/**
 * Отрисовка финиша `EXIT` в виде серверной стойки с монитором в стиле Swiss:
 * - `revealProgress ∈ (0..1]` управляет двухфазным выездом из-под земли по аналогии с барьерами:
 *   сначала из шахты выдвигается монитор, затем снизу поднимается корпус стойки;
 * - на победе (`isVictory`) в нижний порт стойки доводится финальный кабель, а на экране
 *   запускается векторная анимация зелёного потока символов без размытия шрифтов.
 */
export const ExitServerSvg: React.FC<ExitServerSvgProps> = ({
  pos,
  exitChannel,
  revealProgress,
  mode,
  baseStepX,
  hw,
  hh,
  isVictory,
  victoryCableProgress,
  matrixTick,
}) => {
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
    <G>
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

      {/* Стойка-ножка и корпус монитора сверху сервера */}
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
                          (colIdx * 3 +
                            row * 5 +
                            Math.floor(matrixTick * 0.7)) %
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
                    {/* Лаконичные строки терминала на экране до подключения кабеля */}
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
