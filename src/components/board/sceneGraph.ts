import {
  BarrierEdge,
  CableSegment,
  CrateEntity,
  EdgeKey,
  EdgeState,
  GridDirection,
  GridPos,
  MonsterEntity,
  PressurePlate,
  SignalChannel,
  StudioMode,
} from '../../types/game';
import {
  ALL_DIRECTIONS,
  DIRECTION_VECTORS,
  getEdgeState,
  hasCrateAt,
  hasMonsterAt,
  hasTile,
  hasWallAt,
  isInBounds,
  makeEdgeKey,
  posKey,
  samePos,
} from '../../core';
import { TILE_RATIO, gridToWorld, pointsAttr } from './isoMath';

/** Соседняя пара установленных плиток пола и состояние ребра между ними. */
export interface AdjacentTilePair {
  readonly a: GridPos;
  readonly b: GridPos;
  readonly axis: 'X' | 'Y';
  readonly edgeState: EdgeState;
  readonly key: EdgeKey;
}

/** Элемент нижнего Z-слоя пола (плитка или мостик между плитками). */
export type GroundRenderItem =
  | {
      readonly kind: 'TILE';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
    }
  | {
      readonly kind: 'BRIDGE';
      readonly depth: number;
      readonly tie: number;
      readonly a: GridPos;
      readonly b: GridPos;
      readonly axis: 'X' | 'Y';
      readonly edgeKey: EdgeKey;
      readonly barrierChannel: SignalChannel | null;
    };

/**
 * Четверть-клеточный субблок архитектурной стены в удвоенной сетке `(iu, iv)`.
 * Хранит флаги ортогональных и диагональных соседей, чтобы рендерер мог бесшовно
 * склеивать смежные стены без внутренних граней и швов, сохраняя чёткий внешний контур.
 */
export interface WallSubBlock {
  readonly key: string;
  readonly iu: number;
  readonly iv: number;
  readonly fx0: number;
  readonly fx1: number;
  readonly fy0: number;
  readonly fy1: number;
  readonly hasNegX: boolean;
  readonly hasPosX: boolean;
  readonly hasNegY: boolean;
  readonly hasPosY: boolean;
  readonly diagNegXPosY: boolean;
  readonly diagPosXNegY: boolean;
  readonly diagPosXPosY: boolean;
}

/** Элемент верхнего объёмного Z-слоя (шлагбаумы, стены, сервер выхода, стойки, пушка, кубы сущностей). */
export type ElevatedRenderItem =
  | {
      readonly kind: 'BARRIER_WALL';
      readonly depth: number;
      readonly tie: number;
      readonly a: GridPos;
      readonly axis: 'X' | 'Y';
      readonly edgeKey: EdgeKey;
      readonly channel: SignalChannel;
      readonly openProgress: number;
    }
  | {
      readonly kind: 'WALL_BLOCK';
      readonly depth: number;
      readonly tie: number;
      readonly block: WallSubBlock;
    }
  | {
      readonly kind: 'EXIT_SERVER';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
      readonly exitChannel: SignalChannel | null;
      readonly revealProgress: number;
    }
  | {
      readonly kind: 'DROPPED_SPOOL';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
    }
  | {
      readonly kind: 'PORTAL_GUN';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
    }
  | {
      readonly kind: 'HACK_REMOTE';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
    }
  | {
      readonly kind: 'INVISIBILITY';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
    }
  | {
      readonly kind: 'PLAYER';
      readonly depth: number;
      readonly tie: number;
      readonly pos: GridPos;
    }
  | {
      readonly kind: 'CRATE';
      readonly depth: number;
      readonly tie: number;
      readonly crate: CrateEntity;
    }
  | {
      readonly kind: 'MONSTER';
      readonly depth: number;
      readonly tie: number;
      readonly monster: MonsterEntity;
    };

/** Г-образная пунктирная линия схемы связей канала `A/B/C` (отображается только в `EDIT`). */
export interface SignalWireTrace {
  readonly key: string;
  readonly channel: SignalChannel;
  readonly pointsStr: string;
}

/**
 * Единая Z-сортировка изометрических объектов по глубине `depth = x + y`
 * (при равенстве — слева направо по `x`). Возвращает новый массив, не мутируя исходный.
 */
