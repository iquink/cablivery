/**
 * Программный валидатор 13-уровневой сюжетной кампании Cablivery поверх `src/core` и `levelCodec`.
 *
 * Проверяет для каждого из 13 этапов `CAMPAIGN_LEVELS`:
 *  1. Последовательность `id` (`campaign-01..campaign-13`), `order` (`1..13`) и симметрию `RU/EN` заголовков.
 *  2. Круговое кодирование `encodeLevel -> decodeLevel -> sanitizeLevelData` без потери объектов
 *     и готовность к игре через `validateLevelForPlay`.
 *  3. Разрешимость через `solveLevel` (`fullExplore: false`, `maxNodes: 200_000`).
 *  4. Независимый прогон найденного маршрута через `replay` с проверкой всех условий `VICTORY`
 *     (позиция на `EXIT`, катушка в руках, запитаны все репитеры, активен `exitChannel`, соблюдена
 *     смета `Hardcore`) и полной обратимости стека `undoGame` до исходного `stateKey`.
 *  5. Необходимость целевой механики каждого этапа (абляции и проверка провала маршрута «в лоб»).
 *
 * Режимы запуска после компиляции `npx tsc -p scripts/tsconfig.json`:
 *  - без аргументов или `--existing-campaign`: проверяет все 13 уровней `CAMPAIGN_LEVELS`;
 *  - `"CABLIVERY:..."`: декодирует и проверяет произвольный код уровня из командной строки.
 */
import {
  CAMPAIGN_LEVELS,
  CampaignLevelEntry,
  MAX_GRID_SIZE,
  applyEditorTileTapWithShift,
  areAllRepeatersConnected,
  computeSafeMinGridBounds,
  computeUsedLevelBounds,
  createBlankLevel,
  createGameStateFromLevel,
  cropLevelToUsedBounds,
  decodeBase64ToUtf8,
  decodeLevel,
  encodeLevel,
  isExitChannelSatisfied,
  makeEdgeKey,
  movePlayer,
  normalizeLevelWithExpansionMargin,
  placePortal,
  resizeLevelGrid,
  resizeLevelGridSafe,
  samePos,
  toggleSpool,
  undoGame,
  validateLevelForPlay,
} from '../src/core';
import {
  EdgeKey,
  GameAction,
  GameState,
  GameStepEvent,
  GridPos,
  LevelData,
} from '../src/types/game';
import { TRANSLATIONS } from '../src/i18n/translations';
import { formatActions, replay, solveLevel, stateKey } from './levelSolver';

export interface LevelAblation {
  readonly name: string;
  readonly patch: (level: LevelData) => LevelData;
}

interface StageExpectation {
  readonly ablations?: readonly LevelAblation[];
  readonly requiredEvents?: readonly GameStepEvent[];
  readonly requiresSpoolDrop?: boolean;
  readonly requiresCableStepOver?: boolean;
  readonly requiresCableJacks?: boolean;
  readonly requiresSingleConnectedFloor?: boolean;
  readonly naiveRouteMustFail?: boolean;
  readonly bareWithoutCratesMustFail?: boolean;
  readonly bareWithoutMonstersMustCutCable?: boolean;
  readonly expectedCode?: string;
}

const STAGE_EXPECTATIONS: Readonly<Record<string, StageExpectation>> = {
  'campaign-01': {
    ablations: [
      {
        name: 'разрыв мостика перед репитером',
        patch: (lvl) => ({
          ...lvl,
          edges: lvl.edges.filter((e) => e !== '1,2-2,2'),
        }),
      },
    ],
  },
  'campaign-02': {
    naiveRouteMustFail: true,
  },
  'campaign-03': {
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    naiveRouteMustFail: true,
  },
  'campaign-04': {
    ablations: [
      {
        name: 'без нажимной плиты B (pressurePlates = [])',
        patch: (lvl) => ({ ...lvl, pressurePlates: [] }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    requiresCableStepOver: true,
    naiveRouteMustFail: true,
  },
  'campaign-05': {
    requiredEvents: ['PUSHED_CRATE'],
    naiveRouteMustFail: true,
    bareWithoutCratesMustFail: true,
  },
  'campaign-06': {
    ablations: [
      {
        name: 'без нажимной плиты A (pressurePlates = [])',
        patch: (lvl) => ({ ...lvl, pressurePlates: [] }),
      },
      {
        name: 'без ящика для удержания плиты (crates = [])',
        patch: (lvl) => ({ ...lvl, crates: [] }),
      },
    ],
    requiredEvents: ['PUSHED_CRATE'],
    naiveRouteMustFail: true,
  },
  'campaign-07': {
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
    ],
    requiredEvents: ['PORTAL_GUN_PICKED', 'PORTAL_PLACED', 'TELEPORTED_PLAYER'],
    requiresCableJacks: true,
  },
  'campaign-08': {
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
    ],
    requiredEvents: ['PUSHED_CRATE', 'PORTAL_GUN_PICKED', 'TELEPORTED_PLAYER'],
    requiresCableJacks: true,
  },
  'campaign-09': {
    ablations: [
      {
        name: 'без Туннельной пушки на связном полу (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
    ],
    requiredEvents: ['PORTAL_GUN_PICKED', 'PORTAL_PLACED', 'TELEPORTED_PLAYER'],
    requiresCableJacks: true,
    requiresSingleConnectedFloor: true,
  },
  'campaign-10': {
    bareWithoutMonstersMustCutCable: true,
  },
  'campaign-11': {
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без ящика для телепортации на кнопку (crates = [])',
        patch: (lvl) => ({ ...lvl, crates: [] }),
      },
      {
        name: 'без нажимной плиты A (pressurePlates = [])',
        patch: (lvl) => ({ ...lvl, pressurePlates: [] }),
      },
    ],
    requiredEvents: ['PORTAL_GUN_PICKED', 'PORTAL_PLACED', 'TELEPORTED_CRATE'],
    naiveRouteMustFail: true,
  },
  'campaign-12': {
    requiredEvents: ['SPOOL_DROPPED', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    requiresCableStepOver: true,
    naiveRouteMustFail: true,
  },
  'campaign-13': {
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 5)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 5, hardcoreMode: true }),
      },
    ],
    requiredEvents: ['PORTAL_GUN_PICKED', 'PORTAL_PLACED', 'TELEPORTED_PLAYER'],
    requiresCableJacks: true,
  },
};

const DEFAULT_SOLVE_LIMIT = 200_000;
const EXPECTED_CAMPAIGN_COUNT = 13;

function applyStep(state: GameState, action: GameAction): GameState {
  if (action.type === 'MOVE') return movePlayer(state, action.direction);
  if (action.type === 'TOGGLE_SPOOL') return toggleSpool(state);
  if (action.type === 'PLACE_PORTAL') {
    return placePortal(state, action.color, action.target);
  }
  return state;
}

function collectStepTrace(
  level: LevelData,
  actions: readonly GameAction[],
): {
  readonly events: GameStepEvent[];
  readonly steppedOverOwnCableHandsFree: boolean;
} {
  let state = createGameStateFromLevel(level);
  const events: GameStepEvent[] = [];
  let steppedOverOwnCableHandsFree = false;

  for (const action of actions) {
    const next = applyStep(state, action);
    events.push(next.lastEvent);
    if (
      action.type === 'MOVE' &&
      !next.hasSpool &&
      next.cablePath.some(
        (seg) =>
          samePos(seg.from, next.playerPos) || samePos(seg.to, next.playerPos),
      )
    ) {
      steppedOverOwnCableHandsFree = true;
    }
    state = next;
  }

  return { events, steppedOverOwnCableHandsFree };
}

/** Проверяет, что `encodeLevel -> decodeLevel -> sanitizeLevelData` не потерял ни одного объекта. */
function assertLosslessCodecRoundtrip(
  original: LevelData,
  decoded: LevelData,
): string | null {
  const checks: [string, unknown, unknown][] = [
    ['width', original.width, decoded.width],
    ['height', original.height, decoded.height],
    ['tiles.length', original.tiles.length, decoded.tiles.length],
    ['edges.length', original.edges.length, decoded.edges.length],
    ['barriers.length', original.barriers.length, decoded.barriers.length],
    ['walls.length', original.walls.length, decoded.walls.length],
    ['crates.length', original.crates.length, decoded.crates.length],
    ['monsters.length', original.monsters.length, decoded.monsters.length],
    ['repeaters.length', original.repeaters.length, decoded.repeaters.length],
    ['spoolStands.length', original.spoolStands.length, decoded.spoolStands.length],
    [
      'pressurePlates.length',
      original.pressurePlates.length,
      decoded.pressurePlates.length,
    ],
    ['hasPlayerStart', Boolean(original.playerStart), Boolean(decoded.playerStart)],
    ['hasExitPos', Boolean(original.exitPos), Boolean(decoded.exitPos)],
    ['hasPortalGun', Boolean(original.portalGunPos), Boolean(decoded.portalGunPos)],
    ['exitChannel', original.exitChannel, decoded.exitChannel],
    ['maxCableLength', original.maxCableLength, decoded.maxCableLength],
    ['hardcoreMode', original.hardcoreMode, decoded.hardcoreMode],
  ];
  for (const [label, a, b] of checks) {
    if (a !== b) {
      return `потеря данных при encode/decode в поле ${label}: было ${String(a)}, стало ${String(b)}`;
    }
  }
  return null;
}

