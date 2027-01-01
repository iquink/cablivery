import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Polygon,
  Polyline,
  Rect,
} from 'react-native-svg';
import { LevelData, PortalColor } from '../../types/game';
import {
  DEFAULT_MAX_UNDOS,
  DIRECTION_VECTORS,
  createGameStateFromLevel,
  getAvailableCrateMoves,
  getValidPortalTargets,
  makeEdgeKey,
  movePlayer,
  placePortal,
  pullCrate,
  pushCrate,
  toggleSpool,
} from '../../core';
import {
  ONBOARDING_CAROUSEL_ORDER,
  OnboardingTipKind,
  getOnboardingLoopDurationMs,
} from '../../storage/onboardingStorage';
import {
  BOARD_COLORS,
  BORDERS,
  GAP,
  ShellTheme,
  SPACING,
  SWISS_COLORS,
  TYPOGRAPHY,
} from '../../theme';
import { useAppPreferences } from '../../i18n';
import {
  IsoPoint2D,
  TILE_RATIO,
  bilerpQuad,
  clamp,
  diamondPoints,
  gridToWorld,
  pointsAttr,
} from '../board/isoMath';
import { buildPortalAimCrosshair } from '../board/sceneGraph';
import { ExitServerSvg } from '../board/entities/ExitServerSvg';
import { UiIconButton } from '../ui';
import { ModalShell } from './ModalShell';

const PORTAL_DEMO_STEP_X = 34;

const PORTAL_DEMO_LEVEL: LevelData = {
  width: 4,
  height: 1,
  tiles: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 3, y: 0 },
  ],
  edges: [makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 })],
  barriers: [],
  playerStart: { x: 0, y: 0 },
  exitPos: null,
  exitChannel: null,
  portalGunPos: { x: 0, y: 0 },
  crates: [],
  walls: [],
  monsters: [],
  repeaters: [],
  spoolStands: [],
  pressurePlates: [],
  maxCableLength: null,
  hardcoreMode: false,
  unlimitedUndos: true,
  maxUndos: DEFAULT_MAX_UNDOS,
};

const PORTAL_DEMO_SNAPSHOTS = (() => {
  const st0 = createGameStateFromLevel(PORTAL_DEMO_LEVEL);
  const orangeTargets = getValidPortalTargets(st0, 'ORANGE');
  const orangeCrosshair = buildPortalAimCrosshair({
    playerPos: st0.playerPos,
    width: st0.width,
    height: st0.height,
    walls: st0.walls,
    crates: st0.crates,
    monsters: st0.monsters,
    validPortalTargets: orangeTargets,
    baseStepX: PORTAL_DEMO_STEP_X,
  });

  const st1 = placePortal(st0, 'ORANGE', { x: 1, y: 0 });
  const blueTargets = getValidPortalTargets(st1, 'BLUE');
  const blueCrosshair = buildPortalAimCrosshair({
    playerPos: st1.playerPos,
    width: st1.width,
    height: st1.height,
    walls: st1.walls,
    crates: st1.crates,
    monsters: st1.monsters,
    validPortalTargets: blueTargets,
    baseStepX: PORTAL_DEMO_STEP_X,
  });

  const st2 = placePortal(st1, 'BLUE', { x: 3, y: 0 });
  const st3 = movePlayer(st2, 'DOWN_RIGHT');

  return {
    st0,
    orangeTargets,
    orangeCrosshair,
    st1,
    blueTargets,
    blueCrosshair,
    st2,
    st3,
  };
})();

const CRATE_DEMO_LEVEL: LevelData = {
  width: 4,
  height: 1,
  tiles: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 3, y: 0 },
  ],
  edges: [
    makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }),
    makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
    makeEdgeKey({ x: 2, y: 0 }, { x: 3, y: 0 }),
  ],
  barriers: [],
  playerStart: { x: 0, y: 0 },
  exitPos: null,
  exitChannel: null,
  portalGunPos: null,
  crates: [{ id: 'demo-crate', pos: { x: 2, y: 0 } }],
  walls: [],
  monsters: [],
  repeaters: [],
  spoolStands: [],
  pressurePlates: [],
  maxCableLength: null,
  hardcoreMode: false,
  unlimitedUndos: true,
  maxUndos: DEFAULT_MAX_UNDOS,
};

/** Реальные снимки ядра для обучения `CRATE` (сброс катушки -> PUSH по стрелке -> PULL по стрелке). */
const CRATE_DEMO_SNAPSHOTS = (() => {
  const stStart = createGameStateFromLevel(CRATE_DEMO_LEVEL);
  const stDropped = toggleSpool(stStart); // катушка на (0,0)
  const stBeforePush = movePlayer(stDropped, 'DOWN_RIGHT'); // игрок (1,0), ящик (2,0)
  const optsBeforePush = getAvailableCrateMoves(stBeforePush);
  const stAfterPush = pushCrate(stBeforePush, 'DOWN_RIGHT'); // игрок (2,0), ящик (3,0)
  const optsAfterPush = getAvailableCrateMoves(stAfterPush);
  const stAfterPull = pullCrate(stAfterPush, 'UP_LEFT'); // игрок (1,0), ящик (2,0)
  return {
    stBeforePush,
    optsBeforePush,
    stAfterPush,
    optsAfterPush,
    stAfterPull,
  };
})();

export interface OnboardingPlayerModalProps {
  /** Очередь шагов онбординга; пустой массив скрывает модалку. */
  readonly queue: readonly OnboardingTipKind[];
  /** Полная карусель «Как играть» (кнопка `?`). */
  readonly carousel?: boolean;
  readonly onClose: () => void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Строит строго симметричный шеврон стрелки по единичному вектору направления `(ux, uy)`,
 * чтобы стрелка указывала точно вдоль оси движения без отклонения вбок.
 */
function makeAlignedChevron(
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  wingBack: number,
  wingSide: number,
  shift = 0,
): string {
  const px = -uy;
  const py = ux;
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
}

/** Отрисовка плитки пола в изометрической мини-диораме плеера. */
function renderMiniTile(
  gx: number,
  gy: number,
  originX: number,
  originY: number,
  stepX: number,
  key: string,
) {
  const hw = stepX * TILE_RATIO;
  const hh = stepX * 0.5 * TILE_RATIO;
  const slab = Math.max(4, hh * 0.28);
  const w = gridToWorld(gx, gy, stepX);
  const cx = originX + w.wx;
  const cy = originY + w.wy;

  const topFace = diamondPoints(cx, cy, hw, hh);
  const base: [number, number][] = [
    [cx - hw, cy],
    [cx, cy + hh],
    [cx + hw, cy],
    [cx + hw, cy + slab],
    [cx, cy + hh + slab],
    [cx - hw, cy + slab],
  ];

  return (
    <G key={key}>
      <Polygon
        points={pointsAttr(base)}
        fill={SWISS_COLORS.ink}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(topFace)}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </G>
  );
}

/** Отрисовка мостика между соседними плитками мини-диорамы по оси X. */
function renderMiniBridgeX(
  gx: number,
  gy: number,
  originX: number,
  originY: number,
  stepX: number,
  key: string,
) {
  const bw = 0.22;
  const p0 = gridToWorld(gx + 0.36, gy - bw, stepX);
  const p1 = gridToWorld(gx + 0.64, gy - bw, stepX);
  const p2 = gridToWorld(gx + 0.64, gy + bw, stepX);
  const p3 = gridToWorld(gx + 0.36, gy + bw, stepX);
  return (
    <Polygon
      key={key}
      points={pointsAttr([
        [originX + p0.wx, originY + p0.wy],
        [originX + p1.wx, originY + p1.wy],
        [originX + p2.wx, originY + p2.wy],
        [originX + p3.wx, originY + p3.wy],
      ])}
      fill={SWISS_COLORS.white}
      stroke={SWISS_COLORS.ink}
      strokeWidth={1.5}
      strokeLinejoin="round"
    />
  );
}

/** Отрисовка мостика между соседними плитками мини-диорамы по оси Y. */
function renderMiniBridgeY(
  gx: number,
  gy: number,
  originX: number,
  originY: number,
  stepX: number,
  key: string,
) {
  const bw = 0.22;
  const p0 = gridToWorld(gx - bw, gy + 0.36, stepX);
  const p1 = gridToWorld(gx + bw, gy + 0.36, stepX);
  const p2 = gridToWorld(gx + bw, gy + 0.64, stepX);
  const p3 = gridToWorld(gx - bw, gy + 0.64, stepX);
  return (
    <Polygon
      key={key}
      points={pointsAttr([
        [originX + p0.wx, originY + p0.wy],
        [originX + p1.wx, originY + p1.wy],
        [originX + p2.wx, originY + p2.wy],
        [originX + p3.wx, originY + p3.wy],
      ])}
      fill={SWISS_COLORS.white}
      stroke={SWISS_COLORS.ink}
      strokeWidth={1.5}
      strokeLinejoin="round"
    />
  );
}

/**
 * Игровой рендер куба монтажника (1:1 с `ElevatedLayerSvg`):
 * - верхняя грань с белым ромбом и графитовой точкой;
 * - при `hasSpool` — боковой индикатор катушки на левой грани (без просвечивания сквозь верх);
 * - при `hasPortalGun` — парные оранжевый и синий индикаторы на правой грани.
 */
