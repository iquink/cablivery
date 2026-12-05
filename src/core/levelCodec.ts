import {
  BarrierEdge,
  BoxEntity,
  BoxKind,
  EdgeKey,
  GridDirection,
  GridPos,
  LevelData,
  MonsterEntity,
  PressurePlate,
  SignalChannel,
} from '../types/game';
import {
  MAX_GRID_SIZE,
  MIN_GRID_SIZE,
  areOrthogonalNeighbors,
  getPressurePlateAt,
  hasRepeaterPosAt,
  hasSpoolStandAt,
  hasTile,
  isInBounds,
  makeEdgeKey,
  parseEdgeKey,
  samePos,
} from './engine';

export const LEVEL_CODE_PREFIX = 'CABLIVERY:';

type ShortDir = 'UL' | 'UR' | 'DR' | 'DL';
type ShortBox = 'G' | 'R';

interface CompactLevelPayloadV1 {
  v: 1;
  n?: string;
  w: number;
  h: number;
  t: [number, number][];
  e: string[];
  br?: [string, SignalChannel][];
  p: [number, number] | null;
  x: [number, number] | null;
  xc?: SignalChannel;
  pg?: [number, number] | null;
  b: [number, number, ShortBox][];
  m: [number, number, ShortDir][];
  r?: [number, number][];
  ss?: [number, number][];
  pp?: [number, number, SignalChannel][];
  mc?: number;
  hc?: boolean;
}

