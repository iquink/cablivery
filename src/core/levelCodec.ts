import {
  BarrierEdge,
  CrateEntity,
  EdgeKey,
  GridDirection,
  GridPos,
  LevelData,
  LevelDecodeErrorCode,
  MonsterEntity,
  PressurePlate,
  SignalChannel,
} from '../types/game';
import {
  MAX_GRID_SIZE,
  areOrthogonalNeighbors,
  isInBounds,
  makeEdgeKey,
  parseEdgeKey,
  posKey,
  samePos,
} from './grid';
import {
  DEFAULT_MAX_UNDOS,
  MAX_MAX_UNDOS,
  MIN_MAX_UNDOS,
  getMonsterKind,
  getPressurePlateAt,
  hasCrateAt,
  hasMonsterAt,
  hasRepeaterPosAt,
  hasTile,
  hasWallAt,
  normalizeMaxUndos,
} from './rules';

/** Префикс текстового кода для быстрого обмена уровнями в мессенджерах. */
export const LEVEL_CODE_PREFIX = 'CABLIVERY:';

/** Актуальная версия компактного формата `CABLIVERY:...` (включает `uu` и `mu`). */
export const LEVEL_CODEC_VERSION = 2 as const;

/**
 * Доменная ошибка разбора кода уровня с машинно-читаемым `code`,
 * позволяющая UI отображать локализованное сообщение без связности ядра со словарём `i18n`.
 */
export class LevelDecodeError extends Error {
  readonly code: LevelDecodeErrorCode;

  constructor(code: LevelDecodeErrorCode, message: string) {
    super(message);
    this.name = 'LevelDecodeError';
    this.code = code;
  }
}

type ShortDir = 'UL' | 'UR' | 'DR' | 'DL';
type ShortMonsterTuple =
  | [number, number, ShortDir]
  | [number, number, ShortDir, 'H' | 'S'];

/**
 * Компактное JSON-представление уровня перед кодированием в Base64.
 * Однобуквенные/двухбуквенные ключи и кортежи координат минимизируют длину строки `CABLIVERY:...`,
 * а пустые коллекции опускаются при сериализации.
 */
interface CompactLevelPayload {
  v: typeof LEVEL_CODEC_VERSION;
  n?: string;
  w: number;
  h: number;
  t: [number, number][];
  e: string[];
  br?: [string, SignalChannel][];
  p: [number, number] | null;
  x: [number, number] | null;
  xc?: SignalChannel;
  pg?: [number, number];
  /** Координата одноразового радиопульта взлома (`hackRemotePos`). */
  hr?: [number, number];
  /** Координата бонуса невидимости на 1 ход «ниндзя» (`invisibilityPos`). */
  inv?: [number, number];
  c?: [number, number][];
  wl?: [number, number][];
  m?: ShortMonsterTuple[];
  r?: [number, number][];
  ss?: [number, number][];
  pp?: [number, number, SignalChannel][];
  mc?: number;
  hc?: boolean;
  /** Безлимитные отмены ходов (`unlimitedUndos`). */
  uu: boolean;
  /** Максимум отмен ходов за раунд при `uu === false` (`maxUndos`). */
  mu: number;
}

export interface DecodedLevelResult {
  readonly title?: string;
  readonly data: LevelData;
}

const DIR_TO_SHORT: Readonly<Record<GridDirection, ShortDir>> = {
  UP_LEFT: 'UL',
  UP_RIGHT: 'UR',
  DOWN_RIGHT: 'DR',
  DOWN_LEFT: 'DL',
};

const SHORT_TO_DIR: Readonly<Record<ShortDir, GridDirection>> = {
  UL: 'UP_LEFT',
  UR: 'UP_RIGHT',
  DR: 'DOWN_RIGHT',
  DL: 'DOWN_LEFT',
};

const VALID_DIRS: readonly GridDirection[] = [
  'UP_LEFT',
  'UP_RIGHT',
  'DOWN_RIGHT',
  'DOWN_LEFT',
];

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function isValidSignalChannel(val: unknown): val is SignalChannel {
  return val === 'A' || val === 'B' || val === 'C';
}