/** Кратчайший геометрический маршрут `S -> все репитеры -> E` по плиткам без учёта кабеля и ящиков. */
function findNaiveGeometricRoute(level: LevelData): GameAction[] | null {
  const cropped = cropLevelToUsedBounds(level);
  const start = cropped.playerStart;
  const exit = cropped.exitPos;
  if (!start || !exit) return null;

  const tileSet = new Set(cropped.tiles.map((t) => `${t.x},${t.y}`));
  const wallSet = new Set(cropped.walls.map((t) => `${t.x},${t.y}`));
  const edgeSet = new Set(cropped.edges);
  const reps = cropped.repeaters;
  const fullMask = (1 << reps.length) - 1;

  const dirs: { action: GameAction; dx: number; dy: number }[] = [
    { action: { type: 'MOVE', direction: 'UP_LEFT' }, dx: -1, dy: 0 },
    { action: { type: 'MOVE', direction: 'UP_RIGHT' }, dx: 0, dy: -1 },
    { action: { type: 'MOVE', direction: 'DOWN_RIGHT' }, dx: 1, dy: 0 },
    { action: { type: 'MOVE', direction: 'DOWN_LEFT' }, dx: 0, dy: 1 },
  ];

  const maskAt = (x: number, y: number, mask: number): number => {
    const idx = reps.findIndex((r) => r.x === x && r.y === y);
    return idx >= 0 ? mask | (1 << idx) : mask;
  };

  const startMask = maskAt(start.x, start.y, 0);
  const queue: { x: number; y: number; m: number; path: GameAction[] }[] = [
    { x: start.x, y: start.y, m: startMask, path: [] },
  ];
  const seen = new Set<string>([`${start.x},${start.y},${startMask}`]);

  for (let h = 0; h < queue.length; h += 1) {
    const cur = queue[h];
    if (cur.x === exit.x && cur.y === exit.y && cur.m === fullMask) {
      return cur.path;
    }
    for (const { action, dx, dy } of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const cellKey = `${nx},${ny}`;
      if (!tileSet.has(cellKey) || wallSet.has(cellKey)) continue;
      const ek =
        cur.x < nx || (cur.x === nx && cur.y <= ny)
          ? `${cur.x},${cur.y}-${nx},${ny}`
          : `${nx},${ny}-${cur.x},${cur.y}`;
      if (!edgeSet.has(ek)) continue;
      const nm = maskAt(nx, ny, cur.m);
      const visitKey = `${nx},${ny},${nm}`;
      if (seen.has(visitKey)) continue;
      seen.add(visitKey);
      queue.push({ x: nx, y: ny, m: nm, path: [...cur.path, action] });
    }
  }

  return null;
}

/** Проверяет все инварианты победы и полный откат `undoGame` после `replay`. */
function verifyReplayAndUndo(
  level: LevelData,
  actions: readonly GameAction[],
): string | null {
  const initial = createGameStateFromLevel(level);
  const initialKey = stateKey(initial);
  const finalState = replay(level, actions);

  if (finalState.status !== 'VICTORY') {
    return `итоговый статус ${finalState.status}, ожидался VICTORY`;
  }
  if (!samePos(finalState.playerPos, finalState.exitPos)) {
    return 'игрок не находится на клетке EXIT';
  }
  if (!finalState.hasSpool || finalState.spoolPos !== null) {
    return 'катушка не находится в руках у игрока на финише';
  }
  if (!areAllRepeatersConnected(finalState.repeaters)) {
    return 'не все репитеры подключены на финише';
  }
  if (
    !isExitChannelSatisfied(
      finalState.exitChannel,
      finalState.pressurePlates,
      finalState.playerPos,
      finalState.crates,
      finalState.monsters,
    )
  ) {
    return 'сигнальный канал выхода EXIT не удовлетворён';
  }
  if (
    finalState.hardcoreMode &&
    finalState.maxCableLength !== null &&
    finalState.cableLength > finalState.maxCableLength
  ) {
    return `превышена смета кабеля (${finalState.cableLength} > ${finalState.maxCableLength})`;
  }

  let rolledBack = finalState;
  for (let i = 0; i < actions.length; i += 1) {
    rolledBack = undoGame(rolledBack);
  }
  if (rolledBack.history.length !== 0 || stateKey(rolledBack) !== initialKey) {
    return 'полный откат undoGame не восстановил исходное состояние раунда';
  }

  return null;
}

