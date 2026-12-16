import { GridPos, LevelData } from '../types/game';
import { MAX_GRID_SIZE, MIN_GRID_SIZE, makeEdgeKey } from './grid';
import { DEFAULT_MAX_UNDOS } from './rules';

/** Создаёт пустой уровень заданного размера (зажатого в диапазоне `4..20`) для конструктора `EDIT`. */
export function createBlankLevel(width = 6, height = 6): LevelData {
  const clampedW = Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, width));
  const clampedH = Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, height));
  return {
    width: clampedW,
    height: clampedH,
    tiles: [],
    edges: [],
    barriers: [],
    playerStart: null,
    exitPos: null,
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
    unlimitedUndos: true,
    maxUndos: DEFAULT_MAX_UNDOS,
  };
}

/**
 * Встроенный обучающий уровень Cablivery (6×6):
 * знакомит игрока со сдвигом деревянного ящика в обход стены, подключением промежуточного репитера
 * на `(1, 2)`, подбором портальной пушки на `(1, 3)` и прокладкой кабеля под фальшполом
 * через пропасть на второй остров с патрулирующим монстром-багом и выходом `EXIT` `(5, 4)`.
 */
export function createStarterLevel(): LevelData {
  const tiles: GridPos[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 1, y: 2 },
    { x: 1, y: 3 },
    { x: 1, y: 4 },
    { x: 4, y: 1 },
    { x: 4, y: 2 },
    { x: 4, y: 3 },
    { x: 4, y: 4 },
    { x: 5, y: 3 },
    { x: 5, y: 4 },
  ];

  const pairs: [GridPos, GridPos][] = [
    [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }],
    [{ x: 0, y: 0 }, { x: 0, y: 1 }],
    [{ x: 1, y: 0 }, { x: 1, y: 1 }],
    [{ x: 0, y: 1 }, { x: 1, y: 1 }],
    [{ x: 1, y: 1 }, { x: 2, y: 1 }],
    [{ x: 1, y: 1 }, { x: 1, y: 2 }],
    [{ x: 1, y: 2 }, { x: 1, y: 3 }],
    [{ x: 1, y: 3 }, { x: 1, y: 4 }],
    [{ x: 4, y: 1 }, { x: 4, y: 2 }],
    [{ x: 4, y: 2 }, { x: 4, y: 3 }],
    [{ x: 4, y: 3 }, { x: 4, y: 4 }],
    [{ x: 4, y: 4 }, { x: 5, y: 4 }],
    [{ x: 5, y: 3 }, { x: 5, y: 4 }],
  ];

  return {
    width: 6,
    height: 6,
    tiles,
    edges: pairs.map(([a, b]) => makeEdgeKey(a, b)),
    barriers: [],
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 5, y: 4 },
    exitChannel: null,
    portalGunPos: { x: 1, y: 3 },
    crates: [{ id: 'starter-crate-1', pos: { x: 1, y: 1 } }],
    walls: [{ x: 1, y: 0 }],
    monsters: [
      { id: 'starter-mon-1', pos: { x: 4, y: 1 }, dir: 'DOWN_LEFT' },
    ],
    repeaters: [{ x: 1, y: 2 }],
    spoolStands: [],
    pressurePlates: [],
    maxCableLength: 8,
    hardcoreMode: false,
    unlimitedUndos: true,
    maxUndos: DEFAULT_MAX_UNDOS,
  };
}