function isValidSignalChannel(val: unknown): val is SignalChannel {
  return val === 'A' || val === 'B' || val === 'C';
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

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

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

export function decodeBase64ToUtf8(base64Input: string): string {
  const normalized = base64Input
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  if (normalized.length === 0) {
    throw new Error('Пустая Base64-строка');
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
      throw new Error('Некорректные символы в Base64-коде уровня');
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
      if (i + 1 >= bytes.length)
        throw new Error('Обрезанная UTF-8 последовательность');
      const codePoint = ((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f);
      result += String.fromCharCode(codePoint);
      i += 2;
    } else if ((b0 & 0xf0) === 0xe0) {
      if (i + 2 >= bytes.length)
        throw new Error('Обрезанная UTF-8 последовательность');
      const codePoint =
        ((b0 & 0x0f) << 12) |
        ((bytes[i + 1] & 0x3f) << 6) |
        (bytes[i + 2] & 0x3f);
      result += String.fromCharCode(codePoint);
      i += 3;
    } else if ((b0 & 0xf8) === 0xf0) {
      if (i + 3 >= bytes.length)
        throw new Error('Обрезанная UTF-8 последовательность');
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
      throw new Error('Некорректный байт UTF-8');
    }
  }

  return result;
}

export function encodeLevel(level: LevelData, title?: string): string {
  const repeaters = level.repeaters ?? [];
  const barriers = level.barriers ?? [];
  const spoolStands = level.spoolStands ?? [];
  const pressurePlates = level.pressurePlates ?? [];
  const edgeSet = new Set<EdgeKey>(level.edges);
  for (const br of barriers) {
    edgeSet.add(br.key);
  }

  const payload: CompactLevelPayloadV1 = {
    v: 1,
    ...(title && title.trim() ? { n: title.trim() } : {}),
    w: level.width,
    h: level.height,
    t: level.tiles.map((t) => [t.x, t.y]),
    e: Array.from(edgeSet),
    ...(barriers.length > 0
      ? { br: barriers.map((item) => [item.key, item.channel]) }
      : {}),
    p: level.playerStart ? [level.playerStart.x, level.playerStart.y] : null,
    x: level.exitPos ? [level.exitPos.x, level.exitPos.y] : null,
    ...(level.exitChannel ? { xc: level.exitChannel } : {}),
    ...(level.portalGunPos
      ? { pg: [level.portalGunPos.x, level.portalGunPos.y] }
      : {}),
    b: level.boxes.map((b) => [
      b.pos.x,
      b.pos.y,
      b.kind === 'GREEN' ? 'G' : 'R',
    ]),
    m: level.monsters.map((m) => [
      m.pos.x,
      m.pos.y,
      DIR_TO_SHORT[m.dir],
    ]),
    ...(repeaters.length > 0
      ? { r: repeaters.map((rep) => [rep.x, rep.y]) }
      : {}),
    ...(spoolStands.length > 0
      ? { ss: spoolStands.map((st) => [st.x, st.y]) }
      : {}),
    ...(pressurePlates.length > 0
      ? { pp: pressurePlates.map((pl) => [pl.pos.x, pl.pos.y, pl.channel]) }
      : {}),
    ...(typeof level.maxCableLength === 'number' && level.maxCableLength > 0
      ? { mc: Math.floor(level.maxCableLength) }
      : {}),
    ...(level.hardcoreMode ? { hc: true } : {}),
  };

  const json = JSON.stringify(payload);
  return `${LEVEL_CODE_PREFIX}${encodeUtf8ToBase64(json)}`;
}

function sanitizeLevelData(raw: LevelData): LevelData {
  const width = Math.max(
    MIN_GRID_SIZE,
    Math.min(MAX_GRID_SIZE, Math.floor(Number(raw.width) || 6)),
  );
  const height = Math.max(
    MIN_GRID_SIZE,
    Math.min(MAX_GRID_SIZE, Math.floor(Number(raw.height) || 6)),
  );

  const seenTiles = new Set<string>();
  const tiles: GridPos[] = [];
  for (const t of raw.tiles ?? []) {
    const pos = { x: Math.floor(Number(t.x)), y: Math.floor(Number(t.y)) };
    const key = `${pos.x},${pos.y}`;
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
    hasTile(tiles, raw.exitPos)
      ? { x: Math.floor(raw.exitPos.x), y: Math.floor(raw.exitPos.y) }
      : null;

  const boxes: BoxEntity[] = [];
  for (let i = 0; i < (raw.boxes ?? []).length; i += 1) {
    const b = raw.boxes[i];
    const kind: BoxKind = b.kind === 'RED' ? 'RED' : 'GREEN';
    const pos = { x: Math.floor(Number(b.pos.x)), y: Math.floor(Number(b.pos.y)) };
    if (isInBounds(pos, width, height) && hasTile(tiles, pos)) {
      boxes.push({
        id: b.id || `imp-box-${i}-${pos.x}-${pos.y}`,
        pos,
        kind,
      });
    }
  }

  const validDirs: GridDirection[] = [
    'UP_LEFT',
    'UP_RIGHT',
    'DOWN_RIGHT',
    'DOWN_LEFT',
  ];
  const monsters: MonsterEntity[] = [];
  for (let i = 0; i < (raw.monsters ?? []).length; i += 1) {
    const m = raw.monsters[i];
    const pos = { x: Math.floor(Number(m.pos.x)), y: Math.floor(Number(m.pos.y)) };
    const dir: GridDirection = validDirs.includes(m.dir) ? m.dir : 'UP_LEFT';
    if (isInBounds(pos, width, height) && hasTile(tiles, pos)) {
      monsters.push({
        id: m.id || `imp-mon-${i}-${pos.x}-${pos.y}`,
        pos,
        dir,
      });
    }
  }

  const seenRepeaters = new Set<string>();
  const repeaters: GridPos[] = [];
  for (const r of raw.repeaters ?? []) {
    const pos = { x: Math.floor(Number(r.x)), y: Math.floor(Number(r.y)) };
    const key = `${pos.x},${pos.y}`;
    if (
      isInBounds(pos, width, height) &&
      hasTile(tiles, pos) &&
      !seenRepeaters.has(key)
    ) {
      seenRepeaters.add(key);
      repeaters.push(pos);
    }
  }

  const seenStands = new Set<string>();
  const spoolStands: GridPos[] = [];
  for (const s of raw.spoolStands ?? []) {
    const pos = { x: Math.floor(Number(s.x)), y: Math.floor(Number(s.y)) };
    const key = `${pos.x},${pos.y}`;
    const conflicts =
      samePos(exitPos, pos) ||
      hasRepeaterPosAt(repeaters, pos) ||
      boxes.some((b) => samePos(b.pos, pos));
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
    const key = `${pos.x},${pos.y}`;
    const conflicts =
      samePos(exitPos, pos) ||
      hasRepeaterPosAt(repeaters, pos) ||
      hasSpoolStandAt(spoolStands, pos) ||
      boxes.some((b) => b.kind === 'RED' && samePos(b.pos, pos));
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
      boxes.some((b) => samePos(b.pos, pgCandidate)) ||
      monsters.some((m) => samePos(m.pos, pgCandidate)) ||
      hasRepeaterPosAt(repeaters, pgCandidate) ||
      hasSpoolStandAt(spoolStands, pgCandidate) ||
      getPressurePlateAt(pressurePlates, pgCandidate) !== null;

    if (
      isInBounds(pgCandidate, width, height) &&
      hasTile(tiles, pgCandidate) &&
      !overlapsEntity
    ) {
      portalGunPos = pgCandidate;
    }
  }

  const exitChannel: SignalChannel | null = isValidSignalChannel(raw.exitChannel)
    ? raw.exitChannel
    : null;

  const parsedMaxCable = Number(raw.maxCableLength);
  const maxCableLength =
    Number.isFinite(parsedMaxCable) && parsedMaxCable > 0
      ? Math.min(999, Math.floor(parsedMaxCable))
      : undefined;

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
    boxes,
    monsters,
    repeaters,
    spoolStands,
    pressurePlates,
    ...(maxCableLength ? { maxCableLength } : {}),
    ...(typeof raw.hardcoreMode === 'boolean'
      ? { hardcoreMode: raw.hardcoreMode }
      : {}),
  };
}

export function decodeLevel(rawInput: string): DecodedLevelResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Введите код уровня (формат CABLIVERY:...)');
  }

  let jsonStr: string;

  const prefixMatch = trimmed.match(/CABLIVERY:([A-Za-z0-9+/=_-]+)/);
  if (prefixMatch) {
    jsonStr = decodeBase64ToUtf8(prefixMatch[1]);
  } else if (trimmed.startsWith('{')) {
    jsonStr = trimmed;
  } else {
    jsonStr = decodeBase64ToUtf8(trimmed);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error(
      'Не удалось прочитать JSON уровня. Проверьте код CABLIVERY:...',
    );
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Неверный формат данных уровня');
  }

  const obj = parsed as Record<string, unknown>;

  if (obj.v === 1 && Array.isArray(obj.t)) {
    const compact = obj as unknown as CompactLevelPayloadV1;
    const rawLevel: LevelData = {
      width: compact.w,
      height: compact.h,
      tiles: (compact.t ?? []).map(([x, y]) => ({ x, y })),
      edges: Array.isArray(compact.e) ? compact.e : [],
      barriers: Array.isArray(compact.br)
        ? compact.br.map(([key, channel]) => ({ key, channel }))
        : [],
      playerStart: Array.isArray(compact.p)
        ? { x: compact.p[0], y: compact.p[1] }
        : null,
      exitPos: Array.isArray(compact.x)
        ? { x: compact.x[0], y: compact.x[1] }
        : null,
      exitChannel: isValidSignalChannel(compact.xc) ? compact.xc : null,
      portalGunPos: Array.isArray(compact.pg)
        ? { x: compact.pg[0], y: compact.pg[1] }
        : null,
      boxes: (compact.b ?? []).map(([x, y, k], idx) => ({
        id: `box-${idx}-${x}-${y}`,
        pos: { x, y },
        kind: k === 'R' ? 'RED' : 'GREEN',
      })),
      monsters: (compact.m ?? []).map(([x, y, d], idx) => ({
        id: `mon-${idx}-${x}-${y}`,
        pos: { x, y },
        dir: SHORT_TO_DIR[d] ?? 'UP_LEFT',
      })),
      repeaters: (compact.r ?? []).map(([x, y]) => ({ x, y })),
      spoolStands: Array.isArray(compact.ss)
        ? compact.ss.map(([x, y]) => ({ x, y }))
        : [],
      pressurePlates: Array.isArray(compact.pp)
        ? compact.pp.map(([x, y, channel]) => ({ pos: { x, y }, channel }))
        : [],
      maxCableLength: compact.mc,
      hardcoreMode: Boolean(compact.hc),
    };

    return {
      title:
        typeof compact.n === 'string' && compact.n.trim()
          ? compact.n.trim()
          : undefined,
      data: sanitizeLevelData(rawLevel),
    };
  }

  if (Array.isArray(obj.tiles)) {
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim()
        : undefined;
    return {
      title,
      data: sanitizeLevelData(obj as unknown as LevelData),
    };
  }

  throw new Error('Неизвестная структура уровня в коде импорта');
}