function renderMiniPlayer(
  fx: number,
  fy: number,
  originX: number,
  originY: number,
  stepX: number,
  hasSpool: boolean,
  hasPortalGun = false,
) {
  const hw = stepX * TILE_RATIO;
  const hh = stepX * 0.5 * TILE_RATIO;
  const w = gridToWorld(fx, fy, stepX);
  const cx = originX + w.wx;
  const baseCy = originY + w.wy + hh * 0.06;
  const cw = hw * 0.66;
  const ch = hh * 0.66;
  const wallH = cw * 0.58;
  const topMidY = baseCy - wallH;

  const topFace: [number, number][] = [
    [cx, topMidY - ch],
    [cx + cw, topMidY],
    [cx, topMidY + ch],
    [cx - cw, topMidY],
  ];
  const leftFace: [number, number][] = [
    [cx - cw, topMidY],
    [cx, topMidY + ch],
    [cx, baseCy + ch],
    [cx - cw, baseCy],
  ];
  const rightFace: [number, number][] = [
    [cx, topMidY + ch],
    [cx + cw, topMidY],
    [cx + cw, baseCy],
    [cx, baseCy + ch],
  ];

  const eyeW = cw * 0.52;
  const eyeH = ch * 0.48;

  return (
    <G>
      <Polygon
        points={pointsAttr(leftFace)}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(rightFace)}
        fill={SWISS_COLORS.subtleSide}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(topFace)}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(diamondPoints(cx, topMidY, eyeW, eyeH))}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <Circle
        cx={cx}
        cy={topMidY}
        r={Math.max(2, cw * 0.16)}
        fill={SWISS_COLORS.ink}
      />

      {hasSpool && (
        <G>
          <Circle
            cx={cx - cw * 0.48}
            cy={topMidY + ch * 0.52 + wallH * 0.46}
            r={Math.max(3.6, cw * 0.24)}
            fill={SWISS_COLORS.white}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.5}
          />
          <Circle
            cx={cx - cw * 0.48}
            cy={topMidY + ch * 0.52 + wallH * 0.46}
            r={Math.max(1.8, cw * 0.11)}
            fill={SWISS_COLORS.orangePortal}
          />
        </G>
      )}

      {hasPortalGun && (
        <G>
          <Circle
            cx={cx + cw * 0.36}
            cy={topMidY + ch * 0.62 + wallH * 0.42}
            r={Math.max(2, cw * 0.12)}
            fill={SWISS_COLORS.orangePortal}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.1}
          />
          <Circle
            cx={cx + cw * 0.64}
            cy={topMidY + ch * 0.34 + wallH * 0.42}
            r={Math.max(2, cw * 0.12)}
            fill={SWISS_COLORS.bluePortal}
            stroke={SWISS_COLORS.ink}
            strokeWidth={1.1}
          />
        </G>
      )}
    </G>
  );
}

/**
 * Отрисовка деревянного ящика в мини-диораме онбординга (1:1 с `ElevatedLayerSvg.renderWoodenCrate`:
 * 3 освещённые грани, внутренние деревянные рамы `insetQuad` и диагональные распорки на каждой грани).
 */
function renderMiniCrate(
  fx: number,
  fy: number,
  originX: number,
  originY: number,
  stepX: number,
) {
  const hw = stepX * TILE_RATIO;
  const hh = stepX * 0.5 * TILE_RATIO;
  const w = gridToWorld(fx, fy, stepX);
  const cx = originX + w.wx;
  const baseCy = originY + w.wy + hh * 0.06;
  const cw = hw * 0.66;
  const ch = hh * 0.66;
  const wallH = cw * 0.58;
  const topMidY = baseCy - wallH;

  const topFace: IsoPoint2D[] = [
    [cx, topMidY - ch],
    [cx + cw, topMidY],
    [cx, topMidY + ch],
    [cx - cw, topMidY],
  ];
  const leftFace: IsoPoint2D[] = [
    [cx - cw, topMidY],
    [cx, topMidY + ch],
    [cx, baseCy + ch],
    [cx - cw, baseCy],
  ];
  const rightFace: IsoPoint2D[] = [
    [cx, topMidY + ch],
    [cx + cw, topMidY],
    [cx + cw, baseCy],
    [cx, baseCy + ch],
  ];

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

  const topFrame = insetQuad(topFace);
  const leftFrame = insetQuad(leftFace);
  const rightFrame = insetQuad(rightFace);

  return (
    <G>
      <Polygon
        points={pointsAttr(leftFace)}
        fill={SWISS_COLORS.crateLeft}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(leftFrame)}
        fill="none"
        stroke={SWISS_COLORS.crateBrace}
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <Line
        x1={leftFrame[3][0]}
        y1={leftFrame[3][1]}
        x2={leftFrame[1][0]}
        y2={leftFrame[1][1]}
        stroke={SWISS_COLORS.crateBrace}
        strokeWidth={1.1}
        strokeLinecap="round"
      />

      <Polygon
        points={pointsAttr(rightFace)}
        fill={SWISS_COLORS.crateRight}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(rightFrame)}
        fill="none"
        stroke={SWISS_COLORS.crateBrace}
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <Line
        x1={rightFrame[0][0]}
        y1={rightFrame[0][1]}
        x2={rightFrame[2][0]}
        y2={rightFrame[2][1]}
        stroke={SWISS_COLORS.crateBrace}
        strokeWidth={1.1}
        strokeLinecap="round"
      />

      <Polygon
        points={pointsAttr(topFace)}
        fill={SWISS_COLORS.crateTop}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <Polygon
        points={pointsAttr(topFrame)}
        fill="none"
        stroke={SWISS_COLORS.crateBrace}
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      <Line
        x1={topFrame[3][0]}
        y1={topFrame[3][1]}
        x2={topFrame[1][0]}
        y2={topFrame[1][1]}
        stroke={SWISS_COLORS.crateBrace}
        strokeWidth={1.2}
        strokeLinecap="round"
      />
    </G>
  );
}

/** Отрисовка сброшенной на пол катушки (совпадает с `ElevatedLayerSvg.renderDroppedSpool`). */
function renderMiniDroppedSpool(
  gx: number,
  gy: number,
  originX: number,
  originY: number,
  stepX: number,
) {
  const hw = stepX * TILE_RATIO;
  const hh = stepX * 0.5 * TILE_RATIO;
  const w = gridToWorld(gx, gy, stepX);
  const sx = originX + w.wx;
  const sy = originY + w.wy;
  const rx = hw * 0.38;
  const ry = hh * 0.38;
  const cylH = rx * 0.78;
  const spoolBotY = sy - 1;
  const spoolTopY = spoolBotY - cylH;

  return (
    <G>
      <Ellipse
        cx={sx}
        cy={sy + hh * 0.06}
        rx={rx * 1.04}
        ry={ry * 1.04}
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
        strokeWidth={1.6}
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
        cy={spoolTopY}
        rx={rx}
        ry={ry}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.6}
      />
      <Ellipse
        cx={sx}
        cy={spoolTopY}
        rx={rx * 0.46}
        ry={ry * 0.46}
        fill={SWISS_COLORS.orangePortal}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.2}
      />
      <Circle
        cx={sx}
        cy={spoolTopY}
        r={Math.max(1.4, rx * 0.16)}
        fill={SWISS_COLORS.ink}
      />
    </G>
  );
}

/** Отрисовка портального кольца на плитке пола (1:1 с `GroundLayerSvg.renderTileNode`). */
function renderMiniPortalRing(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  color: PortalColor,
) {
  const strokeColor =
    color === 'ORANGE' ? SWISS_COLORS.orangePortal : SWISS_COLORS.bluePortal;
  return (
    <G>
      <Ellipse
        cx={cx}
        cy={cy}
        rx={hw * 0.62}
        ry={hh * 0.62}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={4.4}
      />
      <Ellipse
        cx={cx}
        cy={cy}
        rx={hw * 0.62}
        ry={hh * 0.62}
        fill="none"
        stroke={strokeColor}
        strokeWidth={2.5}
      />
      <Ellipse
        cx={cx}
        cy={cy}
        rx={hw * 0.46}
        ry={hh * 0.46}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.15}
        strokeDasharray="2.6,1.8"
      />
    </G>
  );
}

/** Отрисовка пульсирующего индикатора тапа по полю/клетке. */
function renderTapRipple(
  cx: number,
  cy: number,
  phase: number,
  accentColor: string = SWISS_COLORS.orangePortal,
) {
  if (phase <= 0 || phase >= 1) return null;
  const r = 6 + phase * 18;
  const opacity = Math.sin(phase * Math.PI);
  return (
    <G opacity={opacity}>
      <Circle
        cx={cx}
        cy={cy}
        r={r}
        fill={accentColor}
        fillOpacity={0.14}
        stroke={accentColor}
        strokeWidth={2}
      />
      <Circle
        cx={cx}
        cy={cy}
        r={4.5}
        fill={SWISS_COLORS.white}
        stroke={SWISS_COLORS.ink}
        strokeWidth={1.8}
      />
    </G>
  );
}

/**
 * Компактное модальное окно онбординга и карусель «Как играть» с единой замедленной скоростью:
 * - поддерживает очередь последовательных шагов `queue` в одной модалке («Далее» -> «Понятно») без повторного открытия двух окон подряд;
 * - `SWIPE`: 2 последовательных свайпа в разных направлениях, стрелки строго по оси движения, жест вынесен в сторону от клеток;
 * - `CAMERA`: зум двумя пальцами и панорамирование карты (склеивается в очередь со `SWIPE` и имеет резервный триггер на 2-й карте);
 * - `SPOOL`: 2 последовательных сценария (укладка 1 м → сброс → отход; шаг налегке → подбор → укладка 1 м), тап только по полю, боковой индикатор катушки;
 * - `CRATE`: сдвиг вперёд/назад по мигающим чёрным стрелкам (склеивается в очередь со `SPOOL` на 4-й карте и при совместном триггере);
 * - `PORTAL_GUN`: выбор портала → расстановка пары на миникарте → прыжок с муфтами;
 * - `NINJA`: двушаговая активация невидимости на 2 хода с проскакиванием мимо монстра.
 *
 * Построено на `ModalShell`: единая фиксированная высота карточки, закрытие по `×`, кнопке подтверждения, тапу на фон и системному `Back`.
 */