/**
 * Автономное кодирование UTF-8 -> Base64 (с поддержкой суррогатных пар и кириллицы в названиях уровней).
 * Реализовано явно без `btoa` и `Buffer`, так как в среде React Native / Hermes `btoa` падает
 * на символах за пределами Latin-1, а глобальный `Buffer` по умолчанию отсутствует.
 */
export function encodeUtf8ToBase64(input: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    let codePoint = input.charCodeAt(i);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint = ((codePoint - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i += 1;
      }
    }

    if (codePoint <= 0x7f) {
      bytes.push(codePoint);
    } else if (codePoint <= 0x7ff) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint <= 0xffff) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }

  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64_CHARS[(triplet >> 18) & 0x3f];
    output += BASE64_CHARS[(triplet >> 12) & 0x3f];
    output += hasB1 ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    output += hasB2 ? BASE64_CHARS[triplet & 0x3f] : '=';
  }

  return output;
}

/**
 * Обратное декодирование Base64 (включая URL-safe варианты `-`/`_` и переносы строк из чатов) в UTF-8.
 */
export function decodeBase64ToUtf8(base64Input: string): string {
  const normalized = base64Input
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  if (normalized.length === 0) {
    throw new LevelDecodeError('EMPTY_BASE64', 'Пустая Base64-строка');
  }

  const padded =
    normalized.length % 4 === 0
      ? normalized
      : normalized + '='.repeat(4 - (normalized.length % 4));

  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(padded[i]);
    const c1 = BASE64_CHARS.indexOf(padded[i + 1]);
    const c2 = padded[i + 2] === '=' ? -1 : BASE64_CHARS.indexOf(padded[i + 2]);
    const c3 = padded[i + 3] === '=' ? -1 : BASE64_CHARS.indexOf(padded[i + 3]);

    if (
      c0 < 0 ||
      c1 < 0 ||
      (padded[i + 2] !== '=' && c2 < 0) ||
      (padded[i + 3] !== '=' && c3 < 0)
    ) {
      throw new LevelDecodeError(
        'INVALID_BASE64',
        'Некорректные символы в Base64-коде уровня',
      );
    }

    const triplet =
      (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);

    bytes.push((triplet >> 16) & 0xff);
    if (c2 >= 0) bytes.push((triplet >> 8) & 0xff);
    if (c3 >= 0) bytes.push(triplet & 0xff);
  }

  let result = '';
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i];
    if (b0 < 0x80) {
      result += String.fromCharCode(b0);
      i += 1;
    } else if ((b0 & 0xe0) === 0xc0) {
      if (i + 1 >= bytes.length) {
        throw new LevelDecodeError(
          'INVALID_UTF8',
          'Обрезанная UTF-8 последовательность',
        );
      }
      const codePoint = ((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f);
      result += String.fromCharCode(codePoint);
      i += 2;
    } else if ((b0 & 0xf0) === 0xe0) {
      if (i + 2 >= bytes.length) {
        throw new LevelDecodeError(
          'INVALID_UTF8',
          'Обрезанная UTF-8 последовательность',
        );
      }
      const codePoint =
        ((b0 & 0x0f) << 12) |
        ((bytes[i + 1] & 0x3f) << 6) |
        (bytes[i + 2] & 0x3f);
      result += String.fromCharCode(codePoint);
      i += 3;
    } else if ((b0 & 0xf8) === 0xf0) {
      if (i + 3 >= bytes.length) {
        throw new LevelDecodeError(
          'INVALID_UTF8',
          'Обрезанная UTF-8 последовательность',
        );
      }
      const codePoint =
        ((b0 & 0x07) << 18) |
        ((bytes[i + 1] & 0x3f) << 12) |
        ((bytes[i + 2] & 0x3f) << 6) |
        (bytes[i + 3] & 0x3f);
      const offset = codePoint - 0x10000;
      result += String.fromCharCode(
        0xd800 + (offset >> 10),
        0xdc00 + (offset & 0x3ff),
      );
      i += 4;
    } else {
      throw new LevelDecodeError('INVALID_UTF8', 'Некорректный байт UTF-8');
    }
  }

  return result;
}

