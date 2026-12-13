import { EdgeKey, GridDirection, GridPos, SignalChannel } from '../types/game';

/** Допустимый диапазон размеров каждой оси сетки уровня (от 4×4 до 20×20). */
export const MIN_GRID_SIZE = 4;
export const MAX_GRID_SIZE = 20;

/** Фиксированный перечень сигнальных каналов в порядке циклического переключения в редакторе. */
export const ALL_SIGNAL_CHANNELS: readonly SignalChannel[] = ['A', 'B', 'C'];

/**
 * Смещения по осям сетки для четырёх диагональных направлений свайпа на изометрическом экране.
 * В изометрической проекции `wx = (x - y) * stepX`, `wy = (x + y) * stepY`:
 * - уменьшение `x` ведёт влево-вверх (`UP_LEFT`), увеличение `x` — вправо-вниз (`DOWN_RIGHT`);
 * - уменьшение `y` ведёт вправо-вверх (`UP_RIGHT`), увеличение `y` — влево-вниз (`DOWN_LEFT`).
 */
export const DIRECTION_VECTORS: Readonly<Record<GridDirection, GridPos>> = {
  UP_LEFT: { x: -1, y: 0 },
  UP_RIGHT: { x: 0, y: -1 },
  DOWN_RIGHT: { x: 1, y: 0 },
  DOWN_LEFT: { x: 0, y: 1 },
};

/** Все ортогональные направления сетки по часовой стрелке на экране. */
export const ALL_DIRECTIONS: readonly GridDirection[] = [
  'UP_LEFT',
  'UP_RIGHT',
  'DOWN_RIGHT',
  'DOWN_LEFT',
];

/** Поворачивает направление патрулирования монстра на 90° по часовой стрелке (при тапе в `EDIT`). */
export function rotateDirectionClockwise(dir: GridDirection): GridDirection {
  switch (dir) {
    case 'UP_LEFT':
      return 'UP_RIGHT';
    case 'UP_RIGHT':
      return 'DOWN_RIGHT';
    case 'DOWN_RIGHT':
      return 'DOWN_LEFT';
    case 'DOWN_LEFT':
      return 'UP_LEFT';
  }
}

/** Разворачивает направление на 180° (используется при отскоке монстра-бага от преграды). */
export function oppositeDirection(dir: GridDirection): GridDirection {
  switch (dir) {
    case 'UP_LEFT':
      return 'DOWN_RIGHT';
    case 'DOWN_RIGHT':
      return 'UP_LEFT';
    case 'UP_RIGHT':
      return 'DOWN_LEFT';
    case 'DOWN_LEFT':
      return 'UP_RIGHT';
  }
}

/** Безопасное сравнение координат двух клеток с учётом `null` / `undefined`. */
export function samePos(
  a: GridPos | null | undefined,
  b: GridPos | null | undefined,
): boolean {
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y;
}

/** Строковый ключ клетки `"x,y"` для `Set` и таблиц анимации. */
export function posKey(pos: GridPos): string {
  return `${pos.x},${pos.y}`;
}

/** Проверяет, лежит ли клетка внутри прямоугольника сетки `width × height`. */
export function isInBounds(pos: GridPos, width: number, height: number): boolean {
  return pos.x >= 0 && pos.x < width && pos.y >= 0 && pos.y < height;
}

/** Проверяет, являются ли две клетки ортогональными соседями (манхэттенское расстояние равно 1). */
export function areOrthogonalNeighbors(a: GridPos, b: GridPos): boolean {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

/**
 * Формирует канонический ненаправленный ключ ребра между клетками `a` и `b`.
 * Упорядочивание концов гарантирует, что `makeEdgeKey(a, b) === makeEdgeKey(b, a)`.
 */
export function makeEdgeKey(a: GridPos, b: GridPos): EdgeKey {
  if (a.x < b.x || (a.x === b.x && a.y <= b.y)) {
    return `${a.x},${a.y}-${b.x},${b.y}`;
  }
  return `${b.x},${b.y}-${a.x},${a.y}`;
}

/** Разбирает строковый ключ ребра `"x1,y1-x2,y2"` обратно в пару координат или возвращает `null`. */
export function parseEdgeKey(key: EdgeKey): [GridPos, GridPos] | null {
  const parts = key.split('-');
  if (parts.length !== 2) return null;
  const [left, right] = parts;
  const [x1, y1] = left.split(',').map(Number);
  const [x2, y2] = right.split(',').map(Number);
  if ([x1, y1, x2, y2].some((n) => !Number.isInteger(n))) return null;
  return [
    { x: x1, y: y1 },
    { x: x2, y: y2 },
  ];
}

/** Возвращает копию списка координат с добавлением `pos`, если такой клетки в списке ещё нет. */
export function addUniquePos(list: readonly GridPos[], pos: GridPos): GridPos[] {
  const cloned = list.map((item) => ({ x: item.x, y: item.y }));
  if (cloned.some((item) => samePos(item, pos))) {
    return cloned;
  }
  cloned.push({ x: pos.x, y: pos.y });
  return cloned;
}