export function sortByIsoDepth<T>(
  items: readonly T[],
  getPos: (item: T) => GridPos,
): T[] {
  return items.slice().sort((lhs, rhs) => {
    const a = getPos(lhs);
    const b = getPos(rhs);
    const depthDiff = a.x + a.y - (b.x + b.y);
    return depthDiff !== 0 ? depthDiff : a.x - b.x;
  });
}

/** Собирает все ортогонально смежные пары установленных плиток пола (вдоль осей `+X` и `+Y`). */
export function buildAdjacentTilePairs(
  tiles: readonly GridPos[],
  edges: readonly EdgeKey[],
  barriers: readonly BarrierEdge[],
): AdjacentTilePair[] {
  const pairs: AdjacentTilePair[] = [];

  for (const t of tiles) {
    const right: GridPos = { x: t.x + 1, y: t.y };
    if (hasTile(tiles, right)) {
      pairs.push({
        a: t,
        b: right,
        axis: 'X',
        edgeState: getEdgeState(edges, barriers, t, right),
        key: makeEdgeKey(t, right),
      });
    }

    const down: GridPos = { x: t.x, y: t.y + 1 };
    if (hasTile(tiles, down)) {
      pairs.push({
        a: t,
        b: down,
        axis: 'Y',
        edgeState: getEdgeState(edges, barriers, t, down),
        key: makeEdgeKey(t, down),
      });
    }
  }

  return pairs;
}

/**
 * Z-сортировка нижнего слоя диорамы по алгоритму художника (`depth = x + y`).
 *
 * Почему у мостика `depth = a.x + a.y + 0.5`:
 * он рисуется ПОСЛЕ дальней плитки `a` (аккуратно перекрывая её чёрный торец `slabBase`),
 * но ПЕРЕД ближней плиткой `b` (`b.x + b.y = a.x + a.y + 1`), благодаря чему белая грань
 * ближней плитки естественно накрывает стык мостика без артефактов наложения.
 */
export function buildGroundRenderItems(
  tiles: readonly GridPos[],
  adjacentTilePairs: readonly AdjacentTilePair[],
): GroundRenderItem[] {
  const items: GroundRenderItem[] = [];

  for (const t of tiles) {
    items.push({
      kind: 'TILE',
      depth: t.x + t.y,
      tie: t.x,
      pos: t,
    });
  }

  for (const pair of adjacentTilePairs) {
    if (pair.edgeState.kind !== 'NONE') {
      items.push({
        kind: 'BRIDGE',
        depth: pair.a.x + pair.a.y + 0.5,
        tie: pair.a.x + (pair.axis === 'X' ? 0.25 : -0.25),
        a: pair.a,
        b: pair.b,
        axis: pair.axis,
        edgeKey: pair.key,
        barrierChannel:
          pair.edgeState.kind === 'BARRIER' ? pair.edgeState.channel : null,
      });
    }
  }

  items.sort((lhs, rhs) =>
    lhs.depth !== rhs.depth ? lhs.depth - rhs.depth : lhs.tie - rhs.tie,
  );
  return items;
}

/**
 * Разбивает клетки стен (`walls`) на полуклеточную решётку `(iu, iv)` с шагом `0.5` клетки:
 * - `(2x, 2y)` — центральный столб стены над самой плиткой `(x, y)`;
 * - `(2x + 1, 2y)` и `(2x, 2y + 1)` — перемычки над промежутками между соседними стенами;
 * - `(2x + 1, 2y + 1)` — заполнение внутреннего двора квадрата `2×2` из стен.
 *
 * Такая декомпозиция позволяет рендерить стены произвольной формы (прямые, Г-образные, Т-образные,
 * массивы 2×2) корректно отсортированными по глубине `(iu + iv) * 0.5` и без швов между блоками.
 */
