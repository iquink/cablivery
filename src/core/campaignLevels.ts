import {
  CampaignLevelEntry,
  GridDirection,
  GridPos,
  LevelData,
  MonsterEntity,
  SignalChannel,
} from '../types/game';
import { areOrthogonalNeighbors, makeEdgeKey } from './grid';
import { DEFAULT_MAX_UNDOS, hasTile, normalizeMaxUndos } from './rules';
import { createStarterLevel } from './starterLevel';

export type { CampaignLevelEntry };

const PLATE_CHAR_TO_CHANNEL: Readonly<Record<'a' | 'b' | 'c', SignalChannel>> = {
  a: 'A',
  b: 'B',
  c: 'C',
};

/**
 * Компактная декларативная схема уровня кампании.
 *
 * Ось `x` направлена вправо по строке (`DOWN_RIGHT`), ось `y` — вниз по строкам (`DOWN_LEFT`).
 * Символы клеток:
 *  - `' '` — пропасть (плитки нет), `'.'` — чистая плитка, `'#'` — плитка со стеной;
 *  - `'S'` — старт игрока, `'E'` — терминал `EXIT`, `'X'` — терминал `EXIT` под деревянным ящиком,
 *    `'R'` — репитер, `'T'` — монтажная стойка;
 *  - `'o'` — деревянный ящик, `'G'` — `Tunnel Gun`, `'a' | 'b' | 'c'` — нажимная плита канала;
 *  - `'l' | 'r' | 'u' | 'd'` — патруль `PATROL` (`UP_LEFT` / `DOWN_RIGHT` / `UP_RIGHT` / `DOWN_LEFT`);
 *  - `'L' | 'K' | 'U' | 'D'` — охотник `HUNTER` (`UP_LEFT` / `DOWN_RIGHT` / `UP_RIGHT` / `DOWN_LEFT`);
 *  - `'<' | '>' | '^' | 'v'` — сторож `SENTRY` (`UP_LEFT` / `DOWN_RIGHT` / `UP_RIGHT` / `DOWN_LEFT`).
 */
export interface CampaignStageSpec {
  readonly rows: readonly string[];
  /** Отсутствующие мостики между соседними плитками: `[x1, y1, x2, y2]`. */
  readonly missingEdges?: readonly (readonly [number, number, number, number])[];
  /** Управляемые барьеры на мостиках между соседними плитками: `[x1, y1, x2, y2, канал]`. */
  readonly barriers?: readonly (readonly [number, number, number, number, SignalChannel])[];
  readonly extraCrates?: readonly (readonly [number, number])[];
  readonly extraPlates?: readonly (readonly [number, number, SignalChannel])[];
  readonly extraStands?: readonly (readonly [number, number])[];
  readonly exitChannel?: SignalChannel | null;
  readonly maxCableLength?: number | null;
  /** Явное переопределение безлимитного `Undo` (по умолчанию `false`, если задан `maxUndos`, иначе `true`). */
  readonly unlimitedUndos?: boolean;
  /** Число отмен ходов за раунд при `unlimitedUndos === false` (по умолчанию `3`). */
  readonly maxUndos?: number;
}

const MONSTER_DIRS: Readonly<Record<string, GridDirection>> = {
  l: 'UP_LEFT',
  r: 'DOWN_RIGHT',
  u: 'UP_RIGHT',
  d: 'DOWN_LEFT',
};

const HUNTER_DIRS: Readonly<Record<string, GridDirection>> = {
  L: 'UP_LEFT',
  K: 'DOWN_RIGHT',
  U: 'UP_RIGHT',
  D: 'DOWN_LEFT',
};

const SENTRY_DIRS: Readonly<Record<string, GridDirection>> = {
  '<': 'UP_LEFT',
  '^': 'UP_RIGHT',
  '>': 'DOWN_RIGHT',
  v: 'DOWN_LEFT',
};

/**
 * Строит валидный `LevelData` из компактной схемы, автоматически соединяя соседние плитки
 * мостиками (за вычетом `missingEdges`) и соблюдая инвариант `barriers ⊆ edges`.
 */
