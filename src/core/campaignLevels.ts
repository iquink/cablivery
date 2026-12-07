import { GridPos, LevelData } from '../types/game';
import { makeEdgeKey } from './grid';
import { createStarterLevel } from './starterLevel';

export interface CampaignLevelEntry {
  readonly id: string;
  readonly order: number;
  readonly titleRu: string;
  readonly titleEn: string;
  readonly data: LevelData;
}

/** Собирает все ортогональные мостики между переданными плитками пола. */
function buildOrthogonalEdges(tiles: readonly GridPos[]): string[] {
  const edges: string[] = [];
  for (let i = 0; i < tiles.length; i += 1) {
    for (let j = i + 1; j < tiles.length; j += 1) {
      const a = tiles[i];
      const b = tiles[j];
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1) {
        edges.push(makeEdgeKey(a, b));
      }
    }
  }
  return edges;
}

function buildCampaignStage1(): LevelData {
  const tiles: GridPos[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 3, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 3, y: 1 },
    { x: 1, y: 2 },
    { x: 2, y: 2 },
    { x: 3, y: 2 },
  ];
  return {
    width: 4,
    height: 3,
    tiles,
    edges: buildOrthogonalEdges(tiles),
    barriers: [],
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 3, y: 0 },
    exitChannel: null,
    portalGunPos: null,
    crates: [{ id: 'camp1-crate-1', pos: { x: 1, y: 1 } }],
    walls: [
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ],
    monsters: [],
    repeaters: [{ x: 1, y: 2 }],
    spoolStands: [],
    pressurePlates: [],
    maxCableLength: null,
    hardcoreMode: false,
  };
}

function buildCampaignStage2(): LevelData {
  const tiles: GridPos[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 3, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 3, y: 1 },
    { x: 4, y: 1 },
    { x: 0, y: 2 },
    { x: 1, y: 2 },
    { x: 2, y: 2 },
    { x: 3, y: 2 },
  ];
  const barrierKey = makeEdgeKey({ x: 3, y: 1 }, { x: 4, y: 1 });
  return {
    width: 5,
    height: 3,
    tiles,
    edges: buildOrthogonalEdges(tiles),
    barriers: [{ key: barrierKey, channel: 'A' }],
    playerStart: { x: 0, y: 1 },
    exitPos: { x: 4, y: 1 },
    exitChannel: 'A',
    portalGunPos: null,
    crates: [{ id: 'camp2-crate-1', pos: { x: 1, y: 1 } }],
    walls: [{ x: 2, y: 0 }],
    monsters: [],
    repeaters: [],
    spoolStands: [],
    pressurePlates: [{ pos: { x: 2, y: 1 }, channel: 'A' }],
    maxCableLength: null,
    hardcoreMode: false,
  };
}

function buildCampaignStage3(): LevelData {
  const tiles: GridPos[] = [
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 3, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 3, y: 1 },
  ];
  const edges = [
    makeEdgeKey({ x: 0, y: 1 }, { x: 1, y: 1 }),
    makeEdgeKey({ x: 1, y: 1 }, { x: 1, y: 0 }),
    makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
    makeEdgeKey({ x: 2, y: 0 }, { x: 3, y: 0 }),
    makeEdgeKey({ x: 1, y: 1 }, { x: 2, y: 1 }),
    makeEdgeKey({ x: 2, y: 1 }, { x: 3, y: 1 }),
  ];
  const barrierKey = makeEdgeKey({ x: 1, y: 1 }, { x: 2, y: 1 });
  return {
    width: 4,
    height: 2,
    tiles,
    edges,
    barriers: [{ key: barrierKey, channel: 'B' }],
    playerStart: { x: 0, y: 1 },
    exitPos: { x: 3, y: 1 },
    exitChannel: 'B',
    portalGunPos: null,
    crates: [{ id: 'camp3-crate-1', pos: { x: 2, y: 0 } }],
    walls: [],
    monsters: [],
    repeaters: [],
    spoolStands: [{ x: 1, y: 1 }],
    pressurePlates: [{ pos: { x: 3, y: 0 }, channel: 'B' }],
    maxCableLength: null,
    hardcoreMode: false,
  };
}

function buildCampaignStage5(): LevelData {
  const islandA: GridPos[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ];
  const islandB: GridPos[] = [
    { x: 3, y: 0 },
    { x: 4, y: 0 },
    { x: 3, y: 1 },
    { x: 4, y: 1 },
    { x: 3, y: 2 },
    { x: 4, y: 2 },
  ];
  const tiles = [...islandA, ...islandB];
  const edges = [
    ...buildOrthogonalEdges(islandA),
    ...buildOrthogonalEdges(islandB),
  ];
  return {
    width: 5,
    height: 3,
    tiles,
    edges,
    barriers: [],
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 4, y: 2 },
    exitChannel: null,
    portalGunPos: { x: 1, y: 0 },
    crates: [],
    walls: [{ x: 4, y: 1 }],
    monsters: [{ id: 'camp5-mon-1', pos: { x: 3, y: 0 }, dir: 'DOWN_RIGHT' }],
    repeaters: [{ x: 1, y: 1 }],
    spoolStands: [],
    pressurePlates: [],
    maxCableLength: 6,
    hardcoreMode: true,
  };
}

/**
 * Встроенная линейка уровней сюжетной кампании Cablivery:
 * поэтапно знакомит игрока с прокладкой линии, сигнальными каналами, монтажными стойками,
 * Туннельной пушкой (`Tunnel Gun`) и режимом ограниченной сметы (`Hardcore`).
 */
export const CAMPAIGN_LEVELS: readonly CampaignLevelEntry[] = [
  {
    id: 'campaign-01',
    order: 1,
    titleRu: '01 · Первый контур',
    titleEn: '01 · First Circuit',
    data: buildCampaignStage1(),
  },
  {
    id: 'campaign-02',
    order: 2,
    titleRu: '02 · Сигнальный шлюз',
    titleEn: '02 · Signal Airlock',
    data: buildCampaignStage2(),
  },
  {
    id: 'campaign-03',
    order: 3,
    titleRu: '03 · Монтажная стойка',
    titleEn: '03 · Spool Stand',
    data: buildCampaignStage3(),
  },
  {
    id: 'campaign-04',
    order: 4,
    titleRu: '04 · Туннельный пробой',
    titleEn: '04 · Tunnel Breach',
    data: createStarterLevel(),
  },
  {
    id: 'campaign-05',
    order: 5,
    titleRu: '05 · Точная смета',
    titleEn: '05 · Strict Budget',
    data: buildCampaignStage5(),
  },
];