export function verifyCampaignStage(
  stage: CampaignLevelEntry,
  expectedIndex: number,
): boolean {
  let okAll = true;
  const fail = (msg: string): void => {
    okAll = false;
    console.log(`   ✗ ${msg}`);
  };
  const ok = (msg: string): void => console.log(`   ✓ ${msg}`);

  const expectedOrder = expectedIndex + 1;
  const padNum = String(expectedOrder).padStart(2, '0');
  const expectedId = `campaign-${padNum}`;
  const titleRu = TRANSLATIONS.ru.campaignModal.stageTitles[stage.id];
  const titleEn = TRANSLATIONS.en.campaignModal.stageTitles[stage.id];

  console.log(`\n=== Этап ${stage.order} (${stage.id}) · ${titleRu} / ${titleEn} ===`);

  if (stage.id !== expectedId || stage.order !== expectedOrder) {
    fail(`нарушена нумерация этапа: id="${stage.id}" (ожидался "${expectedId}"), order=${stage.order}`);
  }
  if (!titleRu.startsWith(`${padNum} · `) || !titleEn.startsWith(`${padNum} · `)) {
    fail(`заголовки RU/EN должны начинаться с "${padNum} · "`);
  }

  const expectation = STAGE_EXPECTATIONS[stage.id] ?? {};
  const code = encodeLevel(stage.data, titleEn);

  if (expectation.expectedCode && code !== expectation.expectedCode) {
    fail('сгенерированный код CABLIVERY:... не совпал с эталонным компактным кодом 3×3');
  } else if (expectation.expectedCode) {
    ok('код CABLIVERY:... точно совпадает с эталонным компактным уровнем 3×3');
  }

  let decoded: LevelData;
  try {
    const res = decodeLevel(code);
    decoded = res.data;
    ok(`decodeLevel без ошибок (title="${res.title ?? ''}")`);
  } catch (err) {
    fail(`decodeLevel выбросил ошибку: ${String(err)}`);
    return false;
  }

  const roundtripErr = assertLosslessCodecRoundtrip(stage.data, decoded);
  if (roundtripErr) fail(roundtripErr);
  else ok('encodeLevel -> decodeLevel сохранил все объекты без потерь');

  const playValid = validateLevelForPlay(decoded);
  if (!playValid.valid) {
    fail(`validateLevelForPlay: ${playValid.reason ?? playValid.reasonCode}`);
    return false;
  }
  ok('validateLevelForPlay: уровень валиден');

  const initState = createGameStateFromLevel(decoded);
  const res = solveLevel(decoded, {
    maxNodes: DEFAULT_SOLVE_LIMIT,
    fullExplore: false,
  });

  if (res.truncated) fail(`решатель упёрся в лимит ${DEFAULT_SOLVE_LIMIT} узлов`);
  if (!res.solvable) {
    fail('решатель не нашёл победного пути');
    return false;
  }

  const finalReplay = replay(decoded, res.actions);
  const replayErr = verifyReplayAndUndo(decoded, res.actions);
  if (replayErr) fail(replayErr);
  else {
    ok(
      `replay -> VICTORY за ${res.actions.length} действий (кратчайших: ${res.shortestSolutions}, кабель: ${finalReplay.cableLength} м${finalReplay.hardcoreMode ? `/${finalReplay.maxCableLength} м` : ''}, муфт: ${finalReplay.cableJacks.length}) + undoGame OK`,
    );
  }

  if (expectation.requiresCableJacks && finalReplay.cableJacks.length < 2) {
    fail('ожидался нырок кабеля через порталы с установкой пары муфт cableJacks');
  }

  if (expectation.requiresSingleConnectedFloor) {
    const edgeSet = new Set(decoded.edges);
    const keyOf = (x: number, y: number) => `${x},${y}`;
    const visited = new Set<string>();
    if (decoded.tiles.length > 0) {
      const q = [decoded.tiles[0]];
      visited.add(keyOf(q[0].x, q[0].y));
      while (q.length > 0) {
        const cur = q.pop()!;
        for (const nb of decoded.tiles) {
          const nk = keyOf(nb.x, nb.y);
          if (visited.has(nk)) continue;
          const ek =
            cur.x < nb.x || (cur.x === nb.x && cur.y <= nb.y)
              ? `${cur.x},${cur.y}-${nb.x},${nb.y}`
              : `${nb.x},${nb.y}-${cur.x},${cur.y}`;
          if (edgeSet.has(ek)) {
            visited.add(nk);
            q.push(nb);
          }
        }
      }
    }
    if (visited.size !== decoded.tiles.length) {
      fail(`ожидался единый связный пол, но связно ${visited.size}/${decoded.tiles.length}`);
    } else {
      ok(`единый связный пол без пропастей (${visited.size} плиток)`);
    }
  }

  const trace = collectStepTrace(decoded, res.actions);
  for (const required of expectation.requiredEvents ?? []) {
    if (!trace.events.includes(required)) {
      fail(`в решении отсутствует обязательное событие ${required}`);
    }
  }
  if (expectation.requiresSpoolDrop) {
    const toggleCount = res.actions.filter((a) => a.type === 'TOGGLE_SPOOL').length;
    if (toggleCount < 2) {
      fail('свободный сброс и подбор катушки не задействованы');
    } else if (
      expectation.requiresCableStepOver &&
      !trace.steppedOverOwnCableHandsFree
    ) {
      fail('перешагивание собственного кабеля налегке не задействовано');
    } else {
      ok(
        expectation.requiresCableStepOver
          ? 'свободный сброс катушки и проход налегке поверх кабеля задействованы'
          : 'свободный сброс и подбор катушки задействованы',
      );
    }
  }

  for (const ab of expectation.ablations ?? []) {
    const ablated = solveLevel(ab.patch(decoded), { maxNodes: DEFAULT_SOLVE_LIMIT });
    if (ablated.truncated) {
      fail(`абляция «${ab.name}»: превышен лимит узлов`);
    } else if (ablated.solvable) {
      fail(`абляция «${ab.name}»: уровень проходится в обход механики`);
    } else {
      ok(`абляция «${ab.name}»: обход невозможен (solvable=false)`);
    }
  }

  if (expectation.naiveRouteMustFail) {
    const naive = findNaiveGeometricRoute(decoded);
    if (!naive) {
      fail('геометрический маршрут не найден');
    } else {
      let st = createGameStateFromLevel(decoded);
      for (const a of naive) {
        const nx = applyStep(st, a);
        if (nx === st) break;
        st = nx;
      }
      if (st.status === 'VICTORY') {
        fail(`жадный маршрут «в лоб» (${naive.length} шагов) приводит к победе`);
      } else {
        ok(`жадный маршрут «в лоб» (${naive.length} шагов) блокируется (${st.status})`);
      }
    }
  }

  if (expectation.bareWithoutCratesMustFail) {
    const bare = solveLevel({ ...decoded, crates: [] }, { maxNodes: DEFAULT_SOLVE_LIMIT });
    if (!bare.solvable) {
      fail('без ящиков уровень неожиданно неразрешим');
    } else {
      let st = createGameStateFromLevel(decoded);
      for (const a of bare.actions) {
        const nx = applyStep(st, a);
        if (nx === st) break;
        st = nx;
      }
      if (st.status === 'VICTORY') {
        fail('кратчайший путь без учёта ящика побеждает и с ящиком');
      } else {
        ok(`прямой маршрут без обхода ящика (${bare.actions.length} шагов) блокируется (${st.status})`);
      }
    }
  }

  if (expectation.bareWithoutMonstersMustCutCable) {
    const bare = solveLevel({ ...decoded, monsters: [] }, { maxNodes: DEFAULT_SOLVE_LIMIT });
    if (!bare.solvable) {
      fail('без бага уровень неожиданно неразрешим');
    } else {
      let st = createGameStateFromLevel(decoded);
      for (const a of bare.actions) {
        const nx = applyStep(st, a);
        if (nx === st) break;
        st = nx;
      }
      if (st.status !== 'DEFEAT' || st.defeatReason !== 'CABLE_CUT') {
        fail(`ожидался DEFEAT/CABLE_CUT на прямом маршруте, получено ${st.status}/${st.defeatReason ?? '-'}`);
      } else {
        ok(`прямой маршрут без расчёта ходов (${bare.actions.length} шагов) ведёт к DEFEAT/CABLE_CUT`);
      }
    }
  }

  console.log(`   Игровая сетка: ${initState.width}×${initState.height} (плиток: ${initState.tiles.length}, explored=${res.explored})`);
  console.log(`   Ходы: ${formatActions(res.actions)}`);
  return okAll;
}

export function verifyRawCodecString(rawCode: string, label = 'CLI'): boolean {
  console.log(`\n=== Проверка кода (${label}) ===`);
  const decoded = decodeLevel(rawCode);
  const valid = validateLevelForPlay(decoded.data);
  if (!valid.valid) {
    console.log(`   ✗ validateLevelForPlay: ${valid.reason}`);
    return false;
  }
  const initState = createGameStateFromLevel(decoded.data);
  const res = solveLevel(decoded.data, { maxNodes: DEFAULT_SOLVE_LIMIT });
  if (!res.solvable) {
    console.log(`   ✗ Неразрешим (explored=${res.explored}, truncated=${res.truncated})`);
    return false;
  }
  const err = verifyReplayAndUndo(decoded.data, res.actions);
  if (err) {
    console.log(`   ✗ ${err}`);
    return false;
  }
  console.log(
    `   ✓ "${decoded.title ?? label}" (${initState.width}×${initState.height}): VICTORY за ${res.actions.length} действий (explored=${res.explored}, кратчайших=${res.shortestSolutions})`,
  );
  console.log(`   Ходы: ${formatActions(res.actions)}`);
  return true;
}

/**
 * Создаёт компактный прямоугольный уровень со сплошной сеткой мостиков для
 * детерминированных unit-проверок ядра (`turnEngine` / `rules` / `undoGame`).
 */
function buildRectTestLevel(
  width: number,
  height: number,
  overrides: Partial<LevelData> = {},
): LevelData {
  const tiles: GridPos[] = [];
  const edges: EdgeKey[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      tiles.push({ x, y });
      if (x + 1 < width) {
        edges.push(makeEdgeKey({ x, y }, { x: x + 1, y }));
      }
      if (y + 1 < height) {
        edges.push(makeEdgeKey({ x, y }, { x, y: y + 1 }));
      }
    }
  }

  return {
    width,
    height,
    tiles,
    edges,
    barriers: [],
    playerStart: { x: 0, y: 0 },
    exitPos: { x: width - 1, y: height - 1 },
    exitChannel: null,
    portalGunPos: null,
    crates: [],
    walls: [],
    monsters: [],
    repeaters: [],
    spoolStands: [],
    pressurePlates: [],
    maxCableLength: null,
    hardcoreMode: false,
    ...overrides,
  };
}

/**
 * Модульные проверки новых и критических инвариантов движка:
 *  - закрытие непарного портала при заходе игрока (с катушкой/без), ящика или бага;
 *  - сохранность поведения парных порталов (игрок + муфты, ящик, баг);
 *  - траектория багов (разворот на 180°, перекусывание наземного кабеля и муфт, перехват игрока);
 *  - полный детерминированный откат всех сценариев через `undoGame`.
 */