export function buildLevelFromSpec(spec: CampaignStageSpec): LevelData {
  const tiles: GridPos[] = [];
  const walls: GridPos[] = [];
  const crates: { id: string; pos: GridPos }[] = [];
  const monsters: MonsterEntity[] = [];
  const repeaters: GridPos[] = [];
  const spoolStands: GridPos[] = [];
  const pressurePlates: { pos: GridPos; channel: SignalChannel }[] = [];
  let playerStart: GridPos | null = null;
  let exitPos: GridPos | null = null;
  let portalGunPos: GridPos | null = null;

  const height = spec.rows.length;
  const width = Math.max(0, ...spec.rows.map((r) => r.length));

  spec.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      if (ch === ' ') continue;
      const pos = { x, y };
      tiles.push(pos);
      if (ch === '#') walls.push(pos);
      else if (ch === 'S') {
        if (playerStart) throw new Error('Дублируется старт S');
        playerStart = pos;
      } else if (ch === 'E') {
        if (exitPos) throw new Error('Дублируется выход E');
        exitPos = pos;
      } else if (ch === 'X') {
        if (exitPos) throw new Error('Дублируется выход E/X');
        exitPos = pos;
        crates.push({ id: `crate-${crates.length}-${x}-${y}`, pos });
      } else if (ch === 'R') repeaters.push(pos);
      else if (ch === 'T') spoolStands.push(pos);
      else if (ch === 'G') {
        if (portalGunPos) throw new Error('Дублируется пушка G');
        portalGunPos = pos;
      } else if (ch === 'o') {
        crates.push({ id: `crate-${crates.length}-${x}-${y}`, pos });
      } else if (ch === 'a' || ch === 'b' || ch === 'c') {
        pressurePlates.push({
          pos,
          channel: PLATE_CHAR_TO_CHANNEL[ch],
        });
      } else if (MONSTER_DIRS[ch]) {
        monsters.push({
          id: `mon-${monsters.length}-${x}-${y}`,
          pos,
          dir: MONSTER_DIRS[ch],
        });
      } else if (HUNTER_DIRS[ch]) {
        monsters.push({
          id: `hunt-${monsters.length}-${x}-${y}`,
          pos,
          dir: HUNTER_DIRS[ch],
          kind: 'HUNTER',
        });
      } else if (SENTRY_DIRS[ch]) {
        monsters.push({
          id: `sentry-${monsters.length}-${x}-${y}`,
          pos,
          dir: SENTRY_DIRS[ch],
          kind: 'SENTRY',
        });
      } else if (ch !== '.') {
        throw new Error(`Неизвестный символ '${ch}' в схеме уровня (${x},${y})`);
      }
    }
  });

  const requireTile = (x: number, y: number, label: string): GridPos => {
    const pos = { x, y };
    if (!hasTile(tiles, pos)) {
      throw new Error(`${label}: клетка (${x},${y}) не является плиткой пола`);
    }
    return pos;
  };

  for (const [x, y] of spec.extraCrates ?? []) {
    const pos = requireTile(x, y, 'extraCrates');
    crates.push({ id: `crate-${crates.length}-${x}-${y}`, pos });
  }
  for (const [x, y, channel] of spec.extraPlates ?? []) {
    const pos = requireTile(x, y, 'extraPlates');
    pressurePlates.push({ pos, channel });
  }
  for (const [x, y] of spec.extraStands ?? []) {
    const pos = requireTile(x, y, 'extraStands');
    spoolStands.push(pos);
  }

  const removedEdgeKeys = new Set<string>();
  for (const [x1, y1, x2, y2] of spec.missingEdges ?? []) {
    const a = requireTile(x1, y1, 'missingEdges');
    const b = requireTile(x2, y2, 'missingEdges');
    if (!areOrthogonalNeighbors(a, b)) {
      throw new Error(`missingEdges: (${x1},${y1}) и (${x2},${y2}) не соседи`);
    }
    removedEdgeKeys.add(makeEdgeKey(a, b));
  }

  const edges: string[] = [];
  for (let i = 0; i < tiles.length; i += 1) {
    for (let j = i + 1; j < tiles.length; j += 1) {
      const a = tiles[i];
      const b = tiles[j];
      if (areOrthogonalNeighbors(a, b)) {
        const key = makeEdgeKey(a, b);
        if (!removedEdgeKeys.has(key)) {
          edges.push(key);
        }
      }
    }
  }

  const edgeSet = new Set(edges);
  const barriers = (spec.barriers ?? []).map(([x1, y1, x2, y2, channel]) => {
    const a = requireTile(x1, y1, 'barriers');
    const b = requireTile(x2, y2, 'barriers');
    if (!areOrthogonalNeighbors(a, b)) {
      throw new Error(`barriers: (${x1},${y1}) и (${x2},${y2}) не соседи`);
    }
    const key = makeEdgeKey(a, b);
    if (!edgeSet.has(key)) {
      edges.push(key);
      edgeSet.add(key);
    }
    return { key, channel };
  });

  return {
    width,
    height,
    tiles,
    edges,
    barriers,
    playerStart,
    exitPos,
    exitChannel: spec.exitChannel ?? null,
    portalGunPos,
    crates,
    walls,
    monsters,
    repeaters,
    spoolStands,
    pressurePlates,
    maxCableLength: spec.maxCableLength ?? null,
    hardcoreMode: typeof spec.maxCableLength === 'number',
    unlimitedUndos: spec.unlimitedUndos ?? typeof spec.maxUndos !== 'number',
    maxUndos: normalizeMaxUndos(spec.maxUndos, DEFAULT_MAX_UNDOS),
  };
}

