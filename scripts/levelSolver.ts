/**
 * Решатель уровней Cablivery поверх реального игрового ядра (`src/core`).
 *
 * Перебирает достижимые состояния в ширину (BFS), вызывая настоящие функции движка
 * (`movePlayer`, `toggleSpool`, `placePortal`, `getValidPortalTargets`).
 *
 * Инварианты соответствия движку:
 * - Ключ `stateKey` кодирует все динамические компоненты `GameSnapshot`, от которых зависят
 *   правила `rules.ts` и `turnEngine.ts`: позицию игрока, наличие/координату катушки на стойке,
 *   наличие/координату `Tunnel Gun` и активных порталов `ORANGE`/`BLUE`, длину кабеля (для сметы
 *   `Hardcore`), биты подключения репитеров, координаты ящиков, последовательный список багов
 *   (`pos + dir` в порядке их хода в Фазе 3), координаты муфт `cableJacks` и множество
 *   неориентированных сегментов `cablePath` (определяющее и запрет наступать на провод, и
 *   удержание барьеров открытыми через `hasCableAcrossEdge`).
 * - Состояние кнопок/каналов `A/B/C` и шлагбаумов однозначно вычисляется движком из `playerPos`,
 *   `crates`, `monsters` и `cablePath`, поэтому не теряется при дедупликации.
 * - Счётчик отмен `undosUsed` и политика `unlimitedUndos / maxUndos` не входят в `stateKey`:
 *   BFS перебирает строго прямые действия (`MOVE`, `TOGGLE_SPOOL`, `PLACE_PORTAL`) без `UNDO`,
 *   поэтому `undosUsed` всегда равен `0`, а сравнение `stateKey` после отката `undoGame` проверяет
 *   чистое восстановление игровой доски.
 * - Внутри цикла BFS переиспользуются статические объекты базовых команд, общий пустой массив
 *   `EMPTY_HISTORY` (чтобы `turnEngine` не копировал растущий стек `Undo`) и типизированные
 *   буферы сортировки чисел без лишних аллокаций в куче.
 */
import {
  GameAction,
  GameSnapshot,
  GameState,
  GridDirection,
  LevelData,
  PortalColor,
} from '../src/types/game';
import {
  ALL_DIRECTIONS,
  createGameStateFromLevel,
  getValidHackTargets,
  getValidPortalTargets,
  movePlayer,
  placePortal,
  pullCrate,
  pushCrate,
  stepInvisibilityActivation,
  toggleSpool,
  useHackRemote,
} from '../src/core';

export interface SolveOptions {
  /** Верхний предел числа уникальных живых узлов в очереди BFS (по умолчанию `200_000`). */
  readonly maxNodes?: number;
  /**
   * Если `true`, не завершает BFS после слоя кратчайшей победы, а обходит весь достижимый граф
   * для точного расчёта числа тупиковых состояний (`deadStates` / `reachableStates`).
   */
  readonly fullExplore?: boolean;
}

export interface SolveResult {
  readonly solvable: boolean;
  /** Кратчайшая победная последовательность действий (пустая, если решения нет). */
  readonly actions: readonly GameAction[];
  /** Сколько уникальных не-проигрышных состояний помещено в граф BFS. */
  readonly explored: number;
  /** Число тупиковых `PLAYING`-состояний (заполняется при `fullExplore: true` либо отсутствии победы). */
  readonly deadStates: number;
  /** Общее число исследованных `PLAYING`-состояний. */
  readonly reachableStates: number;
  /** `true`, если обход упёрся в `maxNodes` до исчерпания нужных слоёв. */
  readonly truncated: boolean;
  /** Число различных кратчайших победных последовательностей действий. */
  readonly shortestSolutions: number;
}