export function verifyEngineMechanicsAndUndo(): boolean {
  console.log('\n=== Модульная проверка ядра: непарные порталы, баги и Undo ===');
  let okAll = true;
  const check = (cond: boolean, label: string, detail?: string) => {
    if (cond) {
      console.log(`   ✓ ${label}`);
    } else {
      console.log(`   ✗ ${label}${detail ? ` (${detail})` : ''}`);
      okAll = false;
    }
  };

  // 1. Непарный портал (оранжевый и синий) + шаг игрока с катушкой (укладка кабеля) + Undo
  {
    const lvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
    });
    for (const color of ['ORANGE', 'BLUE'] as const) {
      let st = createGameStateFromLevel(lvl);
      st = placePortal(st, color, { x: 1, y: 0 });
      const placedKey = stateKey(st);
      const afterMove = movePlayer(st, 'DOWN_RIGHT');
      const undone = undoGame(afterMove);

      check(
        samePos(afterMove.playerPos, { x: 1, y: 0 }) &&
          afterMove.cableLength === 1 &&
          afterMove.cablePath.length === 1 &&
          afterMove.portals.orange === null &&
          afterMove.portals.blue === null &&
          stateKey(undone) === placedKey,
        `непарный ${color}-портал закрывается при шаге игрока с катушкой и откатывается через Undo`,
      );
    }
  }

  // 2. Непарный портал + шаг игрока без катушки (налегке) + Undo
  {
    const lvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      spoolStands: [{ x: 0, y: 0 }],
      exitPos: { x: 3, y: 1 },
    });
    let st = createGameStateFromLevel(lvl);
    st = toggleSpool(st);
    st = placePortal(st, 'BLUE', { x: 1, y: 0 });
    const placedKey = stateKey(st);
    const afterMove = movePlayer(st, 'DOWN_RIGHT');
    const undone = undoGame(afterMove);

    check(
      !afterMove.hasSpool &&
        samePos(afterMove.playerPos, { x: 1, y: 0 }) &&
        afterMove.cableLength === 0 &&
        afterMove.portals.orange === null &&
        afterMove.portals.blue === null &&
        stateKey(undone) === placedKey,
      'непарный портал закрывается при шаге игрока без катушки и откатывается через Undo',
    );
  }

  // 3. Непарный портал + толкание деревянного ящика на клетку портала + Undo
  {
    const lvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 2, y: 0 },
      portalGunPos: { x: 2, y: 0 },
      spoolStands: [{ x: 2, y: 0 }],
      crates: [{ id: 'c1', pos: { x: 1, y: 1 } }],
      exitPos: { x: 3, y: 2 },
    });
    let st = createGameStateFromLevel(lvl);
    st = toggleSpool(st);
    st = placePortal(st, 'ORANGE', { x: 2, y: 1 });
    st = movePlayer(st, 'UP_LEFT');
    st = movePlayer(st, 'UP_LEFT');
    st = movePlayer(st, 'DOWN_LEFT');
    const beforePushKey = stateKey(st);
    const afterPush = movePlayer(st, 'DOWN_RIGHT');
    const undone = undoGame(afterPush);

    check(
      afterPush.lastEvent === 'PUSHED_CRATE' &&
        samePos(afterPush.crates[0].pos, { x: 2, y: 1 }) &&
        afterPush.portals.orange === null &&
        afterPush.portals.blue === null &&
        stateKey(undone) === beforePushKey,
      'непарный портал закрывается при сдвиге ящика на его клетку и откатывается через Undo',
    );
  }

  // 4. Непарный портал + заход патрулирующего монстра-бага + Undo
  {
    const lvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 0, y: 1 },
      portalGunPos: { x: 0, y: 1 },
      monsters: [{ id: 'm1', pos: { x: 2, y: 2 }, dir: 'UP_RIGHT' }],
      exitPos: { x: 3, y: 2 },
    });
    let st = createGameStateFromLevel(lvl);
    st = placePortal(st, 'ORANGE', { x: 2, y: 1 });
    const beforeBugStepKey = stateKey(st);
    const afterStep = movePlayer(st, 'UP_RIGHT');
    const undone = undoGame(afterStep);

    check(
      afterStep.status === 'PLAYING' &&
        samePos(afterStep.monsters[0].pos, { x: 2, y: 1 }) &&
        afterStep.monsters[0].dir === 'UP_RIGHT' &&
        afterStep.portals.orange === null &&
        afterStep.portals.blue === null &&
        stateKey(undone) === beforeBugStepKey,
      'непарный портал закрывается при заходе монстра-бага и откатывается через Undo',
    );
  }

  // 5. Парные порталы (игрок с катушкой + муфты, ящик, монстр-баг) + Undo
  {
    // 5a. Игрок с катушкой: телепортация + 2 муфты + 2 м кабеля
    const playerLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
    });
    let st = createGameStateFromLevel(playerLvl);
    st = placePortal(st, 'ORANGE', { x: 1, y: 0 });
    st = placePortal(st, 'BLUE', { x: 3, y: 0 });
    const beforeJumpKey = stateKey(st);
    const afterJump = movePlayer(st, 'DOWN_RIGHT');
    const undoneJump = undoGame(afterJump);

    check(
      afterJump.lastEvent === 'TELEPORTED_PLAYER' &&
        samePos(afterJump.playerPos, { x: 3, y: 0 }) &&
        afterJump.cableLength === 2 &&
        afterJump.cableJacks.length === 2 &&
        afterJump.portals.orange === null &&
        afterJump.portals.blue === null &&
        stateKey(undoneJump) === beforeJumpKey,
      'парные порталы телепортируют игрока с катушкой (+1 м, муфты) и откатываются через Undo',
    );

    // 5b. Ящик через парные порталы
    const crateLvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 2, y: 0 },
      portalGunPos: { x: 2, y: 0 },
      spoolStands: [{ x: 2, y: 0 }],
      crates: [{ id: 'c1', pos: { x: 1, y: 1 } }],
      exitPos: { x: 3, y: 2 },
    });
    let cSt = createGameStateFromLevel(crateLvl);
    cSt = toggleSpool(cSt);
    cSt = placePortal(cSt, 'ORANGE', { x: 2, y: 1 });
    cSt = placePortal(cSt, 'BLUE', { x: 3, y: 0 });
    cSt = movePlayer(cSt, 'UP_LEFT');
    cSt = movePlayer(cSt, 'UP_LEFT');
    cSt = movePlayer(cSt, 'DOWN_LEFT');
    const beforeCrateJumpKey = stateKey(cSt);
    const afterCrateJump = movePlayer(cSt, 'DOWN_RIGHT');
    const undoneCrateJump = undoGame(afterCrateJump);

    check(
      afterCrateJump.lastEvent === 'TELEPORTED_CRATE' &&
        samePos(afterCrateJump.crates[0].pos, { x: 3, y: 0 }) &&
        afterCrateJump.portals.orange === null &&
        afterCrateJump.portals.blue === null &&
        stateKey(undoneCrateJump) === beforeCrateJumpKey,
      'парные порталы телепортируют ящик и откатываются через Undo',
    );

    // 5c. Монстр-баг через парные порталы
    const bugLvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 0, y: 1 },
      portalGunPos: { x: 0, y: 1 },
      monsters: [{ id: 'm1', pos: { x: 2, y: 2 }, dir: 'UP_RIGHT' }],
      exitPos: { x: 3, y: 2 },
    });
    let bSt = createGameStateFromLevel(bugLvl);
    bSt = placePortal(bSt, 'ORANGE', { x: 2, y: 1 });
    bSt = placePortal(bSt, 'BLUE', { x: 0, y: 0 });
    const beforeBugJumpKey = stateKey(bSt);
    const afterBugJump = movePlayer(bSt, 'DOWN_LEFT');
    const undoneBugJump = undoGame(afterBugJump);

    check(
      afterBugJump.status === 'PLAYING' &&
        samePos(afterBugJump.monsters[0].pos, { x: 0, y: 0 }) &&
        afterBugJump.portals.orange === null &&
        afterBugJump.portals.blue === null &&
        stateKey(undoneBugJump) === beforeBugJumpKey,
      'парные порталы телепортируют монстра-бага и откатываются через Undo',
    );
  }

  // 6. Траектория багов: разворот на 180°, перекусывание кабеля и муфт, MONSTER_CAUGHT + Undo
  {
    // 6a. Разворот на 180° перед стеной и последующий шаг в противоположную сторону
    const bounceLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 0 },
      walls: [{ x: 2, y: 1 }],
      monsters: [{ id: 'm1', pos: { x: 1, y: 1 }, dir: 'DOWN_RIGHT' }],
    });
    const b0 = createGameStateFromLevel(bounceLvl);
    const b1 = movePlayer(b0, 'DOWN_RIGHT');
    const b2 = movePlayer(b1, 'DOWN_RIGHT');
    check(
      b1.status === 'PLAYING' &&
        samePos(b1.monsters[0].pos, { x: 1, y: 1 }) &&
        b1.monsters[0].dir === 'UP_LEFT' &&
        samePos(b2.monsters[0].pos, { x: 0, y: 1 }) &&
        b2.monsters[0].dir === 'UP_LEFT' &&
        stateKey(undoGame(undoGame(b2))) === stateKey(b0),
      'баг разворачивается на 180° перед препятствием и продолжает патруль (Undo обратим)',
    );

    // 6b. Перекусывание наземного кабеля -> DEFEAT / CABLE_CUT -> Undo
    const cutLvl = buildRectTestLevel(3, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 0 },
      monsters: [{ id: 'm1', pos: { x: 0, y: 1 }, dir: 'UP_RIGHT' }],
    });
    const c0 = createGameStateFromLevel(cutLvl);
    const c1 = movePlayer(c0, 'DOWN_RIGHT');
    const cUndone = undoGame(c1);
    check(
      c1.status === 'DEFEAT' &&
        c1.defeatReason === 'CABLE_CUT' &&
        cUndone.status === 'PLAYING' &&
        cUndone.defeatReason === null &&
        stateKey(cUndone) === stateKey(c0),
      'баг перекусывает наземный кабель (DEFEAT/CABLE_CUT) с чистым возвратом через Undo',
    );

    // 6c. Перехват игрока -> DEFEAT / MONSTER_CAUGHT -> Undo
    const catchLvl = buildRectTestLevel(3, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 0 },
      monsters: [{ id: 'm1', pos: { x: 1, y: 1 }, dir: 'UP_RIGHT' }],
    });
    const m0 = createGameStateFromLevel(catchLvl);
    const m1 = movePlayer(m0, 'DOWN_RIGHT');
    const mUndone = undoGame(m1);
    check(
      m1.status === 'DEFEAT' &&
        m1.defeatReason === 'MONSTER_CAUGHT' &&
        mUndone.status === 'PLAYING' &&
        mUndone.defeatReason === null &&
        stateKey(mUndone) === stateKey(m0),
      'перехват игрока багом (DEFEAT/MONSTER_CAUGHT) чисто откатывается через Undo',
    );

    // 6d. Перекусывание кабельной муфты (cableJacks) багом -> DEFEAT / CABLE_CUT -> Undo
    const jackCutLvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      exitPos: { x: 3, y: 2 },
      monsters: [{ id: 'm1', pos: { x: 1, y: 2 }, dir: 'UP_RIGHT' }],
    });
    let jSt = createGameStateFromLevel(jackCutLvl);
    jSt = placePortal(jSt, 'ORANGE', { x: 1, y: 0 });
    jSt = placePortal(jSt, 'BLUE', { x: 2, y: 0 });
    jSt = movePlayer(jSt, 'DOWN_RIGHT'); // игрок прыгает на (2,0), муфты на (1,0) и (2,0), баг идёт на (1,1)
    const beforeJackCutKey = stateKey(jSt);
    const afterJackCut = movePlayer(jSt, 'DOWN_RIGHT'); // баг наступает на муфту (1,0)
    const undoneJackCut = undoGame(afterJackCut);
    check(
      jSt.status === 'PLAYING' &&
        afterJackCut.status === 'DEFEAT' &&
        afterJackCut.defeatReason === 'CABLE_CUT' &&
        undoneJackCut.status === 'PLAYING' &&
        undoneJackCut.defeatReason === null &&
        stateKey(undoneJackCut) === beforeJackCutKey,
      'баг перекусывает кабельную муфту (cableJacks -> DEFEAT/CABLE_CUT) с чистым Undo',
    );
  }

  // 7. Свободный сброс катушки без стойки, перешагивание кабеля налегке, совместимость со старыми кодами (ss) + Undo
  {
    const freeDropLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
      spoolStands: [],
    });
    let st = createGameStateFromLevel(freeDropLvl);
    st = movePlayer(st, 'DOWN_RIGHT'); // (0,0) -> (1,0), кабель 1 м
    const beforeDropKey = stateKey(st);
    const dropped = toggleSpool(st);
    const walkedOverCable = movePlayer(dropped, 'UP_LEFT'); // (1,0) -> (0,0) поверх кабеля налегке
    const returned = movePlayer(walkedOverCable, 'DOWN_RIGHT'); // обратно на (1,0)
    const picked = toggleSpool(returned);
    const undoneToBeforeDrop = undoGame(undoGame(undoGame(undoGame(picked))));

    check(
      !dropped.hasSpool &&
        samePos(dropped.spoolPos, { x: 1, y: 0 }) &&
        samePos(walkedOverCable.playerPos, { x: 0, y: 0 }) &&
        walkedOverCable.cableLength === 1 &&
        picked.hasSpool &&
        picked.spoolPos === null &&
        stateKey(undoneToBeforeDrop) === beforeDropKey,
      'катушка свободно сбрасывается и подбирается на обычной плитке без стойки (Undo обратим)',
    );

    // Старый код с полем `ss` (устаревшие стойки) декодируется безопасно и не блокирует ящик и порталы
    const legacyCode = encodeLevel(
      buildRectTestLevel(4, 2, {
        playerStart: { x: 0, y: 0 },
        exitPos: { x: 3, y: 1 },
        portalGunPos: { x: 0, y: 1 },
        crates: [{ id: 'leg-c1', pos: { x: 1, y: 0 } }],
        spoolStands: [
          { x: 2, y: 0 },
          { x: 2, y: 1 },
        ],
      }),
      'Legacy',
    );
    const legacyDecoded = decodeLevel(legacyCode);
    const legStart = createGameStateFromLevel(legacyDecoded.data);
    // Ящик свободно задвигается на клетку устаревшей стойки (2,0)
    const legPushed = movePlayer(legStart, 'DOWN_RIGHT');
    // Портал свободно ставится на клетку устаревшей стойки (2,1)
    const legPickedGun = movePlayer(legStart, 'DOWN_LEFT');
    const legPortal = placePortal(legPickedGun, 'ORANGE', { x: 2, y: 1 });
    check(
      legacyDecoded.data.spoolStands.length === 2 &&
        samePos(legPushed.crates[0].pos, { x: 2, y: 0 }) &&
        samePos(legPortal.portals.orange, { x: 2, y: 1 }),
      'устаревшие коды со стойками (`ss`) декодируются без падений и не блокируют ящики и порталы',
    );
  }

  // 8. Проход ящика сквозь клетку с репитером (без ложной активации) + запрет на кабель и катушку + Undo
  {
    const crateRepLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
      crates: [{ id: 'c1', pos: { x: 1, y: 0 } }],
      repeaters: [{ x: 2, y: 0 }],
    });
    const r0 = createGameStateFromLevel(crateRepLvl);
    // Шаг 1: толкаем ящик с (1,0) на репитер (2,0) — репитер остаётся НЕ подключён
    const r1 = movePlayer(r0, 'DOWN_RIGHT');
    // Шаг 2: толкаем ящик дальше с репитера (2,0) на (3,0), игрок с катушкой встаёт на (2,0) — репитер подключается
    const r2 = movePlayer(r1, 'DOWN_RIGHT');
    const rUndone1 = undoGame(r2);
    const rUndone0 = undoGame(rUndone1);

    check(
      r1.lastEvent === 'PUSHED_CRATE' &&
        samePos(r1.crates[0].pos, { x: 2, y: 0 }) &&
        !r1.repeaters[0].isConnected &&
        r2.lastEvent === 'PUSHED_CRATE' &&
        samePos(r2.crates[0].pos, { x: 3, y: 0 }) &&
        samePos(r2.playerPos, { x: 2, y: 0 }) &&
        r2.repeaters[0].isConnected &&
        !rUndone1.repeaters[0].isConnected &&
        samePos(rUndone1.crates[0].pos, { x: 2, y: 0 }) &&
        stateKey(rUndone0) === stateKey(r0),
      'ящик проходит сквозь репитер без ложного подключения; игрок с катушкой запитывает его; Undo обратим',
    );

    // Запрет толкать ящик на проложенный кабель и на сброшенную катушку сохраняется
    const blockCrateLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 3, y: 0 },
      exitPos: { x: 3, y: 1 },
      crates: [{ id: 'c1', pos: { x: 1, y: 0 } }],
    });
    let bSt = createGameStateFromLevel(blockCrateLvl);
    bSt = movePlayer(bSt, 'UP_LEFT'); // (3,0) -> (2,0), кабель на (3,0)-(2,0)
    bSt = toggleSpool(bSt); // сбрасываем катушку на (2,0)
    bSt = movePlayer(bSt, 'DOWN_LEFT'); // (2,1)
    bSt = movePlayer(bSt, 'UP_LEFT'); // (1,1)
    bSt = movePlayer(bSt, 'UP_LEFT'); // (0,1)
    bSt = movePlayer(bSt, 'UP_RIGHT'); // (0,0) — слева от ящика (1,0), справа от ящика (2,0) с кабелем и катушкой
    const blockedPush = movePlayer(bSt, 'DOWN_RIGHT');
    check(
      blockedPush === bSt && samePos(blockedPush.crates[0].pos, { x: 1, y: 0 }),
      'инвариант сохранён: ящик нельзя толкнуть на кабель или сброшенную катушку',
    );

    // Кодек сохраняет стартовый ящик поверх репитера без потери репитера
    const startOverlapLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
      crates: [{ id: 'c1', pos: { x: 2, y: 0 } }],
      repeaters: [{ x: 2, y: 0 }],
    });
    const overlapDecoded = decodeLevel(encodeLevel(startOverlapLvl, 'Overlap'));
    check(
      overlapDecoded.data.crates.length === 1 &&
        overlapDecoded.data.repeaters.length === 1 &&
        samePos(overlapDecoded.data.crates[0].pos, { x: 2, y: 0 }) &&
        samePos(overlapDecoded.data.repeaters[0], { x: 2, y: 0 }),
      'encodeLevel -> decodeLevel сохраняет ящик поверх репитера без потерь',
    );
  }

  // 9. Сетка до 20×20: MAX_GRID_SIZE, ресайз, авторасширение, обрезка и круговой кодек
  {
    const base = createBlankLevel(19, 19);
    const expanded = applyEditorTileTapWithShift(base, 'TILE', { x: 18, y: 18 });
    const capped = applyEditorTileTapWithShift(expanded.level, 'TILE', { x: 19, y: 19 });
    const resized20 = resizeLevelGrid(createBlankLevel(6, 6), 25, 25);

    const sparse20 = buildRectTestLevel(20, 20, {
      tiles: [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
        { x: 3, y: 3 },
      ],
      edges: [
        makeEdgeKey({ x: 2, y: 2 }, { x: 3, y: 2 }),
        makeEdgeKey({ x: 3, y: 2 }, { x: 3, y: 3 }),
      ],
      playerStart: { x: 2, y: 2 },
      exitPos: { x: 3, y: 3 },
    });
    const croppedSparse = cropLevelToUsedBounds(sparse20);

    const dense20 = buildRectTestLevel(20, 20, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 19, y: 19 },
      repeaters: [
        { x: 5, y: 5 },
        { x: 14, y: 14 },
      ],
      crates: [{ id: 'c20', pos: { x: 10, y: 10 } }],
    });
    const denseDecoded = decodeLevel(encodeLevel(dense20, 'Dense 20x20'));

    check(
      MAX_GRID_SIZE === 20 &&
        expanded.level.width === 20 &&
        expanded.level.height === 20 &&
        capped.level.width === 20 &&
        capped.level.height === 20 &&
        resized20.width === 20 &&
        resized20.height === 20 &&
        croppedSparse.width === 2 &&
        croppedSparse.height === 2 &&
        denseDecoded.data.width === 20 &&
        denseDecoded.data.height === 20 &&
        denseDecoded.data.tiles.length === 400 &&
        denseDecoded.data.edges.length === 760,
      'сетка 20×20: авторасширение, зажим MAX_GRID_SIZE=20, обрезка границ и кодек 400 плиток / 760 рёбер OK',
    );
  }

  // 19) Общая нормализация и безопасная обрезка с запасом +1 (computeSafeMinGridBounds, normalizeLevelWithExpansionMargin, resizeLevelGridSafe)
  {
    const offsetLevel = createBlankLevel(10, 10);
    const sample: LevelData = {
      ...offsetLevel,
      tiles: [
        { x: 3, y: 2 },
        { x: 4, y: 2 },
        { x: 5, y: 2 },
        { x: 5, y: 3 },
        { x: 6, y: 3 },
      ],
      edges: [
        makeEdgeKey({ x: 3, y: 2 }, { x: 4, y: 2 }),
        makeEdgeKey({ x: 4, y: 2 }, { x: 5, y: 2 }),
        makeEdgeKey({ x: 5, y: 2 }, { x: 5, y: 3 }),
        makeEdgeKey({ x: 5, y: 3 }, { x: 6, y: 3 }),
      ],
      barriers: [
        { key: makeEdgeKey({ x: 5, y: 2 }, { x: 5, y: 3 }), channel: 'A' },
      ],
      playerStart: { x: 3, y: 2 },
      exitPos: { x: 6, y: 3 },
      pressurePlates: [{ pos: { x: 4, y: 2 }, channel: 'A' }],
      repeaters: [{ x: 5, y: 2 }],
    };

    // Занято 4×2 (x: 3..6, y: 2..3), сверху/слева есть отступ -> safeMin = 4+1+1=6, 2+1+1=4
    const safeMin = computeSafeMinGridBounds(sample);
    const normalized = normalizeLevelWithExpansionMargin(sample);
    const normalizedAgain = normalizeLevelWithExpansionMargin(normalized);
    const normBounds = computeUsedLevelBounds(normalized);
    const safeShrunk = resizeLevelGridSafe(sample, 4, 4, { allowCrop: false });
    const safeShrunkBounds = computeUsedLevelBounds(safeShrunk);
    const forceCropped = resizeLevelGridSafe(sample, 4, 4, { allowCrop: true });
    const roundtrip = decodeLevel(encodeLevel(normalized));

    check(
      safeMin.minCols === 6 &&
        safeMin.minRows === 4 &&
        normalized.width === 6 &&
        normalized.height === 4 &&
        normBounds !== null &&
        normBounds.minX === 1 &&
        normBounds.maxX === 4 &&
        normBounds.minY === 1 &&
        normBounds.maxY === 2 &&
        normalizedAgain.width === normalized.width &&
        normalizedAgain.height === normalized.height &&
        samePos(normalized.playerStart, { x: 1, y: 1 }) &&
        samePos(normalized.exitPos, { x: 4, y: 2 }) &&
        normalized.barriers.length === 1 &&
        normalized.barriers[0].key === makeEdgeKey({ x: 3, y: 1 }, { x: 3, y: 2 }) &&
        safeShrunk.width === 6 &&
        safeShrunk.height === 4 &&
        safeShrunkBounds !== null &&
        safeShrunkBounds.maxX <= safeShrunk.width - 2 &&
        safeShrunkBounds.maxY <= safeShrunk.height - 2 &&
        forceCropped.width === 4 &&
        forceCropped.height === 4 &&
        roundtrip.data.width === 6 &&
        roundtrip.data.height === 4 &&
        roundtrip.data.tiles.length === 5,
      'общая нормализация и безопасная обрезка (+1 на всех краях, сдвиг координат, идемпотентность и кодек OK)',
    );
  }

  // 20) Пошаговый ресайз с центрированием (6 -> 7 -> 8 -> 9 -> 10 -> 9 -> 8 -> 7 -> 6) и allowCrop
  {
    const base6 = createBlankLevel(6, 6);
    const build4x4Tiles: GridPos[] = [];
    for (let y = 1; y <= 4; y += 1) {
      for (let x = 1; x <= 4; x += 1) {
        build4x4Tiles.push({ x, y });
      }
    }
    let cur: LevelData = {
      ...base6,
      tiles: build4x4Tiles,
      edges: [
        makeEdgeKey({ x: 1, y: 1 }, { x: 2, y: 1 }),
        makeEdgeKey({ x: 4, y: 3 }, { x: 4, y: 4 }),
      ],
      barriers: [
        { key: makeEdgeKey({ x: 1, y: 1 }, { x: 2, y: 1 }), channel: 'B' },
      ],
      playerStart: { x: 1, y: 1 },
      exitPos: { x: 4, y: 4 },
    };

    const getMargins = (lvl: LevelData) => {
      const b = computeUsedLevelBounds(lvl);
      if (!b) return null;
      return {
        left: b.minX,
        right: lvl.width - 1 - b.maxX,
        top: b.minY,
        bottom: lvl.height - 1 - b.maxY,
        cols: b.cols,
        rows: b.rows,
      };
    };

    let expandOk = true;
    for (const nextSize of [7, 8, 9, 10]) {
      cur = resizeLevelGridSafe(cur, nextSize, nextSize, { allowCrop: false });
      const m = getMargins(cur);
      if (
        !m ||
        cur.width !== nextSize ||
        cur.height !== nextSize ||
        m.cols !== 4 ||
        m.rows !== 4 ||
        Math.abs(m.left - m.right) > 1 ||
        Math.abs(m.top - m.bottom) > 1
      ) {
        expandOk = false;
      }
      if ((nextSize === 8 || nextSize === 10) && m) {
        if (m.left !== m.right || m.top !== m.bottom) {
          expandOk = false;
        }
      }
    }

    let shrinkSafeOk = true;
    for (const nextSize of [9, 8, 7, 6]) {
      cur = resizeLevelGridSafe(cur, nextSize, nextSize, { allowCrop: false });
      const m = getMargins(cur);
      if (
        !m ||
        cur.width !== nextSize ||
        cur.height !== nextSize ||
        m.cols !== 4 ||
        m.rows !== 4 ||
        m.left < 1 ||
        m.right < 1 ||
        m.top < 1 ||
        m.bottom < 1 ||
        Math.abs(m.left - m.right) > 1 ||
        Math.abs(m.top - m.bottom) > 1
      ) {
        shrinkSafeOk = false;
      }
    }

    // Попытка сжать ниже безопасного минимума (6 -> 5 -> 4) при allowCrop: false должна остановиться на 6×6
    const blockedAt5 = resizeLevelGridSafe(cur, 5, 5, { allowCrop: false });
    const blockedAt4 = resizeLevelGridSafe(cur, 4, 4, { allowCrop: false });
    const blockedMargins = getMargins(blockedAt4);
    const stopOk =
      blockedAt5.width === 6 &&
      blockedAt5.height === 6 &&
      blockedAt4.width === 6 &&
      blockedAt4.height === 6 &&
      blockedMargins !== null &&
      blockedMargins.left === 1 &&
      blockedMargins.right === 1 &&
      blockedMargins.top === 1 &&
      blockedMargins.bottom === 1;

    // При allowCrop: true допускается обрезка вплоть до 4×4 с пересчётом координат и барьеров
    const cropped5 = resizeLevelGridSafe(cur, 5, 5, { allowCrop: true });
    const cropped4 = resizeLevelGridSafe(cropped5, 4, 4, { allowCrop: true });
    const cropped4Margins = getMargins(cropped4);
    const cropOk =
      cropped5.width === 5 &&
      cropped5.height === 5 &&
      cropped4.width === 4 &&
      cropped4.height === 4 &&
      cropped4.tiles.length === 16 &&
      cropped4Margins !== null &&
      cropped4Margins.left === 0 &&
      cropped4Margins.right === 0 &&
      cropped4Margins.top === 0 &&
      cropped4Margins.bottom === 0 &&
      samePos(cropped4.playerStart, { x: 0, y: 0 }) &&
      samePos(cropped4.exitPos, { x: 3, y: 3 }) &&
      cropped4.barriers.length === 1 &&
      cropped4.barriers[0].key === makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 });

    // Проверка фактического отсечения при allowCrop: true для постройки 5×5 -> 4×4
    const wide5Tiles: GridPos[] = [];
    for (let y = 1; y <= 5; y += 1) {
      for (let x = 1; x <= 5; x += 1) {
        wide5Tiles.push({ x, y });
      }
    }
    const wide7: LevelData = {
      ...createBlankLevel(7, 7),
      tiles: wide5Tiles,
      playerStart: { x: 1, y: 1 },
      exitPos: { x: 4, y: 4 },
    };
    const cutTo4 = resizeLevelGridSafe(wide7, 4, 4, { allowCrop: true });
    const cutTo4Bounds = computeUsedLevelBounds(cutTo4);
    const hardCropOk =
      cutTo4.width === 4 &&
      cutTo4.height === 4 &&
      cutTo4.tiles.length === 16 &&
      cutTo4Bounds !== null &&
      cutTo4Bounds.minX === 0 &&
      cutTo4Bounds.maxX === 3 &&
      cutTo4Bounds.minY === 0 &&
      cutTo4Bounds.maxY === 3 &&
      samePos(cutTo4.playerStart, { x: 0, y: 0 }) &&
      samePos(cutTo4.exitPos, { x: 3, y: 3 });

    check(
      expandOk && shrinkSafeOk && stopOk && cropOk && hardCropOk,
      'пошаговый ресайз 6→7→8→9→10→9→8→7→6: центрирование (|Δ|≤1, равенство на 8 и 10), буфер ≥1 на всех краях и allowCrop OK',
    );
  }

  return okAll;
}