/**
 * Сюжетная кампания Cablivery из 35 этапов (волновой темп `1 → 2 → 1 → 2 → 3 → 2 → 3`):
 * Волна 1 (01–11): прокладка кабеля, самоблокировка проводом, петля шпильки, свободный сброс катушки,
 *   ящики (включая проход сквозь репитер), кнопки/барьеры, заклинивание барьера кабелем, парные противовесы
 *   и рискованный терминал `EXIT` под ящиком;
 * Волна 2 (12–16): `Tunnel Gun`, муфты под фальшполом, телепортация ящика и «Портальный кран» (портал + `EXIT` под ящиком);
 * Волна 3 (17–22): `PATROL` и `CABLE_CUT`, ввод `HUNTER` без порталов и в паре с `Tunnel Gun`, смета `Hardcore` и лимит `Undo`;
 * Волна 4 (23–28): шесть 4-секционных мастер-испытаний со строгой сметой и конечным лимитом отмен;
 * Волна 5 (29–35): компактные шахматные и секторные задачи (ввод Сторожа `SENTRY`, цепной выпуск Патруля,
 *   перекрёстная зачистка, обратный шлюз, гамбит сети и перехват Охотника через портал).
 */
export const CAMPAIGN_LEVELS: readonly CampaignLevelEntry[] = [
  // --- Волна 1: топология кабеля, сброс катушки, ящики, кнопки, заклинивание кабелем и EXIT под ящиком ---
  {
    id: 'campaign-01',
    order: 1,
    data: buildLevelFromSpec({
      rows: [
        'S.  ',
        ' . E',
        ' .R.',
      ],
    }),
  },
  {
    id: 'campaign-02',
    order: 2,
    data: buildLevelFromSpec({
      rows: [
        ' E  ',
        'S.R.',
        '.  .',
        '....',
      ],
    }),
  },
  // 03 · Петля шпильки: чистая топология запрета самопересечений — заход в репитер с обратной стороны
  {
    id: 'campaign-03',
    order: 3,
    data: buildLevelFromSpec({
      rows: [
        ' ..E',
        'S.R.',
        '..#.',
        ' ...',
      ],
      missingEdges: [
        [2, 0, 2, 1],
        [3, 0, 3, 1],
      ],
    }),
  },
  {
    id: 'campaign-04',
    order: 4,
    data: buildLevelFromSpec({
      rows: [
        ' S.',
        'EoR',
        ' . ',
      ],
    }),
  },
  {
    id: 'campaign-05',
    order: 5,
    data: buildLevelFromSpec({
      rows: [
        '..   ',
        'So.. ',
        ' . .E',
      ],
    }),
  },
  {
    id: 'campaign-06',
    order: 6,
    data: buildLevelFromSpec({
      rows: [
        ' a.E',
        'So. ',
        '..  ',
      ],
      barriers: [[2, 0, 3, 0, 'A']],
      exitChannel: 'A',
    }),
  },
  // 07 · Сквозная розетка: проход справа налево — ящик проходит сквозь репитер R на кнопку A (тупик (3,0) наказывает толчок вверх)
  {
    id: 'campaign-07',
    order: 7,
    data: buildLevelFromSpec({
      rows: [
        'E... ',
        ' aRo.',
        '   .S',
      ],
      missingEdges: [
        [1, 0, 1, 1],
        [2, 0, 3, 0],
      ],
      barriers: [[0, 0, 1, 0, 'A']],
      exitChannel: 'A',
    }),
  },
  {
    id: 'campaign-08',
    order: 8,
    data: buildLevelFromSpec({
      rows: [
        ' .ob',
        'S..E',
      ],
      missingEdges: [
        [2, 0, 2, 1],
        [3, 0, 3, 1],
      ],
      barriers: [[1, 1, 2, 1, 'B']],
      exitChannel: 'B',
    }),
  },
  // 09 · Живой клин: заклинивание барьера A кабелем + двойной возврат поверх своего провода налегке
  {
    id: 'campaign-09',
    order: 9,
    data: buildLevelFromSpec({
      rows: [
        '.o.b  ',
        '.Sa..E',
        '  #.oc',
      ],
      missingEdges: [
        [1, 0, 1, 1],
        [2, 0, 2, 1],
        [3, 0, 3, 1],
      ],
      barriers: [
        [1, 0, 2, 0, 'C'],
        [2, 1, 3, 1, 'A'],
        [4, 1, 5, 1, 'B'],
      ],
      exitChannel: 'B',
    }),
  },
  // 10 · Противовес: вертикальная шахта (y: 0 -> 4) — сброс катушки на (3,0), два ящика на A -> B и 7 м кабеля по правой дуге
  {
    id: 'campaign-10',
    order: 10,
    data: buildLevelFromSpec({
      rows: [
        '  S..',
        'a.o..',
        '  #o.',
        '   b.',
        '   E.',
      ],
      missingEdges: [
        [3, 1, 4, 1],
        [3, 2, 4, 2],
        [3, 3, 4, 3],
        [3, 3, 3, 4],
      ],
      barriers: [
        [3, 1, 3, 2, 'A'],
        [3, 4, 4, 4, 'B'],
      ],
      exitChannel: 'B',
      maxCableLength: 7,
      maxUndos: 5,
    }),
  },
  // 11 · Опасный люк: рискованный сервер EXIT под ящиком X(1,1) — ошибочный толчок вверх на R или с кабелем портит финал (8 м)
  {
    id: 'campaign-11',
    order: 11,
    data: buildLevelFromSpec({
      rows: [
        ' R..',
        '.Xb.',
        '..#.',
        ' S..',
      ],
      missingEdges: [
        [2, 0, 2, 1],
        [2, 1, 3, 1],
      ],
      exitChannel: 'B',
      maxCableLength: 8,
      maxUndos: 4,
    }),
  },
  // --- Волна 2: Туннельная пушка (Tunnel Gun), муфты под фальшполом, телепортация ящика и кран над EXIT ---
  {
    id: 'campaign-12',
    order: 12,
    data: buildLevelFromSpec({
      rows: [
        'SG . ',
        ' . R ',
        '   .E',
      ],
    }),
  },
  {
    id: 'campaign-13',
    order: 13,
    data: createStarterLevel(),
  },
  {
    id: 'campaign-14',
    order: 14,
    data: buildLevelFromSpec({
      rows: [
        'E  .',
        '...R',
        'SG  ',
      ],
    }),
  },
  {
    id: 'campaign-15',
    order: 15,
    data: buildLevelFromSpec({
      rows: [
        '..G a',
        '. S  ',
        '.o.E ',
      ],
      barriers: [[2, 2, 3, 2, 'A']],
      exitChannel: 'A',
    }),
  },
  // 16 · Портальный кран: Tunnel Gun + рискованный EXIT под ящиком — нырок кабеля (3,0)=>(3,2) + телепорт ящика с X(1,1) на a(0,0) (7 м)
  {
    id: 'campaign-16',
    order: 16,
    data: buildLevelFromSpec({
      rows: [
        'a  GS',
        '.X. .',
        '..R..',
      ],
      missingEdges: [
        [1, 1, 1, 2],
        [2, 1, 2, 2],
      ],
      exitChannel: 'A',
      maxCableLength: 7,
      maxUndos: 4,
    }),
  },
  // --- Волна 3: баги PATROL, угроза CABLE_CUT, ввод HUNTER (без порталов и с Tunnel Gun) и смета Hardcore ---
  // 17 · Заслон от бага: введение CABLE_CUT + сброс катушки и перекрытие коридора PATROL ящиком
  {
    id: 'campaign-17',
    order: 17,
    data: buildLevelFromSpec({
      rows: [
        'S..d..',
        '.o.. .',
        ' ... E',
      ],
      missingEdges: [
        [1, 0, 1, 1],
        [2, 0, 2, 1],
        [1, 1, 1, 2],
        [2, 1, 2, 2],
      ],
    }),
  },
  {
    id: 'campaign-18',
    order: 18,
    data: buildLevelFromSpec({
      rows: [
        'S...R',
        '.. dE',
        '.. . ',
        '   . ',
      ],
      missingEdges: [[3, 1, 4, 1]],
    }),
  },
  {
    id: 'campaign-19',
    order: 19,
    data: buildLevelFromSpec({
      rows: [
        'S...E',
        '.R.  ',
        '  d  ',
        '  .  ',
      ],
      missingEdges: [[1, 1, 2, 1]],
    }),
  },
  // 20 · След без провода: первый ввод HUNTER (3 шага погони chaseTrail + захлопывание барьера A на ходу)
  {
    id: 'campaign-20',
    order: 20,
    data: buildLevelFromSpec({
      rows: [
        'S...  ',
        '.#...L',
        '..ab  ',
        '.....E',
      ],
      extraCrates: [[2, 2]],
      missingEdges: [
        [2, 0, 2, 1],
        [0, 2, 1, 2],
        [1, 2, 1, 3],
        [3, 2, 3, 3],
      ],
      barriers: [
        [2, 2, 3, 2, 'A'],
        [4, 3, 5, 3, 'B'],
      ],
      exitChannel: 'B',
    }),
  },
  // 21 · Перекрёстный след: живая 6-шаговая погоня HUNTER (с дистанции 2) -> подбор Tunnel Gun -> побег и закрытие портала на a(0,2) -> нырок кабеля (5 м)
  {
    id: 'campaign-21',
    order: 21,
    data: buildLevelFromSpec({
      rows: [
        'E.R..S ',
        ' . #.  ',
        'aG....L',
      ],
      missingEdges: [
        [1, 1, 1, 2],
        [3, 0, 4, 0],
      ],
      barriers: [[0, 0, 1, 0, 'A']],
      exitChannel: 'A',
      maxCableLength: 5,
      maxUndos: 4,
    }),
  },
  {
    id: 'campaign-22',
    order: 22,
    data: buildLevelFromSpec({
      rows: [
        'SG.r.',
        '.R .#',
        '   .E',
      ],
      missingEdges: [[2, 0, 3, 0]],
      maxCableLength: 6,
      maxUndos: 5,
    }),
  },
  // --- Волна 4: шесть 4-секционных мастер-испытаний со строгой сметой Hardcore и лимитом Undo ---
  // 23 · Четыре шлюза: сброс катушки + ящик на A -> запирание PATROL + R1 -> телепортация HUNTER на B -> кабельный прыжок к EXIT (12 м)
  {
    id: 'campaign-23',
    order: 23,
    data: buildLevelFromSpec({
      rows: [
        'ao...#      ',
        ' S..o.#b    ',
        '   r.RG..L E',
        '         . .',
      ],
      missingEdges: [
        [1, 0, 1, 1],
        [2, 0, 3, 0],
        [3, 1, 3, 2],
        [7, 1, 7, 2],
      ],
      barriers: [
        [2, 1, 3, 1, 'A'],
        [9, 2, 9, 3, 'B'],
      ],
      exitChannel: 'B',
      maxCableLength: 12,
      maxUndos: 4,
    }),
  },
  // 24 · Карантин и шлюз: шлюз A для HUNTER на B -> телепортация ящика на C + R1 -> кабельный прыжок к R2 -> ящик на EXIT (11 м)
  {
    id: 'campaign-24',
    order: 24,
    data: buildLevelFromSpec({
      rows: [
        ' abL#     ',
        'S..o.R. . ',
        '  ..G## R.',
        '       .X.',
        '    c     ',
      ],
      missingEdges: [
        [2, 0, 2, 1],
        [3, 0, 3, 1],
        [4, 1, 4, 2],
        [8, 2, 8, 3],
      ],
      barriers: [
        [1, 0, 2, 0, 'A'],
        [1, 1, 2, 1, 'B'],
        [5, 1, 6, 1, 'C'],
      ],
      exitChannel: 'C',
      maxCableLength: 11,
      maxUndos: 4,
    }),
  },
  // 25 · Обратный клапан: шлюз A + возврат порталом -> телепортация PATROL на B + кабельный срез к R1 -> шлюз A для HUNTER на C -> R2 + финал (8 м)
  {
    id: 'campaign-25',
    order: 25,
    data: buildLevelFromSpec({
      rows: [
        ' b#      ',
        'SaG.l    ',
        '    R.acL',
        '    #R###',
        '     . .E',
      ],
      missingEdges: [[1, 0, 1, 1]],
      barriers: [
        [1, 1, 2, 1, 'A'],
        [4, 1, 4, 2, 'B'],
        [6, 2, 7, 2, 'A'],
        [5, 2, 5, 3, 'C'],
      ],
      exitChannel: 'C',
      maxCableLength: 8,
      maxUndos: 3,
    }),
  },
  // 26 · Сквозной репитер: ящик сквозь R1 на A -> телепортация второго ящика на B -> R2 + кабельный прыжок к R3 -> ящик на EXIT (10 м)
  {
    id: 'campaign-26',
    order: 26,
    data: buildLevelFromSpec({
      rows: [
        '..#     ',
        'So.G#   ',
        '#Ro.R. .',
        ' a   # R',
        '   b .X.',
      ],
      missingEdges: [
        [2, 1, 2, 2],
        [3, 1, 3, 2],
      ],
      barriers: [
        [1, 1, 2, 1, 'A'],
        [1, 2, 2, 2, 'A'],
        [3, 2, 4, 2, 'B'],
      ],
      exitChannel: 'B',
      maxCableLength: 10,
      maxUndos: 3,
    }),
  },
  // 27 · Замкнутый контур: заклинивание барьера A кабелем + возврат налегке -> PATROL на B (двойной барьер B) -> шлюз A для HUNTER на C -> R3 + финал (10 м)
  {
    id: 'campaign-27',
    order: 27,
    data: buildLevelFromSpec({
      rows: [
        'b#G      ',
        'SaR.r    ',
        '    R.acL',
        '    #R###',
        '     . .E',
      ],
      missingEdges: [[0, 0, 0, 1]],
      barriers: [
        [1, 1, 2, 1, 'A'],
        [2, 1, 3, 1, 'B'],
        [4, 1, 4, 2, 'B'],
        [6, 2, 7, 2, 'A'],
        [5, 2, 5, 3, 'C'],
      ],
      exitChannel: 'C',
      maxCableLength: 10,
      maxUndos: 3,
    }),
  },
  // 28 · По следу хищника: парковка катушки -> 5-шаговая погоня от HUNTER #1 + подбор G на бегу и побег в портал на B -> перехват HUNTER #2 на C + R1 -> R2 + ящик на EXIT (9 м)
  {
    id: 'campaign-28',
    order: 28,
    data: buildLevelFromSpec({
      rows: [
        'S.# c   ',
        '..LR..L ',
        '.Gb###R.',
        '     .X.',
      ],
      missingEdges: [
        [1, 0, 1, 1],
        [1, 1, 1, 2],
        [2, 1, 2, 2],
        [4, 0, 4, 1],
        [6, 2, 6, 3],
      ],
      barriers: [
        [2, 1, 3, 1, 'B'],
        [6, 1, 6, 2, 'C'],
      ],
      exitChannel: 'C',
      maxCableLength: 9,
      maxUndos: 3,
    }),
  },
  // --- Волна 5: компактные шахматные и секторные задачи (ввод Сторожа SENTRY, цепной Патруль, обратный шлюз, гамбит) ---
  // 29 · Шахматный прыжок: разреженная сетка 5×5 с 3 парами порталов (6 муфт) и двумя дальними репитерами ровно в 9 м
  {
    id: 'campaign-29',
    order: 29,
    data: buildLevelFromSpec({
      rows: [
        'SG .R',
        ' .  .',
        ' . . ',
        '.  . ',
        'R...E',
      ],
      maxCableLength: 9,
      maxUndos: 4,
    }),
  },
  // 30 · Цепной выпуск: чистый такт Патруля без порталов — Патруль открывает A (заклинивание кабелем на R), затем парная кнопка B выпускает его на C (4 м)
  {
    id: 'campaign-30',
    order: 30,
    data: buildLevelFromSpec({
      rows: [
        'r.ac#',
        '###  ',
        ' Sbb ',
        ' R..E',
      ],
      missingEdges: [
        [2, 1, 2, 2],
        [3, 2, 3, 3],
      ],
      barriers: [
        [2, 0, 3, 0, 'B'],
        [1, 2, 1, 3, 'A'],
        [3, 3, 4, 3, 'C'],
      ],
      exitChannel: 'C',
      maxCableLength: 4,
      maxUndos: 4,
    }),
  },
  // 31 · Сектор сторожей: дебют Сторожа (SENTRY) — 4 перекрёстных сектора, сброс катушки для первого фланга и последовательная зачистка за 14 м
  {
    id: 'campaign-31',
    order: 31,
    data: buildLevelFromSpec({
      rows: [
        'S.v.R',
        '.>..<',
        'R.^. ',
        ' ..E ',
      ],
      missingEdges: [
        [0, 0, 0, 1],
        [2, 1, 2, 2],
        [1, 2, 1, 3],
      ],
      maxCableLength: 14,
      maxUndos: 4,
    }),
  },
  // 32 · Перекрёстный сектор: плотная сетка 4×4 с 6 Сторожами — два захода налегке для снятия 4 сторожей с тыла ровно в 12 м
  {
    id: 'campaign-32',
    order: 32,
    data: buildLevelFromSpec({
      rows: [
        'S.<R',
        '.v.^',
        '>.v.',
        'R.^E',
      ],
      missingEdges: [
        [1, 0, 1, 1],
        [2, 1, 2, 2],
      ],
      maxCableLength: 12,
      maxUndos: 3,
    }),
  },
  // 33 · Обратный шлюз: цепной выпуск Патруля через парную кнопку B с телепортом на изолированную кнопку C и кабельным нырком до EXIT (4 м)
  {
    id: 'campaign-33',
    order: 33,
    data: buildLevelFromSpec({
      rows: [
        'r.a. #',
        ' ##G  ',
        ' Sbb c',
        ' R...E',
      ],
      missingEdges: [
        [2, 2, 2, 3],
        [3, 0, 3, 1],
        [3, 2, 3, 3],
        [5, 2, 5, 3],
      ],
      barriers: [
        [2, 0, 3, 0, 'B'],
        [1, 2, 1, 3, 'A'],
        [4, 3, 5, 3, 'C'],
      ],
      exitChannel: 'C',
      maxCableLength: 4,
      maxUndos: 3,
    }),
  },
  // 34 · Гамбит сети: высадка порталом между двумя Сторожами для тыловой зачистки, затем выпуск и телепорт Патруля на C и кабельный прыжок (4 м)
  {
    id: 'campaign-34',
    order: 34,
    data: buildLevelFromSpec({
      rows: [
        'r.a. #',
        ' ##G  ',
        ' Sbb c',
        ' R<.>E',
      ],
      missingEdges: [
        [2, 2, 2, 3],
        [3, 0, 3, 1],
        [3, 2, 3, 3],
        [5, 2, 5, 3],
      ],
      barriers: [
        [2, 0, 3, 0, 'B'],
        [1, 2, 1, 3, 'A'],
        [4, 3, 5, 3, 'C'],
      ],
      exitChannel: 'C',
      maxCableLength: 4,
      maxUndos: 3,
    }),
  },
  // 35 · Перехват охотника: сброс катушки -> подбор G -> выманивание Охотника через центральный проход (2,1) -> телепорт на изолированную кнопку C -> трасса 4 м
  {
    id: 'campaign-35',
    order: 35,
    data: buildLevelFromSpec({
      rows: [
        ' ...L',
        '##.##',
        'G.. c',
        'S.R.E',
      ],
      missingEdges: [
        [1, 2, 1, 3],
        [2, 2, 2, 3],
      ],
      barriers: [[3, 3, 4, 3, 'C']],
      exitChannel: 'C',
      maxCableLength: 4,
      maxUndos: 3,
    }),
  },
];