/**
 * Приводит произвольные входные данные (из импортированного кода или из `AsyncStorage`)
 * к гарантированно валидному `LevelData`:
 * - зажимает сетку в пределах `1..20` (`MAX_GRID_SIZE`);
 * - оставляет только целочисленные плитки без дубликатов и рёбра между существующими соседями;
 * - гарантирует инвариант `barriers ⊆ edges`;
 * - разрешает возможные наложения объектов в порядке приоритета, чтобы движок никогда
 *   не сталкивался с битыми инвариантами (например, стеной и кнопкой на одной клетке).
 */
export function sanitizeLevelData(raw: Partial<LevelData>): LevelData {
  // Допускаем обрезанные игровые сетки от 1×1 до MAX_GRID_SIZE (20×20),
  // чтобы опубликованные компактные уровни (например, 3×2) сохраняли точный реальный размер.
  const width = Math.max(
    1,
    Math.min(MAX_GRID_SIZE, Math.floor(Number(raw.width) || 6)),
  );
  const height = Math.max(
    1,
    Math.min(MAX_GRID_SIZE, Math.floor(Number(raw.height) || 6)),
  );

  const seenTiles = new Set<string>();
  const tiles: GridPos[] = [];
  for (const t of raw.tiles ?? []) {
    if (!t) continue;
    const pos = { x: Math.floor(Number(t.x)), y: Math.floor(Number(t.y)) };
    const key = posKey(pos);
    if (isInBounds(pos, width, height) && !seenTiles.has(key)) {
      seenTiles.add(key);
      tiles.push(pos);
    }
  }

  const edgeSet = new Set<EdgeKey>();
  for (const edgeKey of raw.edges ?? []) {
    const parsed = parseEdgeKey(String(edgeKey));
    if (
      parsed &&
      areOrthogonalNeighbors(parsed[0], parsed[1]) &&
      hasTile(tiles, parsed[0]) &&
      hasTile(tiles, parsed[1])
    ) {
      edgeSet.add(makeEdgeKey(parsed[0], parsed[1]));
    }
  }

  const seenBarriers = new Set<EdgeKey>();
  const barriers: BarrierEdge[] = [];
  for (const br of raw.barriers ?? []) {
    if (!br || !isValidSignalChannel(br.channel)) continue;
    const parsed = parseEdgeKey(String(br.key));
    if (
      parsed &&
      areOrthogonalNeighbors(parsed[0], parsed[1]) &&
      hasTile(tiles, parsed[0]) &&
      hasTile(tiles, parsed[1])
    ) {
      const normKey = makeEdgeKey(parsed[0], parsed[1]);
      edgeSet.add(normKey);
      if (!seenBarriers.has(normKey)) {
        seenBarriers.add(normKey);
        barriers.push({ key: normKey, channel: br.channel });
      }
    }
  }

  const playerStart =
    raw.playerStart &&
    isInBounds(raw.playerStart, width, height) &&
    hasTile(tiles, raw.playerStart)
      ? { x: Math.floor(raw.playerStart.x), y: Math.floor(raw.playerStart.y) }
      : null;

  const exitPos =
    raw.exitPos &&
    isInBounds(raw.exitPos, width, height) &&
    hasTile(tiles, raw.exitPos) &&
    !samePos(raw.exitPos, playerStart)
      ? { x: Math.floor(raw.exitPos.x), y: Math.floor(raw.exitPos.y) }
      : null;

  const seenWalls = new Set<string>();
  const walls: GridPos[] = [];
  for (const w of raw.walls ?? []) {
    if (!w) continue;
    const pos = { x: Math.floor(Number(w.x)), y: Math.floor(Number(w.y)) };
    const key = posKey(pos);
    if (
      isInBounds(pos, width, height) &&
      hasTile(tiles, pos) &&
      !samePos(pos, playerStart) &&
      !samePos(pos, exitPos) &&
      !seenWalls.has(key)
    ) {
      seenWalls.add(key);
      walls.push(pos);
    }
  }

  const seenCrates = new Set<string>();
  const crates: CrateEntity[] = [];
  for (let i = 0; i < (raw.crates ?? []).length; i += 1) {
    const c = raw.crates![i];
    if (!c || !c.pos) continue;
    const pos = { x: Math.floor(Number(c.pos.x)), y: Math.floor(Number(c.pos.y)) };
    const key = posKey(pos);
    if (
      isInBounds(pos, width, height) &&
      hasTile(tiles, pos) &&
      !hasWallAt(walls, pos) &&
      !samePos(pos, playerStart) &&
      !seenCrates.has(key)
    ) {
      seenCrates.add(key);
      crates.push({
        id: c.id || `imp-crate-${i}-${pos.x}-${pos.y}`,
        pos,
      });
    }
  }

  const seenMonsters = new Set<string>();
  const monsters: MonsterEntity[] = [];
  for (let i = 0; i < (raw.monsters ?? []).length; i += 1) {
    const m = raw.monsters![i];
    if (!m || !m.pos) continue;
    const pos = { x: Math.floor(Number(m.pos.x)), y: Math.floor(Number(m.pos.y)) };
    const key = posKey(pos);
    const dir: GridDirection = VALID_DIRS.includes(m.dir) ? m.dir : 'UP_LEFT';
    if (
      isInBounds(pos, width, height) &&
      hasTile(tiles, pos) &&
      !hasWallAt(walls, pos) &&
      !hasCrateAt(crates, pos) &&
      !seenMonsters.has(key)
    ) {
      seenMonsters.add(key);
      const kind = getMonsterKind(m);
      monsters.push({
        id: m.id || `imp-mon-${i}-${pos.x}-${pos.y}`,
        pos,
        dir,
        ...(kind === 'HUNTER' || kind === 'SENTRY' ? { kind } : {}),
      });
    }
  }

  const seenRepeaters = new Set<string>();
  const repeaters: GridPos[] = [];
  for (const r of raw.repeaters ?? []) {
    if (!r) continue;
    const pos = { x: Math.floor(Number(r.x)), y: Math.floor(Number(r.y)) };
    const key = posKey(pos);
    if (
      isInBounds(pos, width, height) &&
      hasTile(tiles, pos) &&
      !hasWallAt(walls, pos) &&
      !samePos(exitPos, pos) &&
      !seenRepeaters.has(key)
    ) {
      seenRepeaters.add(key);
      repeaters.push(pos);
    }
  }

  const seenStands = new Set<string>();
  const spoolStands: GridPos[] = [];
  for (const s of raw.spoolStands ?? []) {
    if (!s) continue;
    const pos = { x: Math.floor(Number(s.x)), y: Math.floor(Number(s.y)) };
    const key = posKey(pos);
    const conflicts =
      samePos(exitPos, pos) ||
      hasWallAt(walls, pos) ||
      hasCrateAt(crates, pos) ||
      hasRepeaterPosAt(repeaters, pos);
    if (
      isInBounds(pos, width, height) &&
      hasTile(tiles, pos) &&
      !conflicts &&
      !seenStands.has(key)
    ) {
      seenStands.add(key);
      spoolStands.push(pos);
    }
  }

  const seenPlates = new Set<string>();
  const pressurePlates: PressurePlate[] = [];
  for (const p of raw.pressurePlates ?? []) {
    if (!p || !p.pos || !isValidSignalChannel(p.channel)) continue;
    const pos = {
      x: Math.floor(Number(p.pos.x)),
      y: Math.floor(Number(p.pos.y)),
    };
    const key = posKey(pos);
    const conflicts =
      samePos(exitPos, pos) ||
      hasWallAt(walls, pos) ||
      hasRepeaterPosAt(repeaters, pos);
    if (
      isInBounds(pos, width, height) &&
      hasTile(tiles, pos) &&
      !conflicts &&
      !seenPlates.has(key)
    ) {
      seenPlates.add(key);
      pressurePlates.push({ pos, channel: p.channel });
    }
  }

  let portalGunPos: GridPos | null = null;
  if (raw.portalGunPos) {
    const pgCandidate = {
      x: Math.floor(Number(raw.portalGunPos.x)),
      y: Math.floor(Number(raw.portalGunPos.y)),
    };
    const overlapsEntity =
      samePos(playerStart, pgCandidate) ||
      samePos(exitPos, pgCandidate) ||
      hasWallAt(walls, pgCandidate) ||
      hasCrateAt(crates, pgCandidate) ||
      hasMonsterAt(monsters, pgCandidate) ||
      hasRepeaterPosAt(repeaters, pgCandidate) ||
      getPressurePlateAt(pressurePlates, pgCandidate) !== null;

    if (
      isInBounds(pgCandidate, width, height) &&
      hasTile(tiles, pgCandidate) &&
      !overlapsEntity
    ) {
      portalGunPos = pgCandidate;
    }
  }

  let hackRemotePos: GridPos | null = null;
  if (raw.hackRemotePos) {
    const hrCandidate = {
      x: Math.floor(Number(raw.hackRemotePos.x)),
      y: Math.floor(Number(raw.hackRemotePos.y)),
    };
    const overlapsEntity =
      samePos(playerStart, hrCandidate) ||
      samePos(exitPos, hrCandidate) ||
      samePos(portalGunPos, hrCandidate) ||
      hasWallAt(walls, hrCandidate) ||
      hasCrateAt(crates, hrCandidate) ||
      hasMonsterAt(monsters, hrCandidate) ||
      hasRepeaterPosAt(repeaters, hrCandidate) ||
      getPressurePlateAt(pressurePlates, hrCandidate) !== null;

    if (
      isInBounds(hrCandidate, width, height) &&
      hasTile(tiles, hrCandidate) &&
      !overlapsEntity
    ) {
      hackRemotePos = hrCandidate;
    }
  }

  let invisibilityPos: GridPos | null = null;
  if (raw.invisibilityPos) {
    const invCandidate = {
      x: Math.floor(Number(raw.invisibilityPos.x)),
      y: Math.floor(Number(raw.invisibilityPos.y)),
    };
    const overlapsEntity =
      samePos(playerStart, invCandidate) ||
      samePos(exitPos, invCandidate) ||
      samePos(portalGunPos, invCandidate) ||
      samePos(hackRemotePos, invCandidate) ||
      hasWallAt(walls, invCandidate) ||
      hasCrateAt(crates, invCandidate) ||
      hasMonsterAt(monsters, invCandidate) ||
      hasRepeaterPosAt(repeaters, invCandidate) ||
      getPressurePlateAt(pressurePlates, invCandidate) !== null;

    if (
      isInBounds(invCandidate, width, height) &&
      hasTile(tiles, invCandidate) &&
      !overlapsEntity
    ) {
      invisibilityPos = invCandidate;
    }
  }

  const exitChannel: SignalChannel | null = isValidSignalChannel(raw.exitChannel)
    ? raw.exitChannel
    : null;

  const parsedMaxCable = Number(raw.maxCableLength);
  const maxCableLength =
    Number.isFinite(parsedMaxCable) && parsedMaxCable > 0
      ? Math.min(999, Math.floor(parsedMaxCable))
      : null;

  const unlimitedUndos =
    typeof raw.unlimitedUndos === 'boolean' ? raw.unlimitedUndos : true;
  const maxUndos = normalizeMaxUndos(raw.maxUndos, DEFAULT_MAX_UNDOS);

  return {
    width,
    height,
    tiles,
    edges: Array.from(edgeSet),
    barriers,
    playerStart,
    exitPos,
    exitChannel,
    portalGunPos,
    ...(hackRemotePos ? { hackRemotePos } : {}),
    ...(invisibilityPos ? { invisibilityPos } : {}),
    crates,
    walls,
    monsters,
    repeaters,
    spoolStands,
    pressurePlates,
    maxCableLength,
    hardcoreMode: Boolean(raw.hardcoreMode),
    unlimitedUndos,
    maxUndos,
  };
}

