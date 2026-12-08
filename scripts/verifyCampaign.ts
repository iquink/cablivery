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
  areAllRepeatersConnected,
  createGameStateFromLevel,
  cropLevelToUsedBounds,
  decodeLevel,
  encodeLevel,
  isExitChannelSatisfied,
  movePlayer,
  placePortal,
  samePos,
  toggleSpool,
  undoGame,
  validateLevelForPlay,
} from '../src/core';
import {
  GameAction,
  GameState,
  GameStepEvent,
  LevelData,
} from '../src/types/game';
import { formatActions, replay, solveLevel, stateKey } from './levelSolver';

export interface LevelAblation {
  readonly name: string;
  readonly patch: (level: LevelData) => LevelData;
}

interface StageExpectation {
  readonly ablations?: readonly LevelAblation[];
  readonly requiredEvents?: readonly GameStepEvent[];
  readonly requiresSpoolDrop?: boolean;
  readonly requiresCableJacks?: boolean;
  readonly requiresSingleConnectedFloor?: boolean;
  readonly naiveRouteMustFail?: boolean;
  readonly bareWithoutCratesMustFail?: boolean;
  readonly bareWithoutMonstersMustCutCable?: boolean;
  readonly expectedCode?: string;
}

const COMPACT_STAGE_03_CODE =
  'CABLIVERY:eyJ2IjoxLCJuIjoiMDMgwrcgU3Bvb2wgU3RhbmQiLCJ3IjozLCJoIjozLCJ0IjpbWzEsMF0sWzIsMF0sWzAsMV0sWzEsMV0sWzIsMV0sWzEsMl1dLCJlIjpbIjEsMC0yLDAiLCIxLDAtMSwxIiwiMiwwLTIsMSIsIjAsMS0xLDEiLCIxLDEtMiwxIiwiMSwxLTEsMiJdLCJwIjpbMSwwXSwieCI6WzAsMV0sImMiOltbMSwxXV0sInIiOltbMiwxXV0sInNzIjpbWzIsMF1dfQ==';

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
    expectedCode: COMPACT_STAGE_03_CODE,
    ablations: [
      {
        name: 'без монтажной стойки (spoolStands = [])',
        patch: (lvl) => ({ ...lvl, spoolStands: [] }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    naiveRouteMustFail: true,
  },
  'campaign-04': {
    ablations: [
      {
        name: 'без монтажной стойки (spoolStands = [])',
        patch: (lvl) => ({ ...lvl, spoolStands: [] }),
      },
      {
        name: 'без нажимной плиты B (pressurePlates = [])',
        patch: (lvl) => ({ ...lvl, pressurePlates: [] }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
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
    ablations: [
      {
        name: 'без монтажной стойки (spoolStands = [])',
        patch: (lvl) => ({ ...lvl, spoolStands: [] }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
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

  console.log(`\n=== Этап ${stage.order} (${stage.id}) · ${stage.titleRu} / ${stage.titleEn} ===`);

  if (stage.id !== expectedId || stage.order !== expectedOrder) {
    fail(`нарушена нумерация этапа: id="${stage.id}" (ожидался "${expectedId}"), order=${stage.order}`);
  }
  if (!stage.titleRu.startsWith(`${padNum} · `) || !stage.titleEn.startsWith(`${padNum} · `)) {
    fail(`заголовки RU/EN должны начинаться с "${padNum} · "`);
  }

  const expectation = STAGE_EXPECTATIONS[stage.id] ?? {};
  const code = encodeLevel(stage.data, stage.titleEn);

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
    if (toggleCount < 2 || !trace.steppedOverOwnCableHandsFree) {
      fail('стойка катушки или перешагивание кабеля налегке не задействованы');
    } else {
      ok('стойка катушки и проход налегке поверх кабеля задействованы');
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

function main(): void {
  const arg = process.argv[2];
  let allPassed = true;

  if (arg && arg !== '--existing-campaign' && arg.includes('CABLIVERY:')) {
    allPassed = verifyRawCodecString(arg);
  } else {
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
      ? `\nИтог: ВСЕ ${CAMPAIGN_LEVELS.length} ЭТАПОВ КАМПАНИИ ПРОШЛИ ПРОВЕРКУ ✓`
      : '\nИтог: ЕСТЬ ОШИБКИ ✗',
  );
  if (!allPassed) process.exitCode = 1;
}

main();
