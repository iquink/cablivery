import React from 'react';
import { Circle, Ellipse, G, Line, Path, Polygon } from 'react-native-svg';
import { GridDirection, MonsterEntity, StudioMode } from '../../../types/game';
import { SWISS_COLORS } from '../../../theme/swissTheme';
import { getMonsterKind } from '../../../core';
import { getCubeGeometry, pointsAttr } from '../isoMath';

export interface MonsterCubeSvgProps {
  readonly monster: MonsterEntity;
  readonly mode: StudioMode;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
  /** `true`, если этот юнит прямо сейчас выполняет фазу `ALERT` или `ATTACK` единой реакции. */
  readonly isThreatAttacking?: boolean;
  /** `true`, если активен режим прицеливания радиопульта взлома — обводит цель ярко-красным контуром. */
  readonly isHackTarget?: boolean;
}

/** Возвращает изометрический вектор направления `(ux, uy)` и перпендикуляр `(px, py)` для шеврона. */
function getIsoDirectionBasis(dir: GridDirection): {
  readonly ux: number;
  readonly uy: number;
  readonly px: number;
  readonly py: number;
} {
  let ux = 0;
  let uy = 0;
  switch (dir) {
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
  return { ux, uy, px: -uy, py: ux };
}

/**
 * Единая геометрия стрелки-шеврона направления для всех трёх типов юнитов (`PATROL`, `HUNTER`, `SENTRY`),
 * чтобы ориентация взгляда/патруля всегда читалась одинаково на изометрической сетке.
 */
function buildDirectionChevronPoints(
  cx: number,
  topMidY: number,
  cw: number,
  ch: number,
  dir: GridDirection,
): [number, number][] {
  const { ux, uy, px, py } = getIsoDirectionBasis(dir);
  const tip: [number, number] = [cx + ux * cw * 0.52, topMidY + uy * ch * 0.52];
  const wingLeft: [number, number] = [
    cx - ux * cw * 0.24 + px * cw * 0.32,
    topMidY - uy * ch * 0.24 + py * ch * 0.32,
  ];
  const tailNotch: [number, number] = [
    cx - ux * cw * 0.08,
    topMidY - uy * ch * 0.08,
  ];
  const wingRight: [number, number] = [
    cx - ux * cw * 0.24 - px * cw * 0.32,
    topMidY - uy * ch * 0.24 - py * ch * 0.32,
  ];
  return [tip, wingLeft, tailNotch, wingRight];
}

/**
 * Отрисовка юнитов-угроз:
 * - `PATROL` — чёрный куб с оранжевым шевроном направления;
 * - `HUNTER` — изометрический куб (зелёный в покое, красный при тревоге/атаке) с белым шевроном;
 * - `SENTRY` — круглый робот-часовой в духе Deus Ex GO (зелёный по умолчанию, красный при тревоге/атаке)
 *   с тем же белым шевроном направления, что и у `PATROL`/`HUNTER`.
 */
export const MonsterCubeSvg: React.FC<MonsterCubeSvgProps> = ({
  monster,
  mode,
  baseStepX,
  hw,
  hh,
  isThreatAttacking = false,
  isHackTarget = false,
}) => {
  const g = getCubeGeometry(monster.pos, baseStepX, hw, hh);
  const kind = getMonsterKind(monster);
  const isAlertedInPlay =
    mode === 'PLAY' && (Boolean(monster.isAlerted) || isThreatAttacking);

  // Круглый стационарный робот-часовой (`SENTRY`) в стиле Deus Ex GO
  if (kind === 'SENTRY') {
    const rx = g.cw * 0.88;
    const ry = g.ch * 0.88;
    const cylH = g.wallH * 0.78;
    const baseY = g.cy + hh * 0.06;
    const topY = baseY - cylH;

    const topFill = isAlertedInPlay
      ? SWISS_COLORS.hunterActiveTop
      : SWISS_COLORS.hunterCalmTop;
    const bodyFill = isAlertedInPlay
      ? SWISS_COLORS.hunterActiveLeft
      : SWISS_COLORS.hunterCalmLeft;
    const rimFill = isAlertedInPlay
      ? SWISS_COLORS.hunterActiveRight
      : SWISS_COLORS.hunterCalmRight;

    const chevronPts = buildDirectionChevronPoints(
      g.cx,
      topY,
      rx * 0.92,
      ry * 0.92,
      monster.dir,
    );

    const { ux, uy } = getIsoDirectionBasis(monster.dir);
    const frontLensX = g.cx + ux * rx * 0.62;
    const frontLensY = topY + cylH * 0.45 + uy * ry * 0.35;
    const showFrontLens =
      monster.dir === 'DOWN_LEFT' || monster.dir === 'DOWN_RIGHT';

    return (
      <G>
        {/* Опорная тень и пульсирующее красное кольцо тревоги при активации */}
        <Ellipse
          cx={g.cx}
          cy={baseY + hh * 0.06}
          rx={rx * 1.12}
          ry={ry * 1.12}
          fill={isAlertedInPlay ? SWISS_COLORS.hunterPathLine : SWISS_COLORS.ink}
          fillOpacity={isAlertedInPlay ? 0.24 : 0.18}
          stroke={isAlertedInPlay ? SWISS_COLORS.hunterPathLine : 'none'}
          strokeWidth={isAlertedInPlay ? 1.8 : 0}
        />

        {/* Цилиндрический корпус часового (юбка + нижняя дуга) */}
        <Path
          d={`M ${g.cx - rx} ${topY} L ${g.cx - rx} ${baseY} A ${rx} ${ry} 0 0 0 ${g.cx + rx} ${baseY} L ${g.cx + rx} ${topY} Z`}
          fill={bodyFill}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {/* Тёмная теневая правая половина цилиндра для изометрического объёма */}
        <Path
          d={`M ${g.cx} ${topY + ry} L ${g.cx} ${baseY + ry} A ${rx} ${ry} 0 0 0 ${g.cx + rx} ${baseY} L ${g.cx + rx} ${topY} A ${rx} ${ry} 0 0 1 ${g.cx} ${topY + ry} Z`}
          fill={rimFill}
        />

        {/* Тонкий технический ободок-стык посередине корпуса */}
        <Path
          d={`M ${g.cx - rx} ${topY + cylH * 0.56} A ${rx} ${ry} 0 0 0 ${g.cx + rx} ${topY + cylH * 0.56}`}
          fill="none"
          stroke={SWISS_COLORS.ink}
          strokeWidth={1.2}
          strokeOpacity={0.55}
        />

        {/* Оптический визор на передней дуге корпуса при взгляде на зрителя */}
        {showFrontLens && (
          <Circle
            cx={frontLensX}
            cy={frontLensY}
            r={Math.max(2.1, rx * 0.14)}
            fill={isAlertedInPlay ? SWISS_COLORS.white : SWISS_COLORS.white}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.1}
          />
        )}

        {/* Верхний круглый купол часового + концентрическое сенсорное кольцо */}
        <Ellipse
          cx={g.cx}
          cy={topY}
          rx={rx}
          ry={ry}
          fill={topFill}
          stroke={SWISS_COLORS.ink}
          strokeWidth={2}
        />
        <Ellipse
          cx={g.cx}
          cy={topY}
          rx={rx * 0.68}
          ry={ry * 0.68}
          fill="none"
          stroke={SWISS_COLORS.white}
          strokeWidth={1.1}
          strokeOpacity={isAlertedInPlay ? 0.9 : 0.45}
        />

        {/* Идентичная стрелка направления, как у PATROL и HUNTER */}
        <Polygon points={pointsAttr(chevronPts)} fill={SWISS_COLORS.white} />

        {/* Ярко-красный контур доступной цели одноразового радиопульта взлома */}
        {isHackTarget && (
          <G>
            <Path
              d={`M ${g.cx - rx} ${topY} L ${g.cx - rx} ${baseY} A ${rx} ${ry} 0 0 0 ${g.cx + rx} ${baseY} L ${g.cx + rx} ${topY}`}
              fill="none"
              stroke={SWISS_COLORS.hunterPathLine}
              strokeWidth={3.2}
              strokeLinejoin="round"
            />
            <Ellipse
              cx={g.cx}
              cy={topY}
              rx={rx + 1}
              ry={ry + 1}
              fill="none"
              stroke={SWISS_COLORS.hunterPathLine}
              strokeWidth={3}
            />
          </G>
        )}
      </G>
    );
  }

  const isHunter = kind === 'HUNTER';
  const isHunterAlerted = isHunter && isAlertedInPlay;
  const chevronPts = buildDirectionChevronPoints(
    g.cx,
    g.topMidY,
    g.cw,
    g.ch,
    monster.dir,
  );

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
      {isHunterAlerted && (
        <Ellipse
          cx={g.cx}
          cy={g.cy + hh * 0.08}
          rx={g.cw * 1.14}
          ry={g.ch * 1.14}
          fill={SWISS_COLORS.hunterPathLine}
          fillOpacity={isThreatAttacking ? 0.24 : 0.14}
          stroke={SWISS_COLORS.hunterPathLine}
          strokeWidth={isThreatAttacking ? 1.8 : 1.2}
        />
      )}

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
      <Polygon points={pointsAttr(chevronPts)} fill={indicatorColor} />

      {/* Ярко-красный контур доступной цели одноразового радиопульта взлома */}
      {isHackTarget && (
        <G>
          <Polygon
            points={pointsAttr([
              g.topFace[0],
              g.topFace[1],
              g.rightFace[2],
              g.rightFace[3],
              g.leftFace[3],
              g.leftFace[0],
            ])}
            fill="none"
            stroke={SWISS_COLORS.hunterPathLine}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
          <Polygon
            points={pointsAttr(g.topFace)}
            fill="none"
            stroke={SWISS_COLORS.hunterPathLine}
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
        </G>
      )}
    </G>
  );
};