/** Кодирует уровень и его название в компактную строку `CABLIVERY:<Base64>`. */
export function encodeLevel(level: LevelData, title?: string): string {
  const edgeSet = new Set<EdgeKey>(level.edges);
  for (const br of level.barriers) {
    edgeSet.add(br.key);
  }

  const payload: CompactLevelPayload = {
    v: LEVEL_CODEC_VERSION,
    ...(title && title.trim() ? { n: title.trim() } : {}),
    w: level.width,
    h: level.height,
    t: level.tiles.map((t) => [t.x, t.y]),
    e: Array.from(edgeSet),
    ...(level.barriers.length > 0
      ? { br: level.barriers.map((item) => [item.key, item.channel]) }
      : {}),
    p: level.playerStart ? [level.playerStart.x, level.playerStart.y] : null,
    x: level.exitPos ? [level.exitPos.x, level.exitPos.y] : null,
    ...(level.exitChannel ? { xc: level.exitChannel } : {}),
    ...(level.portalGunPos
      ? { pg: [level.portalGunPos.x, level.portalGunPos.y] }
      : {}),
    ...(level.hackRemotePos
      ? { hr: [level.hackRemotePos.x, level.hackRemotePos.y] }
      : {}),
    ...(level.invisibilityPos
      ? { inv: [level.invisibilityPos.x, level.invisibilityPos.y] }
      : {}),
    ...(level.crates.length > 0
      ? { c: level.crates.map((c) => [c.pos.x, c.pos.y]) }
      : {}),
    ...(level.walls.length > 0
      ? { wl: level.walls.map((w) => [w.x, w.y]) }
      : {}),
    ...(level.monsters.length > 0
      ? {
          m: level.monsters.map((m): ShortMonsterTuple => {
            const kind = getMonsterKind(m);
            if (kind === 'HUNTER') {
              return [m.pos.x, m.pos.y, DIR_TO_SHORT[m.dir], 'H'];
            }
            if (kind === 'SENTRY') {
              return [m.pos.x, m.pos.y, DIR_TO_SHORT[m.dir], 'S'];
            }
            return [m.pos.x, m.pos.y, DIR_TO_SHORT[m.dir]];
          }),
        }
      : {}),
    ...(level.repeaters.length > 0
      ? { r: level.repeaters.map((rep) => [rep.x, rep.y]) }
      : {}),
    ...(level.spoolStands.length > 0
      ? { ss: level.spoolStands.map((st) => [st.x, st.y]) }
      : {}),
    ...(level.pressurePlates.length > 0
      ? {
          pp: level.pressurePlates.map((pl) => [
            pl.pos.x,
            pl.pos.y,
            pl.channel,
          ]),
        }
      : {}),
    ...(typeof level.maxCableLength === 'number' && level.maxCableLength > 0
      ? { mc: Math.floor(level.maxCableLength) }
      : {}),
    ...(level.hardcoreMode ? { hc: true } : {}),
    uu: Boolean(level.unlimitedUndos),
    mu: normalizeMaxUndos(level.maxUndos),
  };

  const json = JSON.stringify(payload);
  return `${LEVEL_CODE_PREFIX}${encodeUtf8ToBase64(json)}`;
}