export function buildWallSubBlocks(
  walls: readonly GridPos[],
  tiles: readonly GridPos[],
  width: number,
  height: number,
): WallSubBlock[] {
  const wallCellSet = new Set<string>();
  for (const w of walls) {
    if (hasTile(tiles, w)) {
      wallCellSet.add(posKey(w));
    }
  }
  if (wallCellSet.size === 0) {
    return [];
  }

  const hasWallCell = (x: number, y: number) => wallCellSet.has(`${x},${y}`);
  const subOccupied = new Set<string>();

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!hasWallCell(x, y)) continue;
      subOccupied.add(`${2 * x},${2 * y}`);
      if (hasWallCell(x + 1, y)) {
        subOccupied.add(`${2 * x + 1},${2 * y}`);
      }
      if (hasWallCell(x, y + 1)) {
        subOccupied.add(`${2 * x},${2 * y + 1}`);
      }
      if (
        hasWallCell(x + 1, y) &&
        hasWallCell(x, y + 1) &&
        hasWallCell(x + 1, y + 1)
      ) {
        subOccupied.add(`${2 * x + 1},${2 * y + 1}`);
      }
    }
  }

  const isSubOcc = (iu: number, iv: number) => subOccupied.has(`${iu},${iv}`);
  const blocks: WallSubBlock[] = [];

  for (const subKey of subOccupied) {
    const [iuStr, ivStr] = subKey.split(',');
    const iu = Number(iuStr);
    const iv = Number(ivStr);
    const cxGrid = iu * 0.5;
    const cyGrid = iv * 0.5;

    blocks.push({
      key: subKey,
      iu,
      iv,
      fx0: cxGrid - 0.25,
      fx1: cxGrid + 0.25,
      fy0: cyGrid - 0.25,
      fy1: cyGrid + 0.25,
      hasNegX: isSubOcc(iu - 1, iv),
      hasPosX: isSubOcc(iu + 1, iv),
      hasNegY: isSubOcc(iu, iv - 1),
      hasPosY: isSubOcc(iu, iv + 1),
      diagNegXPosY: isSubOcc(iu - 1, iv + 1),
      diagPosXNegY: isSubOcc(iu + 1, iv - 1),
      diagPosXPosY: isSubOcc(iu + 1, iv + 1),
    });
  }

  return blocks;
}

/**
 * Формирует единый Z-отсортированный массив всех объёмных объектов над уровнем пола.
 * Дробные добавки в `tie` задают детерминированный порядок внутри одной клетки
 * (например, куб игрока `tie + 0.02` всегда рисуется поверх фланца стойки `tie + 0.006`).
 */
