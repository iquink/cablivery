import {
  GridDirection,
  GridPos,
  LevelData,
  SignalChannel,
} from '../types/game';
import { areOrthogonalNeighbors, makeEdgeKey } from './grid';
import { hasTile } from './rules';
import { createStarterLevel } from './starterLevel';

export interface CampaignLevelEntry {
  readonly id: string;
  readonly order: number;
  readonly titleRu: string;
  readonly titleEn: string;
  readonly data: LevelData;
}

/**
 * Компактная декларативная схема уровня кампании.
 *
 * Ось `x` направлена вправо по строке (`DOWN_RIGHT`), ось `y` — вниз по строкам (`DOWN_LEFT`).
 * Символы клеток:
 *  - `' '` — пропасть (плитки нет), `'.'` — чистая плитка, `'#'` — плитка со стеной;
 *  - `'S'` — старт игрока, `'E'` — терминал `EXIT`, `'R'` — репитер, `'T'` — монтажная стойка;
 *  - `'o'` — деревянный ящик, `'G'` — `Tunnel Gun`, `'a' | 'b' | 'c'` — нажимная плита канала;
 *  - `'l' | 'r' | 'u' | 'd'` — патрулирующий баг (`UP_LEFT` / `DOWN_RIGHT` / `UP_RIGHT` / `DOWN_LEFT`).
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
}

const MONSTER_DIRS: Readonly<Record<string, GridDirection>> = {
  l: 'UP_LEFT',
  r: 'DOWN_RIGHT',
  u: 'UP_RIGHT',
  d: 'DOWN_LEFT',
};

/**
 * Строит валидный `LevelData` из компактной схемы, автоматически соединяя соседние плитки
 * мостиками (за вычетом `missingEdges`) и соблюдая инвариант `barriers ⊆ edges`.
 */
export function buildLevelFromSpec(spec: CampaignStageSpec): LevelData {
  const tiles: GridPos[] = [];
  const walls: GridPos[] = [];
  const crates: { id: string; pos: GridPos }[] = [];
  const monsters: { id: string; pos: GridPos; dir: GridDirection }[] = [];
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
          channel: ch.toUpperCase() as SignalChannel,
        });
      } else if (MONSTER_DIRS[ch]) {
        monsters.push({
          id: `mon-${monsters.length}-${x}-${y}`,
          pos,
          dir: MONSTER_DIRS[ch],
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
  };
}

/**
 * Сюжетная кампания Cablivery из 13 этапов:
 * плавно вводит прокладку кабеля и самоблокировку проводом, монтажные стойки `SPOOL_STAND`,
 * деревянные ящики, сигнальные каналы `A/B`, `Tunnel Gun` с муфтами под фальшполом,
 * патрулирующих багов, комбинированные задачи и финальный экзамен со строгой сметой (`Hardcore`).
 */
export const CAMPAIGN_LEVELS: readonly CampaignLevelEntry[] = [
  {
    id: 'campaign-01',
    order: 1,
    titleRu: '01 · Первый контур',
    titleEn: '01 · First Circuit',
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
    titleRu: '02 · Свой провод',
    titleEn: '02 · Own Cable',
    data: buildLevelFromSpec({
      rows: [
        ' E  ',
        'S.R.',
        '.  .',
        '....',
      ],
    }),
  },
  {
    id: 'campaign-03',
    order: 3,
    titleRu: '03 · Монтажная стойка',
    titleEn: '03 · Spool Stand',
    data: buildLevelFromSpec({
      rows: [
        ' ST',
        'EoR',
        ' . ',
      ],
    }),
  },
  {
    id: 'campaign-04',
    order: 4,
    titleRu: '04 · Сигнальный контур',
    titleEn: '04 · Signal Circuit',
    data: buildLevelFromSpec({
      rows: [
        ' .ob',
        'ST.E',
      ],
      missingEdges: [
        [2, 0, 2, 1],
        [3, 0, 3, 1],
      ],
      barriers: [[1, 1, 2, 1, 'B']],
      exitChannel: 'B',
    }),
  },
  {
    id: 'campaign-05',
    order: 5,
    titleRu: '05 · Деревянный ящик',
    titleEn: '05 · Wooden Crate',
    data: buildLevelFromSpec({
      rows: [
        '..   ',
        'So.. ',
        ' . RE',
      ],
    }),
  },
  {
    id: 'campaign-06',
    order: 6,
    titleRu: '06 · Нажимная плита',
    titleEn: '06 · Pressure Plate',
    data: buildLevelFromSpec({
      rows: [
        ' aRE',
        'So. ',
        '..  ',
      ],
      barriers: [[2, 0, 3, 0, 'A']],
      exitChannel: 'A',
    }),
  },
  {
    id: 'campaign-07',
    order: 7,
    titleRu: '07 · Туннельная пушка',
    titleEn: '07 · Tunnel Gun',
    data: buildLevelFromSpec({
      rows: [
        'SG . ',
        ' . R ',
        '   .E',
      ],
    }),
  },
  {
    id: 'campaign-08',
    order: 8,
    titleRu: '08 · Туннельный пробой',
    titleEn: '08 · Tunnel Breach',
    data: createStarterLevel(),
  },
  {
    id: 'campaign-09',
    order: 9,
    titleRu: '09 · Муфта под полом',
    titleEn: '09 · Subfloor Splice',
    data: buildLevelFromSpec({
      rows: [
        'E  .',
        '...R',
        'SG  ',
      ],
    }),
  },
  {
    id: 'campaign-10',
    order: 10,
    titleRu: '10 · Патрульный баг',
    titleEn: '10 · Patrol Bug',
    data: buildLevelFromSpec({
      rows: [
        'S...R',
        '.. dE',
        '.. . ',
      ],
      missingEdges: [[3, 1, 4, 1]],
    }),
  },
  {
    id: 'campaign-11',
    order: 11,
    titleRu: '11 · Грузовой телепорт',
    titleEn: '11 · Cargo Teleport',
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
  {
    id: 'campaign-12',
    order: 12,
    titleRu: '12 · Тихий обход',
    titleEn: '12 · Silent Bypass',
    data: buildLevelFromSpec({
      rows: [
        'ST..E',
        '.R.  ',
        '  d  ',
      ],
      missingEdges: [[1, 1, 2, 1]],
    }),
  },
  {
    id: 'campaign-13',
    order: 13,
    titleRu: '13 · Точная смета',
    titleEn: '13 · Strict Budget',
    data: buildLevelFromSpec({
      rows: [
        'SG.r.',
        '.R .#',
        '   .E',
      ],
      missingEdges: [[2, 0, 3, 0]],
      maxCableLength: 6,
    }),
  },
];