/**
 * Декодирует строку `CABLIVERY:...` (в том числе вставленную вместе с сопроводительным текстом
 * из сообщения) обратно в санитизированный `LevelData`.
 */
export function decodeLevel(rawInput: string): DecodedLevelResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new LevelDecodeError(
      'EMPTY_CODE',
      'Введите код уровня (формат CABLIVERY:...)',
    );
  }

  const prefixMatch = trimmed.match(/CABLIVERY:([A-Za-z0-9+/=_-]+)/);
  const base64Body = prefixMatch ? prefixMatch[1] : trimmed;
  const jsonStr = decodeBase64ToUtf8(base64Body);

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new LevelDecodeError(
      'INVALID_JSON',
      'Не удалось прочитать структуру кода CABLIVERY:...',
    );
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new LevelDecodeError(
      'INVALID_FORMAT',
      'Неверный формат данных уровня',
    );
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.v !== LEVEL_CODEC_VERSION || !Array.isArray(obj.t)) {
    throw new LevelDecodeError(
      'UNSUPPORTED_VERSION',
      'Неподдерживаемая версия кода уровня CABLIVERY',
    );
  }
  if (
    typeof obj.uu !== 'boolean' ||
    typeof obj.mu !== 'number' ||
    !Number.isInteger(obj.mu) ||
    obj.mu < MIN_MAX_UNDOS ||
    obj.mu > MAX_MAX_UNDOS
  ) {
    throw new LevelDecodeError(
      'INVALID_FORMAT',
      'В коде уровня отсутствуют или некорректны параметры лимита отмен (uu / mu)',
    );
  }

  for (const tileTuple of obj.t) {
    if (!Array.isArray(tileTuple) || tileTuple.length < 2) {
      throw new LevelDecodeError(
        'INVALID_FORMAT',
        'Некорректный формат координат плиток уровня',
      );
    }
  }

  const asCoordPairs = (arr: unknown): [number, number][] =>
    Array.isArray(arr)
      ? arr.filter(
          (item): item is [number, number] =>
            Array.isArray(item) &&
            item.length >= 2 &&
            typeof item[0] === 'number' &&
            typeof item[1] === 'number',
        )
      : [];

  const asSingleCoord = (val: unknown): GridPos | null =>
    Array.isArray(val) &&
    val.length >= 2 &&
    typeof val[0] === 'number' &&
    typeof val[1] === 'number'
      ? { x: val[0], y: val[1] }
      : null;

  const rawLevel: Partial<LevelData> = {
    width: typeof obj.w === 'number' ? obj.w : undefined,
    height: typeof obj.h === 'number' ? obj.h : undefined,
    tiles: asCoordPairs(obj.t).map(([x, y]) => ({ x, y })),
    edges: Array.isArray(obj.e)
      ? obj.e.filter((item): item is string => typeof item === 'string')
      : [],
    barriers: Array.isArray(obj.br)
      ? obj.br
          .filter(
            (item): item is [string, SignalChannel] =>
              Array.isArray(item) &&
              item.length >= 2 &&
              typeof item[0] === 'string' &&
              isValidSignalChannel(item[1]),
          )
          .map(([key, channel]) => ({ key, channel }))
      : [],
    playerStart: asSingleCoord(obj.p),
    exitPos: asSingleCoord(obj.x),
    exitChannel: isValidSignalChannel(obj.xc) ? obj.xc : null,
    portalGunPos: asSingleCoord(obj.pg),
    hackRemotePos: asSingleCoord(obj.hr),
    invisibilityPos: asSingleCoord(obj.inv),
    crates: asCoordPairs(obj.c).map(([x, y], idx) => ({
      id: `crate-${idx}-${x}-${y}`,
      pos: { x, y },
    })),
    walls: asCoordPairs(obj.wl).map(([x, y]) => ({ x, y })),
    monsters: Array.isArray(obj.m)
      ? obj.m
          .filter(
            (item): item is ShortMonsterTuple =>
              Array.isArray(item) &&
              item.length >= 2 &&
              typeof item[0] === 'number' &&
              typeof item[1] === 'number',
          )
          .map((item, idx) => {
            const [x, y, d, k] = item;
            return {
              id: `mon-${idx}-${x}-${y}`,
              pos: { x, y },
              dir: SHORT_TO_DIR[d] ?? 'UP_LEFT',
              ...(k === 'H'
                ? { kind: 'HUNTER' as const }
                : k === 'S'
                  ? { kind: 'SENTRY' as const }
                  : {}),
            };
          })
      : [],
    repeaters: asCoordPairs(obj.r).map(([x, y]) => ({ x, y })),
    spoolStands: asCoordPairs(obj.ss).map(([x, y]) => ({ x, y })),
    pressurePlates: Array.isArray(obj.pp)
      ? obj.pp
          .filter(
            (item): item is [number, number, SignalChannel] =>
              Array.isArray(item) &&
              item.length >= 3 &&
              typeof item[0] === 'number' &&
              typeof item[1] === 'number' &&
              isValidSignalChannel(item[2]),
          )
          .map(([x, y, channel]) => ({ pos: { x, y }, channel }))
      : [],
    maxCableLength: typeof obj.mc === 'number' ? obj.mc : null,
    hardcoreMode: Boolean(obj.hc),
    unlimitedUndos: obj.uu,
    maxUndos: obj.mu,
  };

  return {
    title:
      typeof obj.n === 'string' && obj.n.trim() ? obj.n.trim() : undefined,
    data: sanitizeLevelData(rawLevel),
  };
}