/**
 * Замеряет реальный объём данных уровней 20×20 (длина кода `CABLIVERY:...`, размер UTF-8 JSON
 * и оценка веса строки в PostgreSQL / Supabase `public.community_levels`) для пустой/разреженной,
 * средней и плотной застройки до и после `cropLevelToUsedBounds`.
 */
export function runGrid20StorageBenchmark(): void {
  const sampleUuid = '550e8400-e29b-41d4-a716-446655440000';
  const buildFromTileSet = (
    tileCoords: [number, number][],
    overrides: Partial<LevelData> = {},
  ): LevelData => {
    const set = new Set(tileCoords.map(([x, y]) => `${x},${y}`));
    const tiles: GridPos[] = tileCoords.map(([x, y]) => ({ x, y }));
    const edges: EdgeKey[] = [];
    for (const [x, y] of tileCoords) {
      if (set.has(`${x + 1},${y}`)) {
        edges.push(makeEdgeKey({ x, y }, { x: x + 1, y }));
      }
      if (set.has(`${x},${y + 1}`)) {
        edges.push(makeEdgeKey({ x, y }, { x, y: y + 1 }));
      }
    }
    return {
      width: 20,
      height: 20,
      tiles,
      edges,
      barriers: [],
      playerStart: tiles[0] ?? null,
      exitPos: tiles[tiles.length - 1] ?? null,
      exitChannel: null,
      portalGunPos: null,
      crates: [],
      walls: [],
      monsters: [],
      repeaters: [],
      spoolStands: [],
      pressurePlates: [],
      maxCableLength: null,
      hardcoreMode: false,
      ...overrides,
    };
  };

  // 1. Пустая/минимальная на холсте 20×20 (4 плитки в углу, с пустым полем вокруг)
  const minimalRaw = buildFromTileSet(
    [
      [8, 8],
      [9, 8],
      [8, 9],
      [9, 9],
    ],
    { playerStart: { x: 8, y: 8 }, exitPos: { x: 9, y: 9 } },
  );

  // 2. Разреженная 20×20 (периметр + коридор по диагонали = ~56 плиток на полный габарит 20×20)
  const sparseCoords: [number, number][] = [];
  for (let i = 0; i < 20; i += 1) sparseCoords.push([i, 0]);
  for (let j = 1; j < 20; j += 1) sparseCoords.push([19, j]);
  for (let i = 1; i < 19; i += 2) sparseCoords.push([i, i]);
  const sparseRaw = buildFromTileSet(sparseCoords, {
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 19, y: 19 },
    repeaters: [
      { x: 10, y: 0 },
      { x: 19, y: 10 },
    ],
    crates: [{ id: 's1', pos: { x: 5, y: 0 } }],
    portalGunPos: { x: 1, y: 0 },
    monsters: [{ id: 'sm1', pos: { x: 19, y: 5 }, dir: 'DOWN_LEFT' }],
  });

  // 3. Средняя 20×20 (сетка комнат и коридоров ~180 плиток)
  const mediumSet = new Set<string>();
  const mediumCoords: [number, number][] = [];
  const addMed = (x: number, y: number) => {
    const k = `${x},${y}`;
    if (!mediumSet.has(k)) {
      mediumSet.add(k);
      mediumCoords.push([x, y]);
    }
  };
  for (let y = 0; y < 20; y += 1) {
    for (let x = 0; x < 20; x += 1) {
      if (y % 4 === 0 || x % 5 === 0 || (x < 6 && y < 6) || (x > 13 && y > 13)) {
        addMed(x, y);
      }
    }
  }
  const mediumRaw = buildFromTileSet(mediumCoords, {
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 19, y: 19 },
    exitChannel: 'A',
    portalGunPos: { x: 2, y: 0 },
    barriers: [
      { key: makeEdgeKey({ x: 5, y: 0 }, { x: 6, y: 0 }), channel: 'A' },
      { key: makeEdgeKey({ x: 10, y: 4 }, { x: 11, y: 4 }), channel: 'B' },
      { key: makeEdgeKey({ x: 15, y: 12 }, { x: 16, y: 12 }), channel: 'C' },
      { key: makeEdgeKey({ x: 18, y: 19 }, { x: 19, y: 19 }), channel: 'A' },
    ],
    walls: [
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
      { x: 16, y: 16 },
      { x: 17, y: 16 },
      { x: 16, y: 17 },
    ],
    crates: [
      { id: 'mc1', pos: { x: 1, y: 4 } },
      { id: 'mc2', pos: { x: 5, y: 8 } },
      { id: 'mc3', pos: { x: 10, y: 12 } },
      { id: 'mc4', pos: { x: 15, y: 16 } },
    ],
    repeaters: [
      { x: 5, y: 0 },
      { x: 0, y: 12 },
      { x: 15, y: 4 },
      { x: 15, y: 19 },
    ],
    pressurePlates: [
      { pos: { x: 4, y: 4 }, channel: 'A' },
      { pos: { x: 10, y: 8 }, channel: 'B' },
      { pos: { x: 15, y: 8 }, channel: 'C' },
      { pos: { x: 18, y: 15 }, channel: 'A' },
    ],
    monsters: [
      { id: 'mm1', pos: { x: 10, y: 0 }, dir: 'DOWN_RIGHT' },
      { id: 'mm2', pos: { x: 5, y: 16 }, dir: 'UP_RIGHT' },
      { id: 'mm3', pos: { x: 19, y: 8 }, dir: 'DOWN_LEFT' },
    ],
    maxCableLength: 64,
    hardcoreMode: true,
  });

  // 4. Плотная 20×20 (все 400 плиток, все 760 рёбер, насыщена стенами/барьерами/объектами)
  const denseWalls: GridPos[] = [];
  for (let i = 2; i < 18; i += 2) {
    denseWalls.push({ x: i, y: 3 }, { x: i, y: 9 }, { x: i, y: 15 });
  }
  const denseRaw = buildRectTestLevel(20, 20, {
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 19, y: 19 },
    exitChannel: 'C',
    portalGunPos: { x: 1, y: 0 },
    walls: denseWalls,
    barriers: [
      { key: makeEdgeKey({ x: 4, y: 0 }, { x: 5, y: 0 }), channel: 'A' },
      { key: makeEdgeKey({ x: 9, y: 0 }, { x: 10, y: 0 }), channel: 'B' },
      { key: makeEdgeKey({ x: 14, y: 0 }, { x: 15, y: 0 }), channel: 'C' },
      { key: makeEdgeKey({ x: 4, y: 6 }, { x: 5, y: 6 }), channel: 'A' },
      { key: makeEdgeKey({ x: 9, y: 6 }, { x: 10, y: 6 }), channel: 'B' },
      { key: makeEdgeKey({ x: 14, y: 6 }, { x: 15, y: 6 }), channel: 'C' },
      { key: makeEdgeKey({ x: 4, y: 12 }, { x: 5, y: 12 }), channel: 'A' },
      { key: makeEdgeKey({ x: 9, y: 12 }, { x: 10, y: 12 }), channel: 'B' },
      { key: makeEdgeKey({ x: 14, y: 12 }, { x: 15, y: 12 }), channel: 'C' },
      { key: makeEdgeKey({ x: 18, y: 19 }, { x: 19, y: 19 }), channel: 'C' },
    ],
    crates: Array.from({ length: 10 }, (_, i) => ({
      id: `dc${i}`,
      pos: { x: 1 + i, y: 5 },
    })),
    repeaters: Array.from({ length: 10 }, (_, i) => ({
      x: 1 + i,
      y: 11,
    })),
    pressurePlates: [
      { pos: { x: 1, y: 1 }, channel: 'A' },
      { pos: { x: 5, y: 1 }, channel: 'A' },
      { pos: { x: 9, y: 1 }, channel: 'B' },
      { pos: { x: 13, y: 1 }, channel: 'B' },
      { pos: { x: 1, y: 17 }, channel: 'C' },
      { pos: { x: 5, y: 17 }, channel: 'C' },
      { pos: { x: 9, y: 17 }, channel: 'A' },
      { pos: { x: 13, y: 17 }, channel: 'B' },
    ],
    monsters: [
      { id: 'dm1', pos: { x: 3, y: 7 }, dir: 'DOWN_RIGHT' },
      { id: 'dm2', pos: { x: 7, y: 7 }, dir: 'UP_LEFT' },
      { id: 'dm3', pos: { x: 11, y: 7 }, dir: 'DOWN_RIGHT' },
      { id: 'dm4', pos: { x: 3, y: 13 }, dir: 'UP_RIGHT' },
      { id: 'dm5', pos: { x: 11, y: 13 }, dir: 'DOWN_LEFT' },
      { id: 'dm6', pos: { x: 17, y: 17 }, dir: 'UP_LEFT' },
    ],
    maxCableLength: 180,
    hardcoreMode: true,
  });

  const cases: { readonly name: string; readonly level: LevelData }[] = [
    { name: 'Пустая/минимальная 20×20 (4 плитки)', level: minimalRaw },
    { name: 'Разреженная 20×20 (~48 плиток)', level: sparseRaw },
    { name: 'Средняя 20×20 (~179 плиток)', level: mediumRaw },
    { name: 'Плотная 20×20 (400 плиток, 760 рёбер)', level: denseRaw },
  ];

  const utf8ByteLength = (str: string): number => {
    let bytes = 0;
    for (let i = 0; i < str.length; i += 1) {
      const code = str.charCodeAt(i);
      if (code <= 0x7f) bytes += 1;
      else if (code <= 0x7ff) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff) {
        bytes += 4;
        i += 1;
      } else bytes += 3;
    }
    return bytes;
  };

  console.log('\n=== Замер объёма уровней 20×20 (CABLIVERY:... / БД / AsyncStorage) ===');
  for (const c of cases) {
    const rawCode = encodeLevel(c.level, sampleUuid);
    const cropped = cropLevelToUsedBounds(c.level);
    const croppedCode = encodeLevel(cropped, sampleUuid);
    const rawJsonBytes = utf8ByteLength(
      decodeBase64ToUtf8(rawCode.slice('CABLIVERY:'.length)),
    );
    const croppedJsonBytes = utf8ByteLength(
      decodeBase64ToUtf8(croppedCode.slice('CABLIVERY:'.length)),
    );
    const rawLevelJsonBytes = utf8ByteLength(JSON.stringify(c.level));
    // Оценка строки в PostgreSQL (tuple header 24B + id 16B + title 37B + ints/timestamps ~32B + level_code)
    const pgRowEstimateBytes = 109 + utf8ByteLength(croppedCode);

    console.log(
      [
        `• ${c.name}`,
        `  tiles=${c.level.tiles.length}, edges=${c.level.edges.length}, cropped=${cropped.width}×${cropped.height}`,
        `  до обрезки:  CABLIVERY=${rawCode.length} симв. (compact JSON=${rawJsonBytes} Б, raw LevelData JSON=${rawLevelJsonBytes} Б)`,
        `  после обр.:  CABLIVERY=${croppedCode.length} симв. (compact JSON=${croppedJsonBytes} Б, оценка строки Postgres≈${pgRowEstimateBytes} Б / ${(pgRowEstimateBytes / 1024).toFixed(2)} КБ)`,
      ].join('\n'),
    );
  }
}