export function buildElevatedRenderItems(params: {
  readonly mode: StudioMode;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly GridPos[];
  readonly adjacentTilePairs: readonly AdjacentTilePair[];
  readonly mechanismAnim: Readonly<Record<string, number>>;
  readonly mechanismTargets: Readonly<Record<string, number>>;
  readonly spoolStands?: readonly GridPos[];
  readonly hasSpool: boolean;
  readonly spoolPos: GridPos | null;
  readonly hasPortalGun: boolean;
  readonly portalGunPos: GridPos | null;
  readonly hasHackRemote?: boolean;
  readonly hackRemotePos?: GridPos | null;
  readonly hasInvisibility?: boolean;
  readonly invisibilityPos?: GridPos | null;
  readonly exitPos: GridPos | null;
  readonly exitChannel: SignalChannel | null;
  readonly isExitLocked: boolean;
  readonly playerPos: GridPos | null;
  readonly crates: readonly CrateEntity[];
  readonly walls: readonly GridPos[];
  readonly monsters: readonly MonsterEntity[];
}): ElevatedRenderItem[] {
  const {
    mode,
    width,
    height,
    tiles,
    adjacentTilePairs,
    mechanismAnim,
    mechanismTargets,
    hasSpool,
    spoolPos,
    hasPortalGun,
    portalGunPos,
    hasHackRemote = false,
    hackRemotePos = null,
    hasInvisibility = false,
    invisibilityPos = null,
    exitPos,
    exitChannel,
    isExitLocked,
    playerPos,
    crates,
    walls,
    monsters,
  } = params;

  const items: ElevatedRenderItem[] = [];

  for (const pair of adjacentTilePairs) {
    if (pair.edgeState.kind === 'BARRIER') {
      const k = `barrier:${pair.key}`;
      const openProgress = mechanismAnim[k] ?? mechanismTargets[k] ?? 0;
      if (openProgress < 0.98) {
        items.push({
          kind: 'BARRIER_WALL',
          depth: pair.a.x + pair.a.y + 0.5,
          tie: pair.a.x + (pair.axis === 'X' ? 0.26 : -0.24),
          a: pair.a,
          axis: pair.axis,
          edgeKey: pair.key,
          channel: pair.edgeState.channel,
          openProgress,
        });
      }
    }
  }

  if (exitPos && hasTile(tiles, exitPos)) {
    const coveredByCrate = hasCrateAt(crates, exitPos);
    const revealProgress = coveredByCrate
      ? 0
      : mode === 'EDIT'
        ? 1
        : (mechanismAnim['exit:server'] ??
            mechanismTargets['exit:server'] ??
            (isExitLocked ? 0 : 1));
    if (revealProgress > 0.02) {
      items.push({
        kind: 'EXIT_SERVER',
        depth: exitPos.x + exitPos.y,
        // Рисуется позади куба игрока (`tie + 0.02`), чтобы при победе монтажник аккуратно стоял перед сервером
        tie: exitPos.x + 0.005,
        pos: exitPos,
        exitChannel,
        revealProgress,
      });
    }
  }

  // Свободно оставленная на полу катушка кабеля (без привязки к устаревшим стойкам)
  if (mode === 'PLAY' && !hasSpool && spoolPos && hasTile(tiles, spoolPos)) {
    items.push({
      kind: 'DROPPED_SPOOL',
      depth: spoolPos.x + spoolPos.y,
      tie: spoolPos.x + 0.006,
      pos: spoolPos,
    });
  }

  const showGunOnFloor =
    portalGunPos !== null &&
    hasTile(tiles, portalGunPos) &&
    (mode === 'EDIT' || !hasPortalGun);

  if (showGunOnFloor && portalGunPos) {
    items.push({
      kind: 'PORTAL_GUN',
      depth: portalGunPos.x + portalGunPos.y,
      tie: portalGunPos.x + 0.015,
      pos: portalGunPos,
    });
  }

  const showHackRemoteOnFloor =
    hackRemotePos !== null &&
    hasTile(tiles, hackRemotePos) &&
    (mode === 'EDIT' || !hasHackRemote);

  if (showHackRemoteOnFloor && hackRemotePos) {
    items.push({
      kind: 'HACK_REMOTE',
      depth: hackRemotePos.x + hackRemotePos.y,
      tie: hackRemotePos.x + 0.016,
      pos: hackRemotePos,
    });
  }

  const showInvisibilityOnFloor =
    invisibilityPos !== null &&
    hasTile(tiles, invisibilityPos) &&
    (mode === 'EDIT' || !hasInvisibility);

  if (showInvisibilityOnFloor && invisibilityPos) {
    items.push({
      kind: 'INVISIBILITY',
      depth: invisibilityPos.x + invisibilityPos.y,
      tie: invisibilityPos.x + 0.017,
      pos: invisibilityPos,
    });
  }

  if (playerPos && hasTile(tiles, playerPos)) {
    items.push({
      kind: 'PLAYER',
      depth: playerPos.x + playerPos.y,
      tie: playerPos.x + 0.02,
      pos: playerPos,
    });
  }

  for (const crate of crates) {
    if (hasTile(tiles, crate.pos)) {
      items.push({
        kind: 'CRATE',
        depth: crate.pos.x + crate.pos.y,
        tie: crate.pos.x + 0.01,
        crate,
      });
    }
  }

  const wallBlocks = buildWallSubBlocks(walls, tiles, width, height);
  for (const block of wallBlocks) {
    items.push({
      kind: 'WALL_BLOCK',
      depth: (block.iu + block.iv) * 0.5,
      tie: block.iu * 0.5 + 0.008,
      block,
    });
  }

  for (const monster of monsters) {
    if (hasTile(tiles, monster.pos)) {
      items.push({
        kind: 'MONSTER',
        depth: monster.pos.x + monster.pos.y,
        tie: monster.pos.x + 0.03,
        monster,
      });
    }
  }

  items.sort((lhs, rhs) =>
    lhs.depth !== rhs.depth ? lhs.depth - rhs.depth : lhs.tie - rhs.tie,
  );
  return items;
}

/** Уникальные узловые клетки, через которые проходит наземный кабель (для отрисовки крепёжных точек). */
export function buildCabledNodePositions(
  cablePath: readonly CableSegment[],
): GridPos[] {
  const seen = new Set<string>();
  const nodes: GridPos[] = [];

  for (const seg of cablePath) {
    const k1 = posKey(seg.from);
    if (!seen.has(k1)) {
      seen.add(k1);
      nodes.push(seg.from);
    }
    const k2 = posKey(seg.to);
    if (!seen.has(k2)) {
      seen.add(k2);
      nodes.push(seg.to);
    }
  }

  return nodes;
}

