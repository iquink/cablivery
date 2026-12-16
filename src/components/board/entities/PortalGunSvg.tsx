import React from 'react';
import { G, Line, Polygon } from 'react-native-svg';
import { GridPos } from '../../../types/game';
import { SWISS_COLORS } from '../../../theme/swissTheme';
import { gridToWorld, pointsAttr } from '../isoMath';

export interface PortalGunSvgProps {
  readonly pos: GridPos;
  readonly baseStepX: number;
  readonly hw: number;
  readonly hh: number;
}

/**
 * Объёмная изометрическая `Tunnel Gun` в стиле Swiss minimalism:
 * плоские грани без градиентов и свечения, чёткий контур `#111111`,
 * мягкая изометрическая тень, задний аккумулятор (`#FF5500`), белый корпус
 * с парным энергоядром (`#FF5500` + `#0066FF`) и графитовый ствол с синим кольцом и «усиками».
 */
export const PortalGunSvg: React.FC<PortalGunSvgProps> = ({
  pos,
  baseStepX,
  hw,
  hh,
}) => {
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
    <G>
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
      <Polygon
        points={pointsAttr(orangeCoreTop)}
        fill={SWISS_COLORS.orangePortal}
      />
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
