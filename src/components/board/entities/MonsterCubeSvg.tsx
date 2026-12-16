import React from 'react';
import { G, Line, Path, Polygon } from 'react-native-svg';
import { MonsterEntity, StudioMode } from '../../../types/game';
import { SWISS_COLORS } from '../../../theme/swissTheme';
import { getMonsterKind } from '../../../core';
import { getCubeGeometry, pointsAttr } from '../isoMath';

export interface MonsterCubeSvgProps {
  readonly monster: MonsterEntity;
  readonly mode: StudioMode;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
}

/**
 * Отрисовка куба монстра-бага (`PATROL` — чёрный куб с оранжевым шевроном,
 * `HUNTER` — зелёный в спокойном режиме слежки и красный в режиме преследования
 * с белым шевроном текущей ориентации).
 */
export const MonsterCubeSvg: React.FC<MonsterCubeSvgProps> = ({
  monster,
  mode,
  baseStepX,
  hw,
  hh,
}) => {
  const g = getCubeGeometry(monster.pos, baseStepX, hw, hh);
  const isHunter = getMonsterKind(monster) === 'HUNTER';
  const isHunterAlerted =
    isHunter && mode === 'PLAY' && Boolean(monster.isAlerted);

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

  const indicatorColor = isHunter ? SWISS_COLORS.white : SWISS_COLORS.monsterEye;
  const topFill = isHunter
    ? isHunterAlerted
      ? SWISS_COLORS.hunterActiveTop
      : SWISS_COLORS.hunterCalmTop
    : SWISS_COLORS.ink;
  const leftFill = isHunter
    ? isHunterAlerted
      ? SWISS_COLORS.hunterActiveLeft
      : SWISS_COLORS.hunterCalmLeft
    : SWISS_COLORS.ink;
  const rightFill = isHunter
    ? isHunterAlerted
      ? SWISS_COLORS.hunterActiveRight
      : SWISS_COLORS.hunterCalmRight
    : SWISS_COLORS.ink;

  return (
    <G>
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

      {!isHunter && (
        <Path
          d={`M ${g.cx - g.cw} ${g.topMidY} L ${g.cx} ${g.topMidY + g.ch} L ${g.cx + g.cw} ${g.topMidY} M ${g.cx} ${g.topMidY + g.ch} L ${g.cx} ${g.cy + g.ch}`}
          stroke={SWISS_COLORS.paper}
          strokeWidth={1.3}
          strokeOpacity={0.7}
          fill="none"
        />
      )}

      {/* Индикатор взгляда на передней грани и верхний шеврон направления движения/слежки */}
      {monster.dir === 'DOWN_LEFT' && (
        <Line
          x1={g.cx - g.cw * 0.72}
          y1={g.topMidY + g.ch * 0.28 + g.wallH * 0.38}
          x2={g.cx - g.cw * 0.22}
          y2={g.topMidY + g.ch * 0.78 + g.wallH * 0.38}
          stroke={indicatorColor}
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
          stroke={indicatorColor}
          strokeWidth={2.6}
          strokeLinecap="round"
        />
      )}
      <Polygon
        points={pointsAttr([tip, wingLeft, tailNotch, wingRight])}
        fill={indicatorColor}
      />
    </G>
  );
};