/**
 * Строит монтажные Г-образные пунктирные линии в режиме `EDIT` от каждой кнопки
 * ко всем барьерам и терминалу `EXIT` того же канала `A/B/C`.
 */
export function buildSignalWireTraces(params: {
  readonly mode: StudioMode;
  readonly sortedPressurePlates: readonly PressurePlate[];
  readonly adjacentTilePairs: readonly AdjacentTilePair[];
  readonly exitChannel: SignalChannel | null;
  readonly exitPos: GridPos | null;
  readonly tiles: readonly GridPos[];
  readonly baseStepX: number;
}): SignalWireTrace[] {
  const {
    mode,
    sortedPressurePlates,
    adjacentTilePairs,
    exitChannel,
    exitPos,
    tiles,
    baseStepX,
  } = params;

  if (mode !== 'EDIT') {
    return [];
  }

  const traces: SignalWireTrace[] = [];

  for (const plate of sortedPressurePlates) {
    const ch = plate.channel;
    const targets: { id: string; fx: number; fy: number }[] = [];

    for (const pair of adjacentTilePairs) {
      if (
        pair.edgeState.kind === 'BARRIER' &&
        pair.edgeState.channel === ch
      ) {
        targets.push({
          id: `br-${pair.key}`,
          fx: (pair.a.x + pair.b.x) * 0.5,
          fy: (pair.a.y + pair.b.y) * 0.5,
        });
      }
    }

    if (exitChannel === ch && exitPos && hasTile(tiles, exitPos)) {
      targets.push({
        id: 'exit',
        fx: exitPos.x,
        fy: exitPos.y,
      });
    }

    for (const tgt of targets) {
      const pStart = gridToWorld(plate.pos.x, plate.pos.y, baseStepX);
      const pBend = gridToWorld(tgt.fx, plate.pos.y, baseStepX);
      const pEnd = gridToWorld(tgt.fx, tgt.fy, baseStepX);

      const pts: [number, number][] =
        Math.abs(tgt.fx - plate.pos.x) < 0.01 ||
        Math.abs(tgt.fy - plate.pos.y) < 0.01
          ? [
              [pStart.wx, pStart.wy],
              [pEnd.wx, pEnd.wy],
            ]
          : [
              [pStart.wx, pStart.wy],
              [pBend.wx, pBend.wy],
              [pEnd.wx, pEnd.wy],
            ];

      traces.push({
        key: `wire-${plate.pos.x},${plate.pos.y}-${tgt.id}-${ch}`,
        channel: ch,
        pointsStr: pointsAttr(pts),
      });
    }
  }

  return traces;
}

/** Возвращает незаполненные клетки сетки в порядке глубины `x + y` для пунктирной разметки `EDIT`. */
export function buildEmptyEditSlots(
  mode: StudioMode,
  width: number,
  height: number,
  tiles: readonly GridPos[],
): GridPos[] {
  if (mode !== 'EDIT') return [];
  const slots: GridPos[] = [];
  for (let sum = 0; sum <= width + height - 2; sum += 1) {
    for (let x = 0; x < width; x += 1) {
      const y = sum - x;
      if (y >= 0 && y < height && !hasTile(tiles, { x, y })) {
        slots.push({ x, y });
      }
    }
  }
  return slots;
}

/** Один луч крестовины прострела `Tunnel Gun` вдоль изометрической оси. */
export interface PortalAimRay {
  readonly dir: GridDirection;
  readonly bandPointsStr: string;
  readonly centerLine: readonly [number, number, number, number];
}

/** Геометрия полупрозрачной крестовины прострела `Tunnel Gun` по полу. */
export interface PortalAimCrosshair {
  readonly centerPointsStr: string;
  readonly rays: readonly PortalAimRay[];
}