function main(): void {
  const arg = process.argv[2];
  let allPassed = true;

  if (arg === '--benchmark-20x20') {
    runGrid20StorageBenchmark();
    return;
  }

  if (arg && arg !== '--existing-campaign' && arg.includes('CABLIVERY:')) {
    allPassed = verifyRawCodecString(arg);
  } else {
    if (!verifyEngineMechanicsAndUndo()) {
      allPassed = false;
    }
    if (CAMPAIGN_LEVELS.length !== EXPECTED_CAMPAIGN_COUNT) {
      console.log(
        `✗ В CAMPAIGN_LEVELS ${CAMPAIGN_LEVELS.length} этапов, ожидалось ${EXPECTED_CAMPAIGN_COUNT}`,
      );
      allPassed = false;
    }
    CAMPAIGN_LEVELS.forEach((stage, index) => {
      if (!verifyCampaignStage(stage, index)) {
        allPassed = false;
      }
    });
  }

  console.log(
    allPassed
      ? `\nИтог: ВСЕ ${CAMPAIGN_LEVELS.length} ЭТАПОВ КАМПАНИИ И МОДУЛЬНЫЕ ПРОВЕРКИ ЯДРА ПРОЙДЕНЫ ✓`
      : '\nИтог: ЕСТЬ ОШИБКИ ✗',
  );
  if (!allPassed) process.exitCode = 1;
}

main();