const STATIC_BASE_ACTIONS: readonly GameAction[] = Object.freeze([
  ...ALL_DIRECTIONS.map(
    (direction): GameAction => Object.freeze({ type: 'MOVE', direction }),
  ),
  ...ALL_DIRECTIONS.map(
    (direction): GameAction => Object.freeze({ type: 'PUSH_CRATE', direction }),
  ),
  ...ALL_DIRECTIONS.map(
    (direction): GameAction => Object.freeze({ type: 'PULL_CRATE', direction }),
  ),
  Object.freeze({ type: 'TOGGLE_SPOOL' } as const),
]);

const PORTAL_COLORS: readonly PortalColor[] = ['ORANGE', 'BLUE'];
const EMPTY_HISTORY: readonly GameSnapshot[] = Object.freeze([]);

const DIR_SHORT: Readonly<Record<GridDirection, string>> = {
  UP_LEFT: 'L',
  UP_RIGHT: 'U',
  DOWN_RIGHT: 'R',
  DOWN_LEFT: 'D',
};

// Переиспользуемые числовые буферы для сортировки координат без аллокации массивов на каждый узел.
let segScratch = new Int32Array(128);
let posScratch = new Int32Array(32);

function insertionSort(buf: Int32Array, len: number): void {
  for (let i = 1; i < len; i += 1) {
    const val = buf[i];
    let j = i - 1;
    while (j >= 0 && buf[j] > val) {
      buf[j + 1] = buf[j];
      j -= 1;
    }
    buf[j + 1] = val;
  }
}

function packPoint(x: number, y: number): number {
  return (x << 6) | y;
}

/** Формирует канонический строковый ключ состояния раунда с минимальным числом аллокаций. */
export function stateKey(s: GameState): string {
  let key = `${s.status[0]};${s.playerPos.x},${s.playerPos.y};${s.hasSpool ? 1 : 0};`;
  key += s.spoolPos ? `${s.spoolPos.x},${s.spoolPos.y};` : '-;';
  key += s.hasPortalGun ? '1;' : '0;';
  key += s.portalGunPos ? `${s.portalGunPos.x},${s.portalGunPos.y};` : '-;';
  if (s.hasHackRemote || s.hackRemotePos) {
    key += `hr:${s.hasHackRemote ? 1 : 0}:${s.hackRemotePos ? `${s.hackRemotePos.x},${s.hackRemotePos.y}` : '-'};`;
  }
  if (
    s.hasInvisibility ||
    s.invisibilityPos ||
    s.invisibilityState !== 'NONE' ||
    s.invisibilityTurnsLeft > 0
  ) {
    key += `inv:${s.hasInvisibility ? 1 : 0}:${s.invisibilityState[0]}${s.invisibilityTurnsLeft}:${s.invisibilityPos ? `${s.invisibilityPos.x},${s.invisibilityPos.y}` : '-'};`;
  }
  key += s.portals.orange ? `${s.portals.orange.x},${s.portals.orange.y};` : '-;';
  key += s.portals.blue ? `${s.portals.blue.x},${s.portals.blue.y};` : '-;';
  key += `${s.cableLength};`;

  // Репитеры стоят на фиксированных индексах уровня: достаточно битовой строки подключения.
  for (let i = 0; i < s.repeaters.length; i += 1) {
    key += s.repeaters[i].isConnected ? '1' : '0';
  }
  key += ';';

  // Ящики взаимозаменяемы по правилам `rules.ts` / `turnEngine.ts` — сортируем их координаты.
  const crateLen = s.crates.length;
  if (crateLen === 1) {
    const c = s.crates[0].pos;
    key += packPoint(c.x, c.y).toString(36);
  } else if (crateLen > 1) {
    if (crateLen > posScratch.length) posScratch = new Int32Array(crateLen * 2);
    for (let i = 0; i < crateLen; i += 1) {
      const c = s.crates[i].pos;
      posScratch[i] = packPoint(c.x, c.y);
    }
    insertionSort(posScratch, crateLen);
    for (let i = 0; i < crateLen; i += 1) {
      if (i > 0) key += ',';
      key += posScratch[i].toString(36);
    }
  }
  key += ';';

  // Монстры ходят строго по индексу `0..k-1`, поэтому порядок массива сохраняем без сортировки.
  for (let i = 0; i < s.monsters.length; i += 1) {
    const m = s.monsters[i];
    if (i > 0) key += ',';
    const kFlag =
      m.kind === 'HUNTER' ? 'H' : m.kind === 'SENTRY' ? 'S' : 'P';
    const stateFlag = m.isAlerted ? 'A' : m.isStalled ? 'S' : '';
    key += `${m.pos.x},${m.pos.y}${DIR_SHORT[m.dir]}${kFlag}${stateFlag}`;
    if (m.chaseTrail && m.chaseTrail.length > 0) {
      key += '[';
      for (let t = 0; t < m.chaseTrail.length; t += 1) {
        if (t > 0) key += '.';
        key += packPoint(m.chaseTrail[t].x, m.chaseTrail[t].y).toString(36);
      }
      key += ']';
    }
  }
  key += ';';

  // Муфты `cableJacks` блокируют установку порталов и вызывают `CABLE_CUT` при наезде бага.
  const jackLen = s.cableJacks.length;
  if (jackLen === 1) {
    const j = s.cableJacks[0];
    key += packPoint(j.x, j.y).toString(36);
  } else if (jackLen > 1) {
    if (jackLen > posScratch.length) posScratch = new Int32Array(jackLen * 2);
    for (let i = 0; i < jackLen; i += 1) {
      const j = s.cableJacks[i];
      posScratch[i] = packPoint(j.x, j.y);
    }
    insertionSort(posScratch, jackLen);
    for (let i = 0; i < jackLen; i += 1) {
      if (i > 0) key += ',';
      key += posScratch[i].toString(36);
    }
  }
  key += ';';

  // Неориентированные сегменты кабеля определяют и занятые клетки, и заблокированные от закрытия барьеры.
  const segLen = s.cablePath.length;
  if (segLen > 0) {
    if (segLen > segScratch.length) segScratch = new Int32Array(segLen * 2);
    for (let i = 0; i < segLen; i += 1) {
      const seg = s.cablePath[i];
      const p1 = packPoint(seg.from.x, seg.from.y);
      const p2 = packPoint(seg.to.x, seg.to.y);
      segScratch[i] = p1 <= p2 ? (p1 << 12) | p2 : (p2 << 12) | p1;
    }
    insertionSort(segScratch, segLen);
    for (let i = 0; i < segLen; i += 1) {
      if (i > 0) key += ',';
      key += segScratch[i].toString(36);
    }
  }

  return key;
}