/**
 * Вычисляет геометрию полупрозрачной крестовины прострела `Tunnel Gun` от `playerPos`
 * по 4 ортогональным направлениям строго по правилам баллистики `getValidPortalTargets`:
 * - стены (`walls`), ящики (`crates`), юниты (`monsters`) и границы сетки прерывают луч сразу;
 * - «прозрачные» клетки и цепочки из 2–3+ таких клеток подряд, через которые луч проходит,
 *   но на которые нельзя поставить портал (катушка, сервер `EXIT`, репитер, кабель, муфта,
 *   существующий портал, пропасть, мостик/барьер), подсвечиваются ТОЛЬКО если дальше по лучу
 *   есть хотя бы одна валидная клетка из `validPortalTargets`; если валидных целей за цепочкой
 *   нет — подсветка обрывается до неё (до последней валидной цели).
 */
export function buildPortalAimCrosshair(params: {
  readonly playerPos: GridPos | null;
  readonly width: number;
  readonly height: number;
  readonly walls: readonly GridPos[];
  readonly crates: readonly CrateEntity[];
  readonly monsters: readonly MonsterEntity[];
  readonly validPortalTargets: readonly GridPos[];
  readonly baseStepX: number;
}): PortalAimCrosshair | null {
  const {
    playerPos,
    width,
    height,
    walls,
    crates,
    monsters,
    validPortalTargets,
    baseStepX,
  } = params;

  if (!playerPos || validPortalTargets.length === 0) {
    return null;
  }

  const validTargetKeys = new Set<string>(
    validPortalTargets.map((pos) => posKey(pos)),
  );

  const tileEdge = TILE_RATIO * 0.5;
  const bandHalf = 0.24;
  const px = playerPos.x;
  const py = playerPos.y;

  const toWorldQuad = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): string => {
    const p0 = gridToWorld(x0, y0, baseStepX);
    const p1 = gridToWorld(x1, y0, baseStepX);
    const p2 = gridToWorld(x1, y1, baseStepX);
    const p3 = gridToWorld(x0, y1, baseStepX);
    return pointsAttr([
      [p0.wx, p0.wy],
      [p1.wx, p1.wy],
      [p2.wx, p2.wy],
      [p3.wx, p3.wy],
    ]);
  };

  const rays: PortalAimRay[] = [];

  for (const dir of ALL_DIRECTIONS) {
    const vec = DIRECTION_VECTORS[dir];
    let step = 1;
    let lastValidTargetStep = 0;

    while (true) {
      const candidate: GridPos = {
        x: px + vec.x * step,
        y: py + vec.y * step,
      };
      if (!isInBounds(candidate, width, height)) {
        break;
      }
      if (
        hasWallAt(walls, candidate) ||
        hasCrateAt(crates, candidate) ||
        hasMonsterAt(monsters, candidate)
      ) {
        break;
      }
      if (validTargetKeys.has(posKey(candidate))) {
        lastValidTargetStep = step;
      }
      step += 1;
    }

    if (lastValidTargetStep === 0) {
      continue;
    }

    let bandPointsStr: string;
    if (vec.x > 0) {
      bandPointsStr = toWorldQuad(
        px + bandHalf,
        py - bandHalf,
        px + lastValidTargetStep + tileEdge,
        py + bandHalf,
      );
    } else if (vec.x < 0) {
      bandPointsStr = toWorldQuad(
        px - lastValidTargetStep - tileEdge,
        py - bandHalf,
        px - bandHalf,
        py + bandHalf,
      );
    } else if (vec.y > 0) {
      bandPointsStr = toWorldQuad(
        px - bandHalf,
        py + bandHalf,
        px + bandHalf,
        py + lastValidTargetStep + tileEdge,
      );
    } else {
      bandPointsStr = toWorldQuad(
        px - bandHalf,
        py - lastValidTargetStep - tileEdge,
        px + bandHalf,
        py - bandHalf,
      );
    }

    const lineStart = gridToWorld(
      px + vec.x * bandHalf,
      py + vec.y * bandHalf,
      baseStepX,
    );
    const lineEnd = gridToWorld(
      px + vec.x * (lastValidTargetStep + tileEdge * 0.72),
      py + vec.y * (lastValidTargetStep + tileEdge * 0.72),
      baseStepX,
    );

    rays.push({
      dir,
      bandPointsStr,
      centerLine: [lineStart.wx, lineStart.wy, lineEnd.wx, lineEnd.wy],
    });
  }

  if (rays.length === 0) {
    return null;
  }

  return {
    centerPointsStr: toWorldQuad(
      px - bandHalf,
      py - bandHalf,
      px + bandHalf,
      py + bandHalf,
    ),
    rays,
  };
}