export const OnboardingPlayerModal: React.FC<OnboardingPlayerModalProps> = ({
  queue,
  carousel = false,
  onClose,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  const queueKey = queue.join(',');
  const firstKind = queue[0] ?? null;

  const initialSlideIndex = useMemo(() => {
    if (!firstKind) return 0;
    const idx = ONBOARDING_CAROUSEL_ORDER.indexOf(firstKind);
    return idx >= 0 ? idx : 0;
  }, [firstKind]);

  const [slideIndex, setSlideIndex] = useState(initialSlideIndex);
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!firstKind) {
      setStepIndex(0);
      return;
    }
    if (carousel) {
      const idx = ONBOARDING_CAROUSEL_ORDER.indexOf(firstKind);
      setSlideIndex(idx >= 0 ? idx : 0);
    } else {
      setStepIndex(0);
    }
  }, [queueKey, firstKind, carousel]);

  const safeStepIndex =
    queue.length > 0 ? Math.min(stepIndex, queue.length - 1) : 0;

  const activeKind: OnboardingTipKind | null =
    queue.length > 0
      ? carousel
        ? ONBOARDING_CAROUSEL_ORDER[slideIndex]
        : queue[safeStepIndex]
      : null;

  const isMultiStepQueue = !carousel && queue.length > 1;
  const hasNextQueuedStep = !carousel && safeStepIndex < queue.length - 1;

  useEffect(() => {
    if (!activeKind) {
      setProgress(0);
      return;
    }

    let rafId: number | null = null;
    const duration = getOnboardingLoopDurationMs(activeKind);
    const startTs = Date.now();
    setProgress(0);

    const tick = () => {
      const elapsed = Date.now() - startTs;
      setProgress((elapsed % duration) / duration);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

  return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [activeKind]);

  const handlePrevSlide = () => {
    setSlideIndex((prev) =>
      (prev - 1 + ONBOARDING_CAROUSEL_ORDER.length) %
      ONBOARDING_CAROUSEL_ORDER.length,
    );
  };

  const handleNextSlide = () => {
    setSlideIndex((prev) => (prev + 1) % ONBOARDING_CAROUSEL_ORDER.length);
  };

  const handleAdvanceQueue = () => {
    setStepIndex((prev) => Math.min(prev + 1, Math.max(0, queue.length - 1)));
  };

  const sceneTitle =
    activeKind === 'SWIPE'
      ? t.onboarding.swipeTitle
      : activeKind === 'EXIT_SERVER'
        ? t.onboarding.exitServerTitle
        : activeKind === 'CAMERA'
          ? t.onboarding.cameraTitle
          : activeKind === 'SPOOL'
            ? t.onboarding.spoolTitle
            : activeKind === 'CRATE'
              ? t.onboarding.crateTitle
              : activeKind === 'NINJA'
                ? t.onboarding.ninjaTitle
                : t.onboarding.portalGunTitle;

  const modalTitle = carousel ? t.onboarding.carouselTitle : sceneTitle;

  const renderSwipeScene = () => {
    const stepX = 35;
    const originX = 104;
    const originY = 48;
    const hw = stepX * TILE_RATIO;
    const hh = stepX * 0.5 * TILE_RATIO;

    // 2 последовательных шага на L-образной трассе (0,0) -> (1,0) -> (1,1):
    // Шаг 1 (0.00..0.50): свайп вправо-вниз (+X)
    // Шаг 2 (0.50..1.00): свайп влево-вниз (+Y)
    const step1MoveT = smoothstep(0.24, 0.42, progress);
    const step2MoveT = smoothstep(0.72, 0.9, progress);

    const playerFx = step1MoveT;
    const playerFy = step2MoveT;

    const p0 = gridToWorld(0, 0, stepX);
    const p1 = gridToWorld(1, 0, stepX);
    const p2 = gridToWorld(1, 1, stepX);

    // Точные единичные векторы изометрических осей (нулевое отклонение стрелок!)
    const invSqrt5 = 1 / Math.sqrt(5);
    const ux1 = 2 * invSqrt5;
    const uy1 = 1 * invSqrt5;
    const ux2 = -2 * invSqrt5;
    const uy2 = 1 * invSqrt5;

    const arrowPulse =
      0.32 + 0.68 * (0.5 + 0.5 * Math.sin(progress * Math.PI * 10));

    // Жест свайпа #1 — вынесен вправо-вверх в свободное поле (далеко от куба/клеток)
    const sw1Phase = clamp((progress - 0.05) / 0.24, 0, 1);
    const sw1Visible = progress >= 0.05 && progress <= 0.31;
    const sw1Opacity = sw1Visible ? Math.sin(sw1Phase * Math.PI) : 0;
    const sw1Len = 48;
    const sw1StartX = 186;
    const sw1StartY = 26;
    const sw1FingerX = sw1StartX + ux1 * sw1Len * smoothstep(0, 1, sw1Phase);
    const sw1FingerY = sw1StartY + uy1 * sw1Len * smoothstep(0, 1, sw1Phase);

    // Жест свайпа #2 — вынесен влево-вниз в свободное поле (далеко от куба/клеток)
    const sw2Phase = clamp((progress - 0.53) / 0.24, 0, 1);
    const sw2Visible = progress >= 0.53 && progress <= 0.79;
    const sw2Opacity = sw2Visible ? Math.sin(sw2Phase * Math.PI) : 0;
    const sw2Len = 48;
    const sw2StartX = 76;
    const sw2StartY = 92;
    const sw2FingerX = sw2StartX + ux2 * sw2Len * smoothstep(0, 1, sw2Phase);
    const sw2FingerY = sw2StartY + uy2 * sw2Len * smoothstep(0, 1, sw2Phase);

  return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 260 154"
            preserveAspectRatio="xMidYMid meet"
          >
            {renderMiniTile(0, 0, originX, originY, stepX, 'sw-t0')}
            {renderMiniBridgeX(0, 0, originX, originY, stepX, 'sw-bx')}
            {renderMiniTile(1, 0, originX, originY, stepX, 'sw-t1')}
            {renderMiniBridgeY(1, 0, originX, originY, stepX, 'sw-by')}
            {renderMiniTile(1, 1, originX, originY, stepX, 'sw-t2')}

            {/* Стрелка шага 1 на (1,0), строго вдоль (+X) */}
            {step1MoveT < 0.75 && (
              <G opacity={arrowPulse * (1 - step1MoveT)}>
                <Polygon
                  points={pointsAttr(
                    diamondPoints(
                      originX + p1.wx,
                      originY + p1.wy,
                      hw * 0.78,
                      hh * 0.78,
                    ),
                  )}
                  fill={SWISS_COLORS.orangePortal}
                  fillOpacity={0.13}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={1.6}
                  strokeDasharray="3.5,2.5"
                />
                <Polyline
                  points={makeAlignedChevron(
                    originX + p1.wx,
                    originY + p1.wy,
                    ux1,
                    uy1,
                    7,
                    5.5,
                    2.5,
                  )}
                  fill="none"
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </G>
            )}

            {/* Стрелка шага 2 на (1,1), строго вдоль (+Y) */}
            {step1MoveT >= 0.95 && step2MoveT < 0.75 && (
              <G opacity={arrowPulse * (1 - step2MoveT)}>
                <Polygon
                  points={pointsAttr(
                    diamondPoints(
                      originX + p2.wx,
                      originY + p2.wy,
                      hw * 0.78,
                      hh * 0.78,
                    ),
                  )}
                  fill={SWISS_COLORS.orangePortal}
                  fillOpacity={0.13}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={1.6}
                  strokeDasharray="3.5,2.5"
                />
                <Polyline
                  points={makeAlignedChevron(
                    originX + p2.wx,
                    originY + p2.wy,
                    ux2,
                    uy2,
                    7,
                    5.5,
                    2.5,
                  )}
                  fill="none"
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </G>
            )}

            {/* Укладываемый кабель: сегмент 1 и сегмент 2 */}
            {step1MoveT > 0.02 && (
              <Line
                x1={originX + p0.wx}
                y1={originY + p0.wy}
                x2={originX + p0.wx + (p1.wx - p0.wx) * step1MoveT}
                y2={originY + p0.wy + (p1.wy - p0.wy) * step1MoveT}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.6}
                strokeLinecap="round"
              />
            )}
            {step2MoveT > 0.02 && (
              <Line
                x1={originX + p1.wx}
                y1={originY + p1.wy}
                x2={originX + p1.wx + (p2.wx - p1.wx) * step2MoveT}
                y2={originY + p1.wy + (p2.wy - p1.wy) * step2MoveT}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.6}
                strokeLinecap="round"
              />
            )}

            {/* Стартовый щиток */}
            <Rect
              x={originX + p0.wx - 3}
              y={originY + p0.wy - 3}
              width={6}
              height={6}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.4}
            />

            {renderMiniPlayer(playerFx, playerFy, originX, originY, stepX, true)}

            {/* Анимация свайпа #1 в свободном пространстве (в стороне от клеток) */}
            {sw1Opacity > 0.02 && (
              <G opacity={sw1Opacity}>
                <Line
                  x1={sw1StartX}
                  y1={sw1StartY}
                  x2={sw1FingerX}
                  y2={sw1FingerY}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeDasharray="4,3"
                />
                <Polyline
                  points={makeAlignedChevron(
                    sw1StartX + ux1 * sw1Len,
                    sw1StartY + uy1 * sw1Len,
                    ux1,
                    uy1,
                    6,
                    4.5,
                    0,
                  )}
                  fill="none"
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={0.7}
                />
                <Circle
                  cx={sw1FingerX}
                  cy={sw1FingerY}
                  r={10}
                  fill={SWISS_COLORS.orangePortal}
                  fillOpacity={0.18}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={1.8}
                />
                <Circle
                  cx={sw1FingerX}
                  cy={sw1FingerY}
                  r={4}
                  fill={SWISS_COLORS.white}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.6}
                />
              </G>
            )}

            {/* Анимация свайпа #2 в другую сторону (в стороне от клеток) */}
            {sw2Opacity > 0.02 && (
              <G opacity={sw2Opacity}>
                <Line
                  x1={sw2StartX}
                  y1={sw2StartY}
                  x2={sw2FingerX}
                  y2={sw2FingerY}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeDasharray="4,3"
                />
                <Polyline
                  points={makeAlignedChevron(
                    sw2StartX + ux2 * sw2Len,
                    sw2StartY + uy2 * sw2Len,
                    ux2,
                    uy2,
                    6,
                    4.5,
                    0,
                  )}
                  fill="none"
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={0.7}
                />
                <Circle
                  cx={sw2FingerX}
                  cy={sw2FingerY}
                  r={10}
                  fill={SWISS_COLORS.orangePortal}
                  fillOpacity={0.18}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={1.8}
                />
                <Circle
                  cx={sw2FingerX}
                  cy={sw2FingerY}
                  r={4}
                  fill={SWISS_COLORS.white}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.6}
                />
              </G>
            )}
          </Svg>
        </View>
        <View style={styles.captionSlot}>
          <Text numberOfLines={3} style={styles.captionText}>
            {t.onboarding.swipeCaption}
          </Text>
        </View>
      </View>
    );
  };

  const renderExitServerScene = () => {
    const stepX = 40;
    const originX = 96;
    const originY = 74;
    const hw = stepX * TILE_RATIO;
    const hh = stepX * 0.5 * TILE_RATIO;

    const p0 = gridToWorld(0, 0, stepX);
    const p1 = gridToWorld(1, 0, stepX);

    const invSqrt5 = 1 / Math.sqrt(5);
    const ux = 2 * invSqrt5;
    const uy = 1 * invSqrt5;

    // 0.00..0.34: свайп в сторону разблокированного сервера (+X)
    // 0.34..0.52: доводка кабеля в порт сервера (монтажник остаётся перед сервером)
    // 0.52..1.00: зелёный поток символов («Матрица») на мониторе сервера
    const swipePhase = clamp((progress - 0.06) / 0.28, 0, 1);
    const swipeVisible = progress >= 0.06 && progress <= 0.38;
    const swipeOpacity = swipeVisible ? Math.sin(swipePhase * Math.PI) : 0;
    const swipeLen = 48;
    const swStartX = 166;
    const swStartY = 26;
    const swFingerX = swStartX + ux * swipeLen * smoothstep(0, 1, swipePhase);
    const swFingerY = swStartY + uy * swipeLen * smoothstep(0, 1, swipePhase);

    const cableT = smoothstep(0.32, 0.52, progress);
    const isPlugged = progress >= 0.36;
    const matrixTick = Math.floor(progress * 26);

    const arrowPulse =
      0.32 + 0.68 * (0.5 + 0.5 * Math.sin(progress * Math.PI * 10));

  return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 260 154"
            preserveAspectRatio="xMidYMid meet"
          >
            {renderMiniTile(0, 0, originX, originY, stepX, 'ex-t0')}
            {renderMiniBridgeX(0, 0, originX, originY, stepX, 'ex-bx')}
            {renderMiniTile(1, 0, originX, originY, stepX, 'ex-t1')}

            {/* Подсветка направления свайпа к серверу до подключения */}
            {cableT < 0.7 && (
              <G opacity={arrowPulse * (1 - cableT)}>
                <Polyline
                  points={makeAlignedChevron(
                    originX + (p0.wx + p1.wx) * 0.5,
                    originY + (p0.wy + p1.wy) * 0.5,
                    ux,
                    uy,
                    7,
                    5.5,
                    2,
                  )}
                  fill="none"
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </G>
            )}

            {/* Доводка кабеля от игрока в порт выехавшего сервера */}
            {cableT > 0.02 && (
              <Line
                x1={originX + p0.wx}
                y1={originY + p0.wy}
                x2={originX + p0.wx + (p1.wx - p0.wx) * cableT}
                y2={originY + p0.wy + (p1.wy - p0.wy) * cableT}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.8}
                strokeLinecap="round"
              />
            )}

            {/* Монтажник остаётся перед сервером (1:1 с игровой логикой победы) */}
            {renderMiniPlayer(0, 0, originX, originY, stepX, true)}

            {/* Настоящий векторный сервер EXIT с зелёным экраном «Матрицы» */}
            <G transform={`translate(${originX}, ${originY})`}>
              <ExitServerSvg
                pos={{ x: 1, y: 0 }}
                exitChannel={null}
                revealProgress={1}
                mode="PLAY"
                baseStepX={stepX}
                hw={hw}
                hh={hh}
                isVictory={isPlugged}
                victoryCableProgress={cableT}
                matrixTick={matrixTick}
              />
            </G>

            {/* Жест свайпа строго вдоль оси (+X) в свободном поле */}
            {swipeOpacity > 0.02 && (
              <G opacity={swipeOpacity}>
                <Line
                  x1={swStartX}
                  y1={swStartY}
                  x2={swFingerX}
                  y2={swFingerY}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeDasharray="4,3"
                />
                <Polyline
                  points={makeAlignedChevron(
                    swStartX + ux * swipeLen,
                    swStartY + uy * swipeLen,
                    ux,
                    uy,
                    6,
                    4.5,
                    0,
                  )}
                  fill="none"
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={0.7}
                />
                <Circle
                  cx={swFingerX}
                  cy={swFingerY}
                  r={10}
                  fill={SWISS_COLORS.orangePortal}
                  fillOpacity={0.18}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={1.8}
                />
                <Circle
                  cx={swFingerX}
                  cy={swFingerY}
                  r={4}
                  fill={SWISS_COLORS.white}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.6}
                />
              </G>
            )}
          </Svg>
        </View>
        <View style={styles.captionSlot}>
          <Text numberOfLines={3} style={styles.captionText}>
            {t.onboarding.exitServerCaption}
          </Text>
        </View>
      </View>
    );
  };

  const renderCameraScene = () => {
    const stepX = 26;
    const centerX = 130;
    const centerY = 78;

    // Фаза 1 (0.00..0.48): пинч-зум двумя пальцами (приближение 0.88 -> 1.24 -> 1.06)
    // Фаза 2 (0.48..1.00): панорамирование двумя пальцами и плавный возврат
    const zoomInT = smoothstep(0.08, 0.34, progress);
    const zoomBackT = smoothstep(0.36, 0.48, progress);
    const scale = 0.88 + 0.36 * zoomInT - 0.16 * zoomBackT;

    const panOutT = smoothstep(0.54, 0.78, progress);
    const panBackT = smoothstep(0.82, 0.96, progress);
    const panFactor = panOutT - panBackT;
    const panX = 32 * panFactor;
    const panY = -14 * panFactor;

    const pinchVisible = progress >= 0.05 && progress <= 0.46;
    const pinchOpacity = pinchVisible
      ? Math.sin(clamp((progress - 0.05) / 0.41, 0, 1) * Math.PI)
      : 0;
    const pinchSpread = 16 + 26 * zoomInT - 10 * zoomBackT;

    const dragVisible = progress >= 0.51 && progress <= 0.95;
    const dragOpacity = dragVisible
      ? Math.sin(clamp((progress - 0.51) / 0.44, 0, 1) * Math.PI)
      : 0;
    const dragCx = centerX - 14 + panX * 0.9;
    const dragCy = centerY + 6 + panY * 0.9;

    const tiles3x3: readonly [number, number][] = [
      [0, 0],
      [1, 0],
      [0, 1],
      [2, 0],
      [1, 1],
      [0, 2],
      [2, 1],
      [1, 2],
      [2, 2],
    ];

  return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 260 154"
            preserveAspectRatio="xMidYMid meet"
          >
            <G
              transform={`translate(${(centerX + panX).toFixed(2)}, ${(centerY + panY).toFixed(2)}) scale(${scale.toFixed(4)})`}
            >
              {tiles3x3.map(([tx, ty]) =>
                renderMiniTile(tx - 1, ty - 1, 0, 0, stepX, `cam-t-${tx}-${ty}`),
              )}
              {renderMiniPlayer(0, 0, 0, 0, stepX, true)}
            </G>

            {/* Индикатор пинч-зума двумя пальцами */}
            {pinchOpacity > 0.02 && (
              <G opacity={pinchOpacity}>
                <Line
                  x1={centerX - pinchSpread}
                  y1={centerY + pinchSpread * 0.45}
                  x2={centerX + pinchSpread}
                  y2={centerY - pinchSpread * 0.45}
                  stroke={SWISS_COLORS.orangePortal}
                  strokeWidth={2}
                  strokeDasharray="3.5,3"
                />
                {[
                  [centerX - pinchSpread, centerY + pinchSpread * 0.45],
                  [centerX + pinchSpread, centerY - pinchSpread * 0.45],
                ].map(([fx, fy], idx) => (
                  <G key={`pinch-f-${idx}`}>
                    <Circle
                      cx={fx}
                      cy={fy}
                      r={10}
                      fill={SWISS_COLORS.orangePortal}
                      fillOpacity={0.18}
                      stroke={SWISS_COLORS.orangePortal}
                      strokeWidth={1.8}
                    />
                    <Circle
                      cx={fx}
                      cy={fy}
                      r={4}
                      fill={SWISS_COLORS.white}
                      stroke={SWISS_COLORS.ink}
                      strokeWidth={1.6}
                    />
                  </G>
                ))}
              </G>
            )}

            {/* Индикатор панорамы двумя пальцами */}
            {dragOpacity > 0.02 && (
              <G opacity={dragOpacity}>
                {[
                  [dragCx - 11, dragCy - 7],
                  [dragCx + 11, dragCy + 7],
                ].map(([fx, fy], idx) => (
                  <G key={`pan-f-${idx}`}>
                    <Circle
                      cx={fx}
                      cy={fy}
                      r={9.5}
                      fill={SWISS_COLORS.bluePortal}
                      fillOpacity={0.18}
                      stroke={SWISS_COLORS.bluePortal}
                      strokeWidth={1.8}
                    />
                    <Circle
                      cx={fx}
                      cy={fy}
                      r={3.8}
                      fill={SWISS_COLORS.white}
                      stroke={SWISS_COLORS.ink}
                      strokeWidth={1.6}
                    />
                  </G>
                ))}
              </G>
            )}
          </Svg>
        </View>
        <View style={styles.captionSlot}>
          <Text numberOfLines={3} style={styles.captionText}>
            {t.onboarding.cameraCaption}
          </Text>
        </View>
      </View>
    );
  };

  const renderSpoolScene = () => {
    const stepX = 35;
    const originX = 94;
    const originY = 58;

    const p0 = gridToWorld(0, 0, stepX);
    const p1 = gridToWorld(1, 0, stepX);
    const p2 = gridToWorld(2, 0, stepX);

    // Два последовательных сценария подряд:
    // Сценарий 1 (0.00..0.50): с (0,0) тянем 1 м кабеля на (1,0) -> тап по полю (сброс) -> отходим пустыми на (2,0)
    // Сценарий 2 (0.50..1.00): с (0,0) идём пустыми на (1,0) -> тап по полю (подбор катушки) -> тянем 1 м кабеля на (2,0)
    const isScenario1 = progress < 0.5;
    const local = isScenario1 ? progress / 0.5 : (progress - 0.5) / 0.5;

    let playerFx: number;
    let hasSpoolNow: boolean;
    let droppedSpoolGx: number | null;
    let cableStartX = 0;
    let cableStartY = 0;
    let cableEndX = 0;
    let cableEndY = 0;
    let hasCable = false;

    const tapPhase =
      local >= 0.34 && local <= 0.56 ? (local - 0.34) / 0.22 : 0;

    if (isScenario1) {
      const stepA = smoothstep(0.06, 0.28, local);
      const stepB = smoothstep(0.58, 0.82, local);
      playerFx = stepA + stepB;
      hasSpoolNow = local < 0.45;
      droppedSpoolGx = hasSpoolNow ? null : 1;

      if (stepA > 0.02) {
        hasCable = true;
        cableStartX = originX + p0.wx;
        cableStartY = originY + p0.wy;
        cableEndX = originX + p0.wx + (p1.wx - p0.wx) * stepA;
        cableEndY = originY + p0.wy + (p1.wy - p0.wy) * stepA;
      }
    } else {
      const stepA = smoothstep(0.06, 0.28, local);
      const stepB = smoothstep(0.58, 0.82, local);
      playerFx = stepA + stepB;
      hasSpoolNow = local >= 0.45;
      droppedSpoolGx = hasSpoolNow ? null : 1;

      if (stepB > 0.02) {
        hasCable = true;
        cableStartX = originX + p1.wx;
        cableStartY = originY + p1.wy;
        cableEndX = originX + p1.wx + (p2.wx - p1.wx) * stepB;
        cableEndY = originY + p1.wy + (p2.wy - p1.wy) * stepB;
      }
    }

    // Скрываем напольную катушку строго пока корпус игрока стоит прямо поверх её клетки,
    // чтобы не было визуального «просвечивания» сквозь куб (в момент шага в сторону катушка появляется на полу).
    const showDroppedSpoolOnFloor =
      droppedSpoolGx !== null && Math.abs(playerFx - droppedSpoolGx) >= 0.28;

    // Тап всегда показывается на открытой области поля в стороне от куба игрока
    const fieldTapX = 198;
    const fieldTapY = 42;

  return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 260 154"
            preserveAspectRatio="xMidYMid meet"
          >
            {renderMiniTile(0, 0, originX, originY, stepX, 'sp-t0')}
            {renderMiniBridgeX(0, 0, originX, originY, stepX, 'sp-b0')}
            {renderMiniTile(1, 0, originX, originY, stepX, 'sp-t1')}
            {renderMiniBridgeX(1, 0, originX, originY, stepX, 'sp-b1')}
            {renderMiniTile(2, 0, originX, originY, stepX, 'sp-t2')}

            {hasCable && (
              <Line
                x1={cableStartX}
                y1={cableStartY}
                x2={cableEndX}
                y2={cableEndY}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.6}
                strokeLinecap="round"
              />
            )}

            {isScenario1 && (
              <Rect
                x={originX + p0.wx - 3}
                y={originY + p0.wy - 3}
                width={6}
                height={6}
                fill={SWISS_COLORS.white}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.4}
              />
            )}

            {showDroppedSpoolOnFloor &&
              droppedSpoolGx !== null &&
              renderMiniDroppedSpool(
                droppedSpoolGx,
                0,
                originX,
                originY,
                stepX,
              )}

            {renderMiniPlayer(playerFx, 0, originX, originY, stepX, hasSpoolNow)}

            {renderTapRipple(fieldTapX, fieldTapY, tapPhase)}
          </Svg>
        </View>
        <View style={styles.captionSlot}>
          <Text numberOfLines={3} style={styles.captionText}>
            {t.onboarding.spoolCaption}
          </Text>
        </View>
      </View>
    );
  };

  const renderCrateScene = () => {
    const stepX = 34;
    const originX = 76;
    const originY = 58;
    const hw = stepX * TILE_RATIO;
    const hh = stepX * 0.5 * TILE_RATIO;

    // Фазы строго по реальным переходам ядра `CRATE_DEMO_SNAPSHOTS`:
    // 0.00..0.50: `stBeforePush` (игрок (1,0), ящик (2,0), катушка на (0,0), стрелки из `optsBeforePush`) ->
    //             клик по чёрной стрелке PUSH на (3,0) -> `stAfterPush` (игрок (2,0), ящик (3,0))
    // 0.50..1.00: `stAfterPush` (стрелка из `optsAfterPush`: PULL на (1,0)) ->
    //             клик по чёрной стрелке PULL на (1,0) -> `stAfterPull` (игрок (1,0), ящик (2,0))
    const isPushPhase = progress < 0.5;
    const local = isPushPhase ? progress / 0.5 : (progress - 0.5) / 0.5;
    const moveT = smoothstep(0.42, 0.78, local);
    const tapPhase =
      local >= 0.2 && local <= 0.44 ? (local - 0.2) / 0.24 : 0;
    const pulse = 0.5 + 0.5 * Math.sin(progress * Math.PI * 12);
    const arrowOpacity = 0.34 + 0.66 * pulse;
    const fillOpacity = 0.05 + 0.11 * pulse;
    const nudge = (pulse - 0.5) * 3.2;

    const fromState = isPushPhase
      ? CRATE_DEMO_SNAPSHOTS.stBeforePush
      : CRATE_DEMO_SNAPSHOTS.stAfterPush;
    const toState = isPushPhase
      ? CRATE_DEMO_SNAPSHOTS.stAfterPush
      : CRATE_DEMO_SNAPSHOTS.stAfterPull;
    const activeOptions = isPushPhase
      ? CRATE_DEMO_SNAPSHOTS.optsBeforePush
      : CRATE_DEMO_SNAPSHOTS.optsAfterPush;

    const playerFx =
      fromState.playerPos.x +
      (toState.playerPos.x - fromState.playerPos.x) * moveT;
    const crateFx =
      fromState.crates[0].pos.x +
      (toState.crates[0].pos.x - fromState.crates[0].pos.x) * moveT;

    const tapTargetPos = isPushPhase ? { x: 3, y: 0 } : { x: 1, y: 0 };
    const tapW = gridToWorld(tapTargetPos.x, tapTargetPos.y, stepX);
    const showArrows = moveT < 0.25;

    return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 260 154"
            preserveAspectRatio="xMidYMid meet"
          >
            {renderMiniTile(0, 0, originX, originY, stepX, 'cr-t0')}
            {renderMiniBridgeX(0, 0, originX, originY, stepX, 'cr-b0')}
            {renderMiniTile(1, 0, originX, originY, stepX, 'cr-t1')}
            {renderMiniBridgeX(1, 0, originX, originY, stepX, 'cr-b1')}
            {renderMiniTile(2, 0, originX, originY, stepX, 'cr-t2')}
            {renderMiniBridgeX(2, 0, originX, originY, stepX, 'cr-b2')}
            {renderMiniTile(3, 0, originX, originY, stepX, 'cr-t3')}

            {/* Реальные стрелки из `getAvailableCrateMoves` (1:1 с рендером GroundLayerSvg) */}
            {showArrows &&
              activeOptions.map((opt) => {
                const vec = DIRECTION_VECTORS[opt.direction];
                const fromW = gridToWorld(
                  opt.arrowPos.x - vec.x,
                  opt.arrowPos.y - vec.y,
                  stepX,
                );
                const toW = gridToWorld(opt.arrowPos.x, opt.arrowPos.y, stepX);
                const dx = toW.wx - fromW.wx;
                const dy = toW.wy - fromW.wy;
                const len = Math.max(1, Math.hypot(dx, dy));
                const ux = dx / len;
                const uy = dy / len;
                const px = -uy;
                const py = ux;
                const ax = originX + toW.wx + ux * nudge;
                const ay = originY + toW.wy + uy * nudge;
                const tipLen = Math.max(7, hw * 0.28);
                const wingSide = Math.max(5.2, hh * 0.42);
                const notchBack = tipLen * 0.32;
                const arrowPoly = pointsAttr([
                  [ax + ux * tipLen * 0.62, ay + uy * tipLen * 0.62],
                  [
                    ax - ux * tipLen * 0.58 + px * wingSide,
                    ay - uy * tipLen * 0.58 + py * wingSide,
                  ],
                  [ax - ux * notchBack, ay - uy * notchBack],
                  [
                    ax - ux * tipLen * 0.58 - px * wingSide,
                    ay - uy * tipLen * 0.58 - py * wingSide,
                  ],
                ]);

                return (
                  <G
                    key={`cr-opt-${opt.kind}-${opt.direction}`}
                    opacity={arrowOpacity * (1 - moveT * 3)}
                  >
                    <Polygon
                      points={pointsAttr(
                        diamondPoints(
                          originX + toW.wx,
                          originY + toW.wy,
                          hw * 0.8,
                          hh * 0.8,
                        ),
                      )}
                      fill={SWISS_COLORS.ink}
                      fillOpacity={fillOpacity}
                      stroke={SWISS_COLORS.ink}
                      strokeWidth={1.6}
                      strokeOpacity={arrowOpacity * 0.72}
                      strokeDasharray="3.5,2.5"
                    />
                    <Polygon
                      points={arrowPoly}
                      fill={SWISS_COLORS.ink}
                      stroke={SWISS_COLORS.white}
                      strokeWidth={1.4}
                      strokeLinejoin="round"
                    />
                  </G>
                );
              })}

            {fromState.spoolPos &&
              renderMiniDroppedSpool(
                fromState.spoolPos.x,
                fromState.spoolPos.y,
                originX,
                originY,
                stepX,
              )}
            {renderMiniPlayer(playerFx, 0, originX, originY, stepX, false)}
            {renderMiniCrate(crateFx, 0, originX, originY, stepX)}

            {renderTapRipple(
              originX + tapW.wx,
              originY + tapW.wy,
              tapPhase,
              SWISS_COLORS.ink,
            )}
          </Svg>
        </View>
        <View style={styles.captionSlot}>
          <Text numberOfLines={3} style={styles.captionText}>
            {t.onboarding.crateCaption}
          </Text>
        </View>
      </View>
    );
  };

  const renderPortalGunScene = () => {
    const stepX = PORTAL_DEMO_STEP_X;
    const originX = 76;
    const originY = 48;
    const hw = stepX * TILE_RATIO;
    const hh = stepX * 0.5 * TILE_RATIO;

    // Фазы строго по реальным переходам ядра:
    // 0.00..0.08: st0 (исходное состояние с Tunnel Gun, порталов нет)
    // 0.08..0.34: выбор ORANGE -> крестовина и валидные цели [(1,0), (3,0)] -> тап по (1,0) -> st1
    // 0.34..0.40: пауза после постановки ORANGE (прицел автоматически снят, как в игре)
    // 0.40..0.64: выбор BLUE -> крестовина проходит через (1,0) и пропасть, валидная цель ТОЛЬКО [(3,0)] -> тап по (3,0) -> st2
    // 0.64..0.68: пауза после постановки пары (прицел снят, оба портала открыты)
    // 0.68..0.81: шаг игрока (0,0) -> (1,0) с укладкой кабеля
    // 0.81..1.00: st3 — мгновенный телепорт на (3,0), оба портала закрыты, на (1,0) и (3,0) стоят парные муфты cableJacks
    const orangeBtnPressing = progress >= 0.02 && progress < 0.12;
    const blueBtnPressing = progress >= 0.36 && progress < 0.44;
    const selectedColor: PortalColor | null =
      progress >= 0.08 && progress < 0.34
        ? 'ORANGE'
        : progress >= 0.4 && progress < 0.64
          ? 'BLUE'
          : null;

    const jumped = progress >= 0.81;
    const activeState = jumped
      ? PORTAL_DEMO_SNAPSHOTS.st3
      : progress >= 0.64
        ? PORTAL_DEMO_SNAPSHOTS.st2
        : progress >= 0.34
          ? PORTAL_DEMO_SNAPSHOTS.st1
          : PORTAL_DEMO_SNAPSHOTS.st0;

    const activeTargets =
      selectedColor === 'ORANGE'
        ? PORTAL_DEMO_SNAPSHOTS.orangeTargets
        : selectedColor === 'BLUE'
          ? PORTAL_DEMO_SNAPSHOTS.blueTargets
          : [];

    const activeCrosshair =
      selectedColor === 'ORANGE'
        ? PORTAL_DEMO_SNAPSHOTS.orangeCrosshair
        : selectedColor === 'BLUE'
          ? PORTAL_DEMO_SNAPSHOTS.blueCrosshair
          : null;

    const aimColor =
      selectedColor === 'ORANGE'
        ? SWISS_COLORS.orangePortal
        : selectedColor === 'BLUE'
          ? SWISS_COLORS.bluePortal
          : null;

    const tapOrangeTile =
      progress >= 0.22 && progress <= 0.36 ? (progress - 0.22) / 0.14 : 0;
    const tapBlueTile =
      progress >= 0.52 && progress <= 0.66 ? (progress - 0.52) / 0.14 : 0;

    const walkT = smoothstep(0.68, 0.8, progress);
    const playerFx = jumped ? activeState.playerPos.x : walkT;

    const p0 = gridToWorld(0, 0, stepX);
    const p1 = gridToWorld(1, 0, stepX);
    const p3 = gridToWorld(3, 0, stepX);

    const hasOrangePortal = activeState.portals.orange !== null;
    const hasBluePortal = activeState.portals.blue !== null;
    const orangeSelected = selectedColor === 'ORANGE';
    const blueSelected = selectedColor === 'BLUE';
    const jackHalf = Math.max(4.4, hw * 0.165);
    const innerJackHalf = jackHalf * 0.56;

  return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <View style={styles.portalSvgSlot}>
            <Svg
              width="100%"
              height="100%"
              viewBox="0 0 260 142"
              preserveAspectRatio="xMidYMid meet"
            >
              {/* 1. Плитки пола и мостик */}
            {renderMiniTile(0, 0, originX, originY, stepX, 'pg-t0')}
            {renderMiniBridgeX(0, 0, originX, originY, stepX, 'pg-b0')}
            {renderMiniTile(1, 0, originX, originY, stepX, 'pg-t1')}
            {renderMiniTile(3, 0, originX, originY, stepX, 'pg-t3')}

            {/* 2. Установленные портальные кольца (реальный 3-слойный рендер GroundLayerSvg) */}
            {activeState.portals.orange && (() => {
              const w = gridToWorld(
                activeState.portals.orange.x,
                activeState.portals.orange.y,
                stepX,
              );
              return renderMiniPortalRing(
                originX + w.wx,
                originY + w.wy,
                hw,
                hh,
                'ORANGE',
              );
            })()}
            {activeState.portals.blue && (() => {
              const w = gridToWorld(
                activeState.portals.blue.x,
                activeState.portals.blue.y,
                stepX,
              );
              return renderMiniPortalRing(
                originX + w.wx,
                originY + w.wy,
                hw,
                hh,
                'BLUE',
              );
            })()}

            {/* 3. Реальная полупрозрачная крестовина прострела (buildPortalAimCrosshair) */}
            {aimColor && activeCrosshair && (
              <G transform={`translate(${originX}, ${originY})`}>
                <Polygon
                  points={activeCrosshair.centerPointsStr}
                  fill={aimColor}
                  fillOpacity={0.14}
                />
                {activeCrosshair.rays.map((ray) => (
                  <G key={`pg-ray-${ray.dir}`}>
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
            )}

            {/* 4. Подсветка строго валидных целей getValidPortalTargets (без чужих/занятых клеток!) */}
            {aimColor &&
              activeTargets.map((tgt) => {
                const w = gridToWorld(tgt.x, tgt.y, stepX);
                const cx = originX + w.wx;
                const cy = originY + w.wy;
  return (
                  <G key={`pg-tgt-${tgt.x}-${tgt.y}`}>
                    <Polygon
                      points={pointsAttr(
                        diamondPoints(cx, cy, hw * 0.8, hh * 0.8),
                      )}
                      fill={aimColor}
                      fillOpacity={0.09}
                      stroke={aimColor}
                      strokeWidth={1.8}
                      strokeDasharray="4,3"
                    />
                    <Circle
                      cx={cx}
                      cy={cy}
                      r={Math.max(2.2, hw * 0.08)}
                      fill={aimColor}
                    />
                  </G>
                );
              })}

            {/* 5. Кабель, стартовый щиток на (0,0) и парные муфты cableJacks после прыжка */}
            {walkT > 0.02 && (
              <Line
                x1={originX + p0.wx}
                y1={originY + p0.wy}
                x2={originX + p0.wx + (p1.wx - p0.wx) * (jumped ? 1 : walkT)}
                y2={originY + p0.wy + (p1.wy - p0.wy) * (jumped ? 1 : walkT)}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.6}
                strokeLinecap="round"
              />
            )}

            <Rect
              x={originX + p0.wx - 3.2}
              y={originY + p0.wy - 3.2}
              width={6.4}
              height={6.4}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.5}
            />

            {activeState.cableJacks.map((jackPos, idx) => {
              const w = gridToWorld(jackPos.x, jackPos.y, stepX);
              const cx = originX + w.wx;
              const cy = originY + w.wy;
              const indicatorColor =
                idx % 2 === 0
                  ? SWISS_COLORS.orangePortal
                  : SWISS_COLORS.bluePortal;
  return (
                <G key={`pg-jack-${jackPos.x}-${jackPos.y}`}>
                  <Rect
                    x={cx - jackHalf}
                    y={cy - jackHalf}
                    width={jackHalf * 2}
                    height={jackHalf * 2}
                    fill={SWISS_COLORS.white}
                    stroke={SWISS_COLORS.ink}
                    strokeWidth={1.6}
                  />
                  <Rect
                    x={cx - innerJackHalf}
                    y={cy - innerJackHalf}
                    width={innerJackHalf * 2}
                    height={innerJackHalf * 2}
                    fill={indicatorColor}
                    stroke={SWISS_COLORS.ink}
                    strokeWidth={0.9}
                  />
                </G>
              );
            })}

            {/* 6. Куб монтажника с боковыми индикаторами катушки и Tunnel Gun */}
            {renderMiniPlayer(
              playerFx,
              0,
              originX,
              originY,
              stepX,
              true,
              true,
            )}

            {/* 7. Индикаторы тапа по целевой клетке (цветом выбранного портала) */}
            {renderTapRipple(
              originX + p1.wx,
              originY + p1.wy,
              tapOrangeTile,
              SWISS_COLORS.orangePortal,
            )}
            {renderTapRipple(
              originX + p3.wx,
              originY + p3.wy,
              tapBlueTile,
              SWISS_COLORS.bluePortal,
            )}
            </Svg>
          </View>

          {/* Мини-панель кнопок порталов под миникартой (повторяет PlayDeck 1:1) */}
          <View style={styles.miniPortalDeck}>
            <View
              style={[
                styles.miniPortalBtn,
                orangeSelected && styles.miniPortalBtnOrangeActive,
                orangeBtnPressing && styles.miniPortalBtnPressed,
              ]}
            >
              <Svg width={18} height={13} viewBox="0 0 22 16">
                <Ellipse
                  cx={11}
                  cy={8}
                  rx={8.5}
                  ry={5}
                  fill={hasOrangePortal ? BOARD_COLORS.orangePortal : 'none'}
                  fillOpacity={hasOrangePortal ? 0.25 : 0}
                  stroke={
                    orangeSelected
                      ? BOARD_COLORS.white
                      : BOARD_COLORS.orangePortal
                  }
                  strokeWidth={2.8}
                />
              </Svg>
              <Text
                style={[
                  styles.miniPortalLabel,
                  orangeSelected && styles.miniPortalLabelActive,
                ]}
              >
                {t.onboarding.portalMiniOrange}
              </Text>
              {orangeBtnPressing && <View style={styles.miniBtnTapCue} />}
            </View>

            <View
              style={[
                styles.miniPortalBtn,
                blueSelected && styles.miniPortalBtnBlueActive,
                blueBtnPressing && styles.miniPortalBtnPressed,
              ]}
            >
              <Svg width={18} height={13} viewBox="0 0 22 16">
                <Ellipse
                  cx={11}
                  cy={8}
                  rx={8.5}
                  ry={5}
                  fill={hasBluePortal ? BOARD_COLORS.bluePortal : 'none'}
                  fillOpacity={hasBluePortal ? 0.25 : 0}
                  stroke={
                    blueSelected ? BOARD_COLORS.white : BOARD_COLORS.bluePortal
                  }
                  strokeWidth={2.8}
                />
              </Svg>
              <Text
                style={[
                  styles.miniPortalLabel,
                  blueSelected && styles.miniPortalLabelActive,
                ]}
              >
                {t.onboarding.portalMiniBlue}
              </Text>
              {blueBtnPressing && <View style={styles.miniBtnTapCue} />}
            </View>
          </View>
        </View>
        <View style={styles.captionSlot}>
          <Text numberOfLines={3} style={styles.captionText}>
            {t.onboarding.portalGunCaption}
          </Text>
        </View>
      </View>
    );
  };

  const renderNinjaScene = () => {
    const stepX = 35;
    const originX = 76;
    const originY = 66;
    const hw = stepX * TILE_RATIO;
    const hh = stepX * 0.5 * TILE_RATIO;

    // Фазы одного цикла бонуса «ниндзя» (активен до завершения 2-го хода — полный проскок мимо монстра):
    // 0.00..0.10: игрок с катушкой на (0,0), монстр на (1,1) контролирует (1,0)
    // 0.10..0.22: 1-й тап по квадратной 2× кнопке справа сверху -> чёрный контур вокруг игрока (ARMED)
    // 0.22..0.34: 2-й тап -> режим «ниндзя» (объёмная маска на кубе, ACTIVE, 2 хода)
    // 0.34..0.58: ход 1 — шаг (0,0)->(1,0) прямо перед монстром; маска ОСТАЁТСЯ активной
    // 0.58..0.82: ход 2 — шаг (1,0)->(2,0) — игрок полностью проскакивает мимо монстра без обрыва кабеля
    // 0.82..1.00: после завершения 2-го хода на (2,0) маска сбрасывается, кабель цел
    const tap1Phase =
      progress >= 0.08 && progress <= 0.2 ? (progress - 0.08) / 0.12 : 0;
    const tap2Phase =
      progress >= 0.22 && progress <= 0.34 ? (progress - 0.22) / 0.12 : 0;
    const step1T = smoothstep(0.38, 0.56, progress);
    const step2T = smoothstep(0.6, 0.8, progress);

    const isArmed = progress >= 0.14 && progress < 0.28;
    const isNinja = progress >= 0.28 && progress < 0.83;

    const p0 = gridToWorld(0, 0, stepX);
    const p1 = gridToWorld(1, 0, stepX);
    const p2 = gridToWorld(2, 0, stepX);

    const playerFx = step1T + step2T;
    const playerW = gridToWorld(playerFx, 0, stepX);
    const pcx = originX + playerW.wx;
    const pBaseCy = originY + playerW.wy + hh * 0.06;
    const pcw = hw * 0.66;
    const pch = hh * 0.66;
    const pWallH = pcw * 0.58;
    const pTopMidY = pBaseCy - pWallH;

    // Сторож/охотник на (1,1) рядом с трассой
    const monW = gridToWorld(1, 1, stepX);
    const mcx = originX + monW.wx;
    const mBaseCy = originY + monW.wy + hh * 0.06;
    const mTopMidY = mBaseCy - pWallH;

    const btnX = 212;
    const btnY = 12;
    const btnSize = 34;

    return (
      <View style={styles.sceneWrap}>
        <View style={styles.stageCard}>
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 260 154"
            preserveAspectRatio="xMidYMid meet"
          >
            {renderMiniTile(0, 0, originX, originY, stepX, 'nj-t0')}
            {renderMiniBridgeX(0, 0, originX, originY, stepX, 'nj-b0')}
            {renderMiniTile(1, 0, originX, originY, stepX, 'nj-t1')}
            {renderMiniBridgeX(1, 0, originX, originY, stepX, 'nj-b1')}
            {renderMiniTile(2, 0, originX, originY, stepX, 'nj-t2')}
            {renderMiniBridgeY(1, 0, originX, originY, stepX, 'nj-by')}
            {renderMiniTile(1, 1, originX, originY, stepX, 'nj-t3')}

            {step1T > 0.02 && (
              <Line
                x1={originX + p0.wx}
                y1={originY + p0.wy}
                x2={originX + p0.wx + (p1.wx - p0.wx) * step1T}
                y2={originY + p0.wy + (p1.wy - p0.wy) * step1T}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.6}
                strokeLinecap="round"
              />
            )}
            {step2T > 0.02 && (
              <Line
                x1={originX + p1.wx}
                y1={originY + p1.wy}
                x2={originX + p1.wx + (p2.wx - p1.wx) * step2T}
                y2={originY + p1.wy + (p2.wy - p1.wy) * step2T}
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.6}
                strokeLinecap="round"
              />
            )}

            {/* Стартовый щиток */}
            <Rect
              x={originX + p0.wx - 3}
              y={originY + p0.wy - 3}
              width={6}
              height={6}
              fill={SWISS_COLORS.white}
              stroke={SWISS_COLORS.ink}
              strokeWidth={1.4}
            />

            {/* Игрок: обычный / чёрный контур (1-й тап) / объёмная маска ниндзя (2-й тап) */}
            {isArmed && (
              <Polygon
                points={pointsAttr(
                  diamondPoints(pcx, pBaseCy, hw * 0.84, hh * 0.84),
                )}
                fill={SWISS_COLORS.ink}
                fillOpacity={0.11}
                stroke={SWISS_COLORS.ink}
                strokeWidth={2.4}
              />
            )}

            {renderMiniPlayer(playerFx, 0, originX, originY, stepX, true)}

            {isArmed && (
              <Polygon
                points={pointsAttr([
                  [pcx, pTopMidY - pch],
                  [pcx + pcw, pTopMidY],
                  [pcx + pcw, pBaseCy],
                  [pcx, pBaseCy + pch],
                  [pcx - pcw, pBaseCy],
                  [pcx - pcw, pTopMidY],
                ])}
                fill="none"
                stroke={SWISS_COLORS.ink}
                strokeWidth={3.6}
                strokeLinejoin="round"
              />
            )}

            {isNinja && (
              <G>
                <Line
                  x1={pcx - pcw}
                  y1={pTopMidY + pWallH * 0.14}
                  x2={pcx - pcw * 1.62}
                  y2={pTopMidY - pWallH * 0.28}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                />
                <Polygon
                  points={pointsAttr([
                    [pcx, pTopMidY - pch],
                    [pcx + pcw, pTopMidY],
                    [pcx, pTopMidY + pch],
                    [pcx - pcw, pTopMidY],
                  ])}
                  fill={SWISS_COLORS.ink}
                  stroke={SWISS_COLORS.ink}
                  strokeWidth={1.6}
                />
                <Polygon
                  points={pointsAttr([
                    [pcx - pcw, pTopMidY],
                    [pcx, pTopMidY + pch],
                    [pcx, pTopMidY + pch + pWallH * 0.44],
                    [pcx - pcw, pTopMidY + pWallH * 0.44],
                  ])}
                  fill={SWISS_COLORS.ink}
                />
                <Polygon
                  points={pointsAttr([
                    [pcx, pTopMidY + pch],
                    [pcx + pcw, pTopMidY],
                    [pcx + pcw, pTopMidY + pWallH * 0.44],
                    [pcx, pTopMidY + pch + pWallH * 0.44],
                  ])}
                  fill="#23262E"
                />
                <Polygon
                  points={pointsAttr([
                    [pcx - pcw * 0.44, pTopMidY - pch * 0.14],
                    [pcx + pcw * 0.44, pTopMidY - pch * 0.14],
                    [pcx + pcw * 0.34, pTopMidY + pch * 0.28],
                    [pcx - pcw * 0.34, pTopMidY + pch * 0.28],
                  ])}
                  fill={SWISS_COLORS.white}
                />
                <Circle cx={pcx - pcw * 0.16} cy={pTopMidY + pch * 0.06} r={1.6} fill={SWISS_COLORS.ink} />
                <Circle cx={pcx + pcw * 0.16} cy={pTopMidY + pch * 0.06} r={1.6} fill={SWISS_COLORS.ink} />
              </G>
            )}

            {/* Сторож/баг на соседней клетке (1,1), мимо которого проходит ниндзя */}
            <G>
              <Polygon
                points={pointsAttr([
                  [mcx - pcw, mTopMidY],
                  [mcx, mTopMidY + pch],
                  [mcx, mBaseCy + pch],
                  [mcx - pcw, mBaseCy],
                ])}
                fill={SWISS_COLORS.hunterCalmLeft}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
              />
              <Polygon
                points={pointsAttr([
                  [mcx, mTopMidY + pch],
                  [mcx + pcw, mTopMidY],
                  [mcx + pcw, mBaseCy],
                  [mcx, mBaseCy + pch],
                ])}
                fill={SWISS_COLORS.hunterCalmRight}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
              />
              <Polygon
                points={pointsAttr([
                  [mcx, mTopMidY - pch],
                  [mcx + pcw, mTopMidY],
                  [mcx, mTopMidY + pch],
                  [mcx - pcw, mTopMidY],
                ])}
                fill={SWISS_COLORS.hunterCalmTop}
                stroke={SWISS_COLORS.ink}
                strokeWidth={1.6}
              />
              {/* Шеврон взгляда вверх-вправо в сторону (1,0) */}
              <Polygon
                points={pointsAttr([
                  [mcx + pcw * 0.44, mTopMidY - pch * 0.44],
                  [mcx - pcw * 0.14, mTopMidY - pch * 0.24],
                  [mcx, mTopMidY],
                  [mcx + pcw * 0.24, mTopMidY + pch * 0.14],
                ])}
                fill={SWISS_COLORS.white}
              />
            </G>

            {/* Квадратная кнопка ниндзя в правом верхнем углу (без подписей) */}
            <G>
              <Rect
                x={btnX}
                y={btnY}
                width={btnSize}
                height={btnSize}
                fill={isNinja ? SWISS_COLORS.ink : SWISS_COLORS.white}
                stroke={SWISS_COLORS.ink}
                strokeWidth={isArmed ? 3 : 2}
              />
              <Rect
                x={btnX + 8}
                y={btnY + 8}
                width={18}
                height={18}
                rx={3.5}
                fill={isNinja ? SWISS_COLORS.white : SWISS_COLORS.ink}
              />
              <Polygon
                points={`${btnX + 10.5},${btnY + 14.5} ${btnX + 23.5},${btnY + 14.5} ${btnX + 22},${btnY + 19.5} ${btnX + 12},${btnY + 19.5}`}
                fill={isNinja ? SWISS_COLORS.ink : SWISS_COLORS.white}
              />
              <Circle
                cx={btnX + 14.5}
                cy={btnY + 17}
                r={1.4}
                fill={isNinja ? SWISS_COLORS.white : SWISS_COLORS.ink}
              />
              <Circle
                cx={btnX + 19.5}
                cy={btnY + 17}
                r={1.4}
                fill={isNinja ? SWISS_COLORS.white : SWISS_COLORS.ink}
              />
            </G>

            {renderTapRipple(
              btnX + btnSize * 0.5,
              btnY + btnSize * 0.5,
              tap1Phase,
              SWISS_COLORS.ink,
            )}
            {renderTapRipple(
              btnX + btnSize * 0.5,
              btnY + btnSize * 0.5,
              tap2Phase,
              SWISS_COLORS.orangePortal,
            )}

            {/* Индикатор безопасного завершения 2-го хода на (2,0) */}
            {step2T >= 0.92 && (
              <Circle
                cx={originX + p2.wx}
                cy={originY + p2.wy}
                r={3.2}
                fill={SWISS_COLORS.greenTop}
              />
            )}
          </Svg>
        </View>
        <View style={styles.captionSlot}>
          <Text numberOfLines={3} style={styles.captionText}>
            {t.onboarding.ninjaCaption}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <ModalShell
      visible={activeKind !== null}
      title={modalTitle}
      onClose={onClose}
      dismissOnBackdrop
      showCloseButton
      fixedHeightFraction={0.62}
      maxHeightFraction={0.86}
      bodyContainerStyle={styles.modalBody}
      primaryCloseAction={{
        label: hasNextQueuedStep
          ? t.onboarding.nextBtn
          : t.onboarding.gotItBtn,
        onPress: hasNextQueuedStep ? handleAdvanceQueue : onClose,
      }}
    >
      {carousel && activeKind !== null && (
        <View style={styles.carouselSubHeader}>
          <Text numberOfLines={1} style={styles.carouselSlideTitle}>
            {sceneTitle}
          </Text>
          <Text style={styles.carouselCounter}>
            {slideIndex + 1} / {ONBOARDING_CAROUSEL_ORDER.length}
          </Text>
        </View>
      )}

      {activeKind === 'SWIPE' && renderSwipeScene()}
      {activeKind === 'EXIT_SERVER' && renderExitServerScene()}
      {activeKind === 'CAMERA' && renderCameraScene()}
      {activeKind === 'SPOOL' && renderSpoolScene()}
      {activeKind === 'CRATE' && renderCrateScene()}
      {activeKind === 'PORTAL_GUN' && renderPortalGunScene()}
      {activeKind === 'NINJA' && renderNinjaScene()}

      {isMultiStepQueue && (
        <View style={styles.queueProgressRow}>
          <View style={styles.carouselDotsRow}>
            {queue.map((itemKind, idx) => {
              const isCurrent = idx === safeStepIndex;
              return (
                <View
                  key={`${itemKind}-${idx}`}
                  style={[
                    styles.carouselDot,
                    isCurrent && styles.carouselDotActive,
                  ]}
                />
              );
            })}
          </View>
          <Text style={styles.carouselCounter}>
            {safeStepIndex + 1} / {queue.length}
          </Text>
        </View>
      )}

      {carousel && (
        <View style={styles.carouselNavRow}>
          <UiIconButton
            size="sm"
            variant="secondary"
            onPress={handlePrevSlide}
            accessibilityLabel={t.onboarding.prevSlideA11y}
            icon={<Text style={styles.carouselArrowText}>‹</Text>}
          />

          <View style={styles.carouselDotsRow}>
            {ONBOARDING_CAROUSEL_ORDER.map((itemKind, idx) => {
              const isCurrent = idx === slideIndex;
  return (
                <Pressable
                  key={itemKind}
                  onPress={() => setSlideIndex(idx)}
                  hitSlop={6}
                  style={[
                    styles.carouselDot,
                    isCurrent && styles.carouselDotActive,
                  ]}
                />
              );
            })}
          </View>

          <UiIconButton
            size="sm"
            variant="secondary"
            onPress={handleNextSlide}
            accessibilityLabel={t.onboarding.nextSlideA11y}
            icon={<Text style={styles.carouselArrowText}>›</Text>}
          />
        </View>
      )}
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    modalBody: {
      flex: 1,
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.base,
      gap: GAP.sm,
    },
    carouselSubHeader: {
      height: 20,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: GAP.sm,
    },
    carouselSlideTitle: {
      flex: 1,
      ...TYPOGRAPHY.badge,
      color: shell.textPrimary,
    },
    carouselCounter: {
      ...TYPOGRAPHY.caption,
      color: shell.textSecondary,
      fontWeight: '800',
    },
    sceneWrap: {
      flex: 1,
      minHeight: 0,
      gap: GAP.sm,
    },
    stageCard: {
      flex: 1,
      minHeight: 132,
      backgroundColor: BOARD_COLORS.paper,
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      overflow: 'hidden',
    },
    portalSvgSlot: {
      flex: 1,
      minHeight: 0,
    },
    captionSlot: {
      height: 54,
      justifyContent: 'center',
    },
    captionText: {
      ...TYPOGRAPHY.body,
      color: shell.textSecondary,
      textAlign: 'center',
      lineHeight: 17,
    },
    miniPortalDeck: {
      height: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.sm,
      paddingHorizontal: SPACING.md,
      borderTopWidth: BORDERS.thin,
      borderTopColor: BOARD_COLORS.ink,
      backgroundColor: BOARD_COLORS.white,
    },
    miniPortalBtn: {
      flex: 1,
      position: 'relative',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: GAP.tight,
      height: 28,
      borderWidth: 1.8,
      borderColor: BOARD_COLORS.ink,
      backgroundColor: BOARD_COLORS.white,
    },
    miniPortalBtnPressed: {
      transform: [{ scale: 0.96 }],
    },
    miniBtnTapCue: {
      position: 'absolute',
      right: 8,
      width: 12,
      height: 12,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: BOARD_COLORS.white,
      backgroundColor: BOARD_COLORS.ink,
      opacity: 0.85,
    },
    miniPortalBtnOrangeActive: {
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    miniPortalBtnBlueActive: {
      backgroundColor: BOARD_COLORS.bluePortal,
    },
    miniPortalLabel: {
      ...TYPOGRAPHY.badge,
      color: BOARD_COLORS.ink,
    },
    miniPortalLabelActive: {
      color: BOARD_COLORS.white,
    },
    carouselNavRow: {
      height: 32,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    queueProgressRow: {
      height: 20,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    carouselArrowText: {
      fontSize: 18,
      lineHeight: 20,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    carouselDotsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: GAP.md,
    },
    carouselDot: {
      width: 9,
      height: 9,
      borderWidth: BORDERS.thin,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    carouselDotActive: {
      backgroundColor: shell.accentFill,
    },
  });
}