function applyAction(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'MOVE':
      return movePlayer(state, action.direction);
    case 'PUSH_CRATE':
      return pushCrate(state, action.direction);
    case 'PULL_CRATE':
      return pullCrate(state, action.direction);
    case 'TOGGLE_SPOOL':
      return toggleSpool(state);
    case 'PLACE_PORTAL':
      return placePortal(state, action.color, action.target);
    case 'USE_HACK_REMOTE':
      return useHackRemote(state, action.target);
    case 'STEP_INVISIBILITY':
      return stepInvisibilityActivation(state);
    default:
      return state;
  }
}

function dropHistoryInPlace(state: GameState): GameState {
  (state as { history: readonly GameSnapshot[] }).history = EMPTY_HISTORY;
  return state;
}

export function solveLevel(
  level: LevelData,
  options: SolveOptions = {},
): SolveResult {
  const maxNodes = options.maxNodes ?? 200_000;
  const fullExplore = options.fullExplore ?? false;

  const root = dropHistoryInPlace(createGameStateFromLevel(level));
  if (root.status === 'DEFEAT') {
    return {
      solvable: false,
      actions: [],
      explored: 0,
      deadStates: 0,
      reachableStates: 0,
      truncated: false,
      shortestSolutions: 0,
    };
  }
  if (root.status === 'VICTORY') {
    return {
      solvable: true,
      actions: [],
      explored: 1,
      deadStates: 0,
      reachableStates: 1,
      truncated: false,
      shortestSolutions: 1,
    };
  }

  // Плоские параллельные массивы узлов вместо аллокации объектов/подмассивов на каждый шаг BFS.
  const states: GameState[] = [root];
  const parents: number[] = [-1];
  const nodeActions: (GameAction | null)[] = [null];
  const dist: number[] = [0];
  const ways: number[] = [1];
  const winners: number[] = [];
  const seen = new Map<string, number>([[stateKey(root), 0]]);

  // Односвязный список обратных рёбер выделяется только при полном анализе тупиков (`fullExplore`).
  const predHead: number[] = fullExplore ? [-1] : [];
  const predFrom: number[] = [];
  const predNext: number[] = [];

  let firstWin = -1;
  let truncated = false;

  const registerTransition = (
    head: number,
    next: GameState,
    action: GameAction | null,
    portalColor?: PortalColor,
    portalX?: number,
    portalY?: number,
  ): void => {
    // Проигрышные состояния не имеют исходящих ходов и не ведут к победе — не засоряем ими граф.
    if (next.status === 'DEFEAT') return;

    const key = stateKey(next);
    let idx = seen.get(key);
    if (idx === undefined) {
      // Если кратчайшая победа на глубине D уже найдена (и не запрошен fullExplore),
      // непобедные потомки той же глубины D никогда не будут раскрываться — не тратим на них лимит узлов.
      if (!fullExplore && firstWin >= 0 && next.status !== 'VICTORY') {
        return;
      }
      if (states.length >= maxNodes) {
        truncated = true;
        return;
      }
      dropHistoryInPlace(next);
      idx = states.length;
      seen.set(key, idx);
      const storedAction: GameAction =
        action ??
        (portalColor !== undefined &&
        portalX !== undefined &&
        portalY !== undefined
          ? {
              type: 'PLACE_PORTAL',
              color: portalColor,
              target: { x: portalX, y: portalY },
            }
          : STATIC_BASE_ACTIONS[0]);
      states.push(next);
      parents.push(head);
      nodeActions.push(storedAction);
      dist.push(dist[head] + 1);
      ways.push(ways[head]);
      if (fullExplore) predHead.push(-1);
      if (next.status === 'VICTORY') {
        winners.push(idx);
        if (firstWin < 0) firstWin = idx;
      }
    } else if (dist[idx] === dist[head] + 1) {
      ways[idx] += ways[head];
    }

    if (fullExplore) {
      predFrom.push(head);
      predNext.push(predHead[idx]);
      predHead[idx] = predFrom.length - 1;
    }
  };

  for (let head = 0; head < states.length; head += 1) {
    if (!fullExplore && firstWin >= 0 && dist[head] >= dist[firstWin]) {
      // Все родители глубины `dist[firstWin] - 1` уже раскрыты: все кратчайшие победы найдены.
      break;
    }

    const state = states[head];
    if (state.status !== 'PLAYING') continue;

    for (let i = 0; i < STATIC_BASE_ACTIONS.length; i += 1) {
      const action = STATIC_BASE_ACTIONS[i];
      const next = applyAction(state, action);
      if (next !== state) {
        registerTransition(head, next, action);
      }
    }

    if (state.hasPortalGun) {
      for (let c = 0; c < PORTAL_COLORS.length; c += 1) {
        const color = PORTAL_COLORS[c];
        const targets = getValidPortalTargets(state, color);
        for (let t = 0; t < targets.length; t += 1) {
          const target = targets[t];
          const next = placePortal(state, color, target);
          if (next !== state) {
            registerTransition(head, next, null, color, target.x, target.y);
          }
        }
      }
    }

    if (state.hasHackRemote) {
      const hackTargets = getValidHackTargets(state);
      for (let t = 0; t < hackTargets.length; t += 1) {
        const target = hackTargets[t].pos;
        const next = useHackRemote(state, target);
        if (next !== state) {
          registerTransition(head, next, {
            type: 'USE_HACK_REMOTE',
            target: { x: target.x, y: target.y },
          });
        }
      }
    }

    if (state.hasInvisibility && state.invisibilityState !== 'ACTIVE') {
      const next = stepInvisibilityActivation(state);
      if (next !== state) {
        registerTransition(head, next, { type: 'STEP_INVISIBILITY' });
      }
    }
  }

  let reachablePlayable = 0;
  let dead = 0;
  if (fullExplore) {
    const alive = new Uint8Array(states.length);
    const stack: number[] = [];
    for (let i = 0; i < winners.length; i += 1) {
      const w = winners[i];
      alive[w] = 1;
      stack.push(w);
    }
    while (stack.length > 0) {
      const cur = stack.pop();
      if (cur === undefined) break;
      for (let e = predHead[cur]; e !== -1; e = predNext[e]) {
        const p = predFrom[e];
        if (alive[p] === 0) {
          alive[p] = 1;
          stack.push(p);
        }
      }
    }
    for (let i = 0; i < states.length; i += 1) {
      if (states[i].status === 'PLAYING') {
        reachablePlayable += 1;
        if (alive[i] === 0) dead += 1;
      }
    }
  } else {
    for (let i = 0; i < states.length; i += 1) {
      if (states[i].status === 'PLAYING') reachablePlayable += 1;
    }
    if (firstWin < 0 && !truncated) {
      dead = reachablePlayable;
    }
  }

  let shortestSolutions = 0;
  if (firstWin >= 0) {
    const bestDist = dist[firstWin];
    for (let i = 0; i < winners.length; i += 1) {
      const w = winners[i];
      if (dist[w] === bestDist) shortestSolutions += ways[w];
    }
  }

  const actions: GameAction[] = [];
  if (firstWin >= 0) {
    for (let cur = firstWin; cur > 0; cur = parents[cur]) {
      const act = nodeActions[cur];
      if (act) actions.push(act);
    }
    actions.reverse();
  }

  return {
    solvable: firstWin >= 0,
    actions,
    explored: states.length,
    deadStates: dead,
    reachableStates: reachablePlayable,
    truncated,
    shortestSolutions,
  };
}

/** Повторно проигрывает решение на «чистом» движке (с полным стеком `history`) и возвращает итог. */
export function replay(level: LevelData, actions: readonly GameAction[]): GameState {
  let state = createGameStateFromLevel(level);
  for (const action of actions) {
    const next = applyAction(state, action);
    if (next === state) {
      throw new Error(`Действие не изменило состояние: ${JSON.stringify(action)}`);
    }
    state = next;
  }
  return state;
}

const DIR_ARROW: Readonly<Record<GridDirection, string>> = {
  UP_LEFT: '←x (UP_LEFT)',
  UP_RIGHT: '↑y (UP_RIGHT)',
  DOWN_RIGHT: '→x (DOWN_RIGHT)',
  DOWN_LEFT: '↓y (DOWN_LEFT)',
};

const DIR_COMPACT: Readonly<Record<GridDirection, string>> = {
  UP_LEFT: '←x',
  UP_RIGHT: '↑y',
  DOWN_RIGHT: '→x',
  DOWN_LEFT: '↓y',
};

export function formatActions(
  actions: readonly GameAction[],
  verbose = false,
): string {
  const table = verbose ? DIR_ARROW : DIR_COMPACT;
  return actions
    .map((a) => {
      if (a.type === 'MOVE') return table[a.direction];
      if (a.type === 'PUSH_CRATE') return `[толкнуть ${table[a.direction]}]`;
      if (a.type === 'PULL_CRATE') return `[тянуть ${table[a.direction]}]`;
      if (a.type === 'TOGGLE_SPOOL') return '[катушка]';
      if (a.type === 'PLACE_PORTAL') {
        return `[${a.color === 'ORANGE' ? 'оранж' : 'синий'}@${a.target.x},${a.target.y}]`;
      }
      if (a.type === 'USE_HACK_REMOTE') {
        return `[взлом@${a.target.x},${a.target.y}]`;
      }
      if (a.type === 'STEP_INVISIBILITY') {
        return '[ниндзя]';
      }
      return '?';
    })
    .join(' ');
}
