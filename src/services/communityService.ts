import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CommunityLevel,
  CommunitySortMode,
  LevelData,
} from '../types/game';
import {
  LEVEL_CODEC_VERSION,
  MAX_GRID_SIZE,
  MAX_MAX_UNDOS,
  MIN_MAX_UNDOS,
  createGameStateFromLevel,
  decodeBase64ToUtf8,
  decodeLevel,
  encodeLevel,
  hasTile,
  isInBounds,
  normalizeLevelWithExpansionMargin,
  parseEdgeKey,
  samePos,
  validateLevelForPlay,
} from '../core';
import {
  CommunityServiceError,
  classifySupabaseError,
  getSupabaseClient,
} from './supabaseClient';

/** Имя таблицы уровней комьюнити в схеме `public` Supabase. */
export const COMMUNITY_LEVELS_TABLE = 'community_levels';

/** Префикс внутренних deep-link ссылок на уровни комьюнити. */
export const COMMUNITY_DEEP_LINK_PREFIX = 'cablivery://community/';

/** Допустимые границы сетки облачной карты (`2..20`) при валидации записей из БД. */
export const CLOUD_LEVEL_MIN_GRID = 2;
export const CLOUD_LEVEL_MAX_GRID = MAX_GRID_SIZE;
/** Защита от чрезмерно длинных/битых строк `level_code`, способных повесить декодер. */
const MAX_CLOUD_LEVEL_CODE_LENGTH = 32_768;

/** Формирует внутреннюю ссылку вида `cablivery://community/<id>` для системного меню Share. */
export function buildCommunityLevelDeepLink(levelId: string): string {
  return `${COMMUNITY_DEEP_LINK_PREFIX}${encodeURIComponent(String(levelId).trim())}`;
}

/**
 * Извлекает `<id>` уровня из входящего URL вида `cablivery://community/<id>`.
 * Безопасно игнорирует посторонние схемы, query-параметры и пустые сегменты.
 */
export function parseCommunityLevelDeepLink(
  rawUrl: string | null | undefined,
): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  const match = trimmed.match(/^cablivery:\/\/\/?community\/([^/?#\s]+)/i);
  if (!match || !match[1]) {
    return null;
  }
  try {
    const decoded = decodeURIComponent(match[1]).trim();
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

/** Список актуальных колонок `public.community_levels`. */
const COMMUNITY_SELECT_COLUMNS =
  'id, level_number, level_code, grid_cols, grid_rows, likes_count, completions_count, created_at';

/** Ключи `AsyncStorage` для локального учёта лайков и пройденных карт комьюнити на устройстве. */
export const LIKED_LEVELS_STORAGE_KEY = '@cablivery_liked_levels';
export const COMPLETED_LEVELS_STORAGE_KEY = '@cablivery_completed_levels';

interface CommunityLevelRow {
  readonly id: string | number;
  readonly level_number?: number | string | null;
  readonly level_code: string;
  readonly grid_cols: number;
  readonly grid_rows: number;
  readonly likes_count: number;
  readonly completions_count?: number | string | null;
  readonly created_at: string;
}

export interface CommunityVoteState {
  readonly likedLevelIds: ReadonlySet<string>;
  readonly completedLevelIds: ReadonlySet<string>;
}

/**
 * Рейтинг карты для вкладки «Топ»: сумма лайков и уникальных прохождений (`likesCount + completionsCount`).
 */
export function computeCommunityScore(
  likesCount: number,
  completionsCount: number,
): number {
  return likesCount + completionsCount;
}

function parseTimestamp(iso: string): number {
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : 0;
}

function parseLevelNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') {
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return Math.floor(parsed);
}

function parseNonNegativeInt(raw: unknown): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }
  return Math.floor(parsed);
}

function isValidGridDim(val: unknown): val is number {
  return (
    typeof val === 'number' &&
    Number.isInteger(val) &&
    val >= CLOUD_LEVEL_MIN_GRID &&
    val <= CLOUD_LEVEL_MAX_GRID
  );
}

function isIntTupleInBounds(
  tuple: unknown,
  width: number,
  height: number,
): boolean {
  if (!Array.isArray(tuple) || tuple.length < 2) {
    return false;
  }
  const x = tuple[0];
  const y = tuple[1];
  return (
    typeof x === 'number' &&
    typeof y === 'number' &&
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    x < width &&
    y >= 0 &&
    y < height
  );
}

/**
 * Возвращает отображаемый номер карты сообщества (`#1`, `#2`, ...) на основе `level_number` из БД.
 * При отсутствии `levelNumber` безопасно формирует компактный фолбэк по UUID `id`.
 */
export function formatCommunityLevelLabel(
  level: Pick<CommunityLevel, 'id' | 'levelNumber'>,
): string {
  if (
    typeof level.levelNumber === 'number' &&
    Number.isFinite(level.levelNumber) &&
    level.levelNumber > 0
  ) {
    return `#${Math.floor(level.levelNumber)}`;
  }
  const compact = String(level.id)
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase();
  return `#${compact || '1'}`;
}

/**
 * Безопасная строгая валидация облачного `level_code` и структуры уровня в `try / catch`.
 *
 * Почему недостаточно одного `decodeLevel`:
 * `sanitizeLevelData` внутри `decodeLevel` мягко зажимает размеры и отбрасывает битые объекты,
 * чтобы не ломать ручной ввод. Для облачной БД требуется строгий контроль:
 * - размеры сетки в диапазоне `2..20` (как в payload `w/h`, так и после обрезки);
 * - целочисленные координаты в пределах поля для всех плиток, старта, выхода и сущностей;
 * - наличие обязательных элементов (`playerStart`, `exitPos` на плитках, не совпадают);
 * - контрольный запуск `createGameStateFromLevel` без исключений.
 */
export function validateCloudLevelCode(
  levelCode: unknown,
  rowGridCols?: unknown,
  rowGridRows?: unknown,
): { readonly ok: true; readonly data: LevelData } | { readonly ok: false } {
  try {
    if (
      typeof levelCode !== 'string' ||
      levelCode.trim().length === 0 ||
      levelCode.length > MAX_CLOUD_LEVEL_CODE_LENGTH
    ) {
      return { ok: false };
    }

    // Если в строке БД переданы `grid_cols`/`grid_rows`, сразу проверяем диапазон `2..20`
    if (rowGridCols !== undefined && rowGridCols !== null) {
      const cols = Number(rowGridCols);
      if (!isValidGridDim(cols)) {
        return { ok: false };
      }
    }
    if (rowGridRows !== undefined && rowGridRows !== null) {
      const rows = Number(rowGridRows);
      if (!isValidGridDim(rows)) {
        return { ok: false };
      }
    }

    // Проверяем сырой JSON до мягкого санитайзера, чтобы отловить подменённые размеры и координаты
    const trimmed = levelCode.trim();
    const prefixMatch = trimmed.match(/^CABLIVERY:([A-Za-z0-9+/=_-]+)$/);
    if (!prefixMatch || !prefixMatch[1]) {
      return { ok: false };
    }

    const jsonStr = decodeBase64ToUtf8(prefixMatch[1]);
    const parsed: unknown = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false };
    }
    const obj = parsed as Record<string, unknown>;
    if (
      obj.v !== LEVEL_CODEC_VERSION ||
      !isValidGridDim(obj.w) ||
      !isValidGridDim(obj.h) ||
      typeof obj.uu !== 'boolean' ||
      typeof obj.mu !== 'number' ||
      !Number.isInteger(obj.mu) ||
      obj.mu < MIN_MAX_UNDOS ||
      obj.mu > MAX_MAX_UNDOS
    ) {
      return { ok: false };
    }
    const rawW = obj.w;
    const rawH = obj.h;

    if (!Array.isArray(obj.t) || obj.t.length < 2 || obj.t.length > rawW * rawH) {
      return { ok: false };
    }
    for (const tileTuple of obj.t) {
      if (!isIntTupleInBounds(tileTuple, rawW, rawH)) {
        return { ok: false };
      }
    }
    if (
      !isIntTupleInBounds(obj.p, rawW, rawH) ||
      !isIntTupleInBounds(obj.x, rawW, rawH)
    ) {
      return { ok: false };
    }

    const decoded = decodeLevel(trimmed);
    const playCheck = validateLevelForPlay(decoded.data);
    if (!playCheck.valid) {
      return { ok: false };
    }

    const normalized = normalizeLevelWithExpansionMargin(decoded.data);
    if (
      !isValidGridDim(normalized.width) ||
      !isValidGridDim(normalized.height)
    ) {
      return { ok: false };
    }
    if (
      !normalized.playerStart ||
      !normalized.exitPos ||
      !isInBounds(normalized.playerStart, normalized.width, normalized.height) ||
      !isInBounds(normalized.exitPos, normalized.width, normalized.height) ||
      !hasTile(normalized.tiles, normalized.playerStart) ||
      !hasTile(normalized.tiles, normalized.exitPos) ||
      samePos(normalized.playerStart, normalized.exitPos)
    ) {
      return { ok: false };
    }

    for (const tile of normalized.tiles) {
      if (
        !Number.isInteger(tile.x) ||
        !Number.isInteger(tile.y) ||
        !isInBounds(tile, normalized.width, normalized.height)
      ) {
        return { ok: false };
      }
    }
    for (const edgeKey of normalized.edges) {
      const pair = parseEdgeKey(edgeKey);
      if (
        !pair ||
        !isInBounds(pair[0], normalized.width, normalized.height) ||
        !isInBounds(pair[1], normalized.width, normalized.height)
      ) {
        return { ok: false };
      }
    }

    // Контрольная инициализация игрового состояния: ловит любые структурные аномалии до рендера
    const testState = createGameStateFromLevel(normalized);
    if (!testState || testState.tiles.length < 2) {
      return { ok: false };
    }

    return { ok: true, data: normalized };
  } catch {
    return { ok: false };
  }
}

/**
 * Повторно проверяет облачную запись перед открытием предпросмотра или запуском раунда `PLAY`.
 */
export function validateCloudLevelForOpen(
  item: Pick<CommunityLevel, 'isValid' | 'levelCode' | 'gridCols' | 'gridRows'>,
): { readonly ok: true; readonly data: LevelData } | { readonly ok: false } {
  if (!item.isValid) {
    return { ok: false };
  }
  return validateCloudLevelCode(item.levelCode, item.gridCols, item.gridRows);
}

/**
 * Чистая детерминированная фильтрация и сортировка загруженных карт комьюнити:
 * - `NEW`: по дате добавления (`created_at desc`, при равенстве — `level_number desc`);
 * - `TOP`: по сумме лайков и уникальных прохождений (`likesCount + completionsCount` desc,
 *   при равенстве — `created_at desc`);
 * - `FAVORITES`: только лайкнутые на текущем устройстве (`likedLevelIds`), по дате добавления.
 */
export function sortAndFilterCommunityLevels(
  levels: readonly CommunityLevel[],
  sortMode: CommunitySortMode,
  likedLevelIds?: ReadonlySet<string>,
): CommunityLevel[] {
  const filtered =
    sortMode === 'FAVORITES'
      ? levels.filter((item) => likedLevelIds?.has(item.id) ?? false)
      : [...levels];

  filtered.sort((a, b) => {
    if (sortMode === 'TOP' && b.score !== a.score) {
      return b.score - a.score;
    }
    const tsDiff = parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt);
    if (tsDiff !== 0) return tsDiff;
    return (b.levelNumber ?? 0) - (a.levelNumber ?? 0);
  });

  return filtered;
}

function mapRowToCommunityLevel(row: CommunityLevelRow): CommunityLevel | null {
  if (
    !row ||
    (typeof row.id !== 'string' && typeof row.id !== 'number')
  ) {
    return null;
  }

  const levelNumber = parseLevelNumber(row.level_number);
  const likesCount = parseNonNegativeInt(row.likes_count);
  const completionsCount = parseNonNegativeInt(row.completions_count);
  const createdAt =
    typeof row.created_at === 'string' && row.created_at
      ? row.created_at
      : new Date(0).toISOString();
  const rawCode = typeof row.level_code === 'string' ? row.level_code : '';

  const validation = validateCloudLevelCode(
    rawCode,
    row.grid_cols,
    row.grid_rows,
  );

  if (validation.ok) {
    return {
      id: String(row.id),
      rpcId: row.id,
      levelNumber,
      levelCode: rawCode,
      levelData: validation.data,
      isValid: true,
      gridCols: validation.data.width,
      gridRows: validation.data.height,
      likesCount,
      completionsCount,
      score: computeCommunityScore(likesCount, completionsCount),
      createdAt,
    };
  }

  // Повреждённую запись не роняем — помечаем `isValid: false`, чтобы в списке/превью
  // заблокировать запуск и показать понятную ошибку с безопасным выходом.
  return {
    id: String(row.id),
    rpcId: row.id,
    levelNumber,
    levelCode: rawCode,
    levelData: null,
    isValid: false,
    gridCols: parseNonNegativeInt(row.grid_cols),
    gridRows: parseNonNegativeInt(row.grid_rows),
    likesCount,
    completionsCount,
    score: computeCommunityScore(likesCount, completionsCount),
    createdAt,
  };
}

/** Загружает каталог уровней из `public.community_levels` с порядковыми номерами `level_number` из БД. */
export async function fetchCommunityLevels(options?: {
  readonly sortMode?: CommunitySortMode;
  readonly limit?: number;
  readonly includeIds?: readonly string[];
}): Promise<CommunityLevel[]> {
  const sortMode = options?.sortMode ?? 'NEW';
  const limit = options?.limit ?? 120;

  try {
    const client = getSupabaseClient();
    let query = client
      .from(COMMUNITY_LEVELS_TABLE)
      .select(COMMUNITY_SELECT_COLUMNS);

    if (sortMode === 'TOP') {
      query = query
        .order('likes_count', { ascending: false })
        .order('completions_count', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(Math.max(limit, 200));
    } else {
      query = query
        .order('created_at', { ascending: false })
        .order('level_number', { ascending: false })
        .limit(limit);
    }

    const { data, error } = await query;
    if (error) {
      throw classifySupabaseError(error);
    }

    const mappedById = new Map<string, CommunityLevel>();
    for (const rawRow of (data ?? []) as CommunityLevelRow[]) {
      const parsed = mapRowToCommunityLevel(rawRow);
      if (parsed) {
        mappedById.set(parsed.id, parsed);
      }
    }

    // Догружаем лайкнутые уровни, если они не попали в верхнее окно выборки
    const missingLikedIds = (options?.includeIds ?? []).filter(
      (id) => id.trim().length > 0 && !mappedById.has(id),
    );
    if (missingLikedIds.length > 0) {
      const { data: extraRows } = await client
        .from(COMMUNITY_LEVELS_TABLE)
        .select(COMMUNITY_SELECT_COLUMNS)
        .in('id', missingLikedIds);

      for (const rawRow of (extraRows ?? []) as CommunityLevelRow[]) {
        const parsed = mapRowToCommunityLevel(rawRow);
        if (parsed) {
          mappedById.set(parsed.id, parsed);
        }
      }
    }

    return sortAndFilterCommunityLevels(
      Array.from(mappedById.values()),
      sortMode,
    );
  } catch (err) {
    throw classifySupabaseError(err);
  }
}

/**
 * Загружает одну карту комьюнити по её первичному ключу `<id>` (для открытия по deep-link `cablivery://community/<id>`).
 * Если запись не проходит строгую валидацию (`2..20`, координаты, обязательные элементы),
 * выбрасывает `CommunityServiceError('CORRUPTED_LEVEL')` без падения приложения.
 */
export async function fetchCommunityLevelById(
  levelId: string,
): Promise<CommunityLevel> {
  const cleanId = levelId.trim();
  if (!cleanId) {
    throw new CommunityServiceError(
      'LEVEL_NOT_FOUND',
      'Уровень комьюнити не найден',
    );
  }

  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from(COMMUNITY_LEVELS_TABLE)
      .select(COMMUNITY_SELECT_COLUMNS)
      .eq('id', cleanId)
      .maybeSingle();

    if (error) {
      if (String(error.code) === '22P02') {
        throw new CommunityServiceError(
          'LEVEL_NOT_FOUND',
          'Уровень комьюнити не найден',
        );
      }
      throw classifySupabaseError(error);
    }

    if (!data) {
      throw new CommunityServiceError(
        'LEVEL_NOT_FOUND',
        'Уровень комьюнити не найден',
      );
    }

    const mapped = mapRowToCommunityLevel(data as CommunityLevelRow);
    if (!mapped || !mapped.isValid || !mapped.levelData) {
      throw new CommunityServiceError(
        'CORRUPTED_LEVEL',
        'Код уровня комьюнити повреждён или содержит некорректную геометрию',
      );
    }

    return mapped;
  } catch (err) {
    throw classifySupabaseError(err);
  }
}

export interface PublishCommunityLevelInput {
  readonly level?: LevelData;
  readonly levelCode?: string;
}

/**
 * Проверяет целостность и проходимость базовых точек уровня через `decodeLevel` + `validateLevelForPlay`,
 * обрезает внешние пустые поля, проверяет габариты `2..20` и публикует запись в `public.community_levels`
 * с нулевыми счётчиками `likes_count: 0`, `completions_count: 0` (порядковый номер `level_number` задаёт БД).
 */
export async function publishCommunityLevel(
  input: PublishCommunityLevelInput,
): Promise<CommunityLevel> {
  let candidateCode: string;
  if (input.level) {
    candidateCode = encodeLevel(input.level);
  } else if (input.levelCode && input.levelCode.trim().length > 0) {
    candidateCode = input.levelCode.trim();
  } else {
    throw new CommunityServiceError('INVALID_LEVEL', 'Отсутствуют данные уровня');
  }

  let decodedData: LevelData;
  try {
    const decoded = decodeLevel(candidateCode);
    const playCheck = validateLevelForPlay(decoded.data);
    if (!playCheck.valid) {
      throw new CommunityServiceError(
        'INVALID_LEVEL',
        playCheck.reason ?? 'Уровень не готов к публикации',
      );
    }
    decodedData = decoded.data;
  } catch (err) {
    if (err instanceof CommunityServiceError) {
      throw err;
    }
    throw new CommunityServiceError(
      'INVALID_LEVEL',
      'Код уровня не прошёл проверку целостности',
    );
  }

  // Нормализуем сетку с буферным запасом `+1` клетка для экспансии и кодируем без свободного названия,
  // чтобы `grid_cols` / `grid_rows` и `level_code` в БД сохраняли место для расширения при копировании.
  const normalizedData = normalizeLevelWithExpansionMargin(decodedData);
  const canonicalCode = encodeLevel(normalizedData);
  const strictCheck = validateCloudLevelCode(
    canonicalCode,
    normalizedData.width,
    normalizedData.height,
  );
  if (!strictCheck.ok) {
    throw new CommunityServiceError(
      'INVALID_LEVEL',
      'Размер поля должен быть в пределах 2×2..20×20 с корректными стартом и выходом',
    );
  }

  const gridCols = strictCheck.data.width;
  const gridRows = strictCheck.data.height;

  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from(COMMUNITY_LEVELS_TABLE)
      .insert({
        level_code: canonicalCode,
        grid_cols: gridCols,
        grid_rows: gridRows,
        likes_count: 0,
        completions_count: 0,
      })
      .select(COMMUNITY_SELECT_COLUMNS)
      .single();

    if (error) {
      throw classifySupabaseError(error);
    }

    const mapped = data
      ? mapRowToCommunityLevel(data as CommunityLevelRow)
      : null;
    if (mapped && mapped.isValid) {
      return mapped;
    }

    const fallbackId = `published-${Date.now()}`;
    return {
      id: fallbackId,
      rpcId: fallbackId,
      levelNumber: null,
      levelCode: canonicalCode,
      levelData: strictCheck.data,
      isValid: true,
      gridCols,
      gridRows,
      likesCount: 0,
      completionsCount: 0,
      score: 0,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    throw classifySupabaseError(err);
  }
}

// ============================================================================
// Локальный учёт лайков и уникальных прохождений в AsyncStorage (защита от гонок)
// ============================================================================

let voteStorageQueue: Promise<unknown> = Promise.resolve();
const inFlightLikeIds = new Set<string>();
const inFlightCompletionIds = new Set<string>();

function runVoteSerialized<T>(op: () => Promise<T>): Promise<T> {
  const next = voteStorageQueue.then(op, op);
  voteStorageQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

async function readIdSet(storageKey: string): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    if (!raw) return new Set<string>();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set<string>();
    return new Set(
      parsed
        .filter(
          (item): item is string | number =>
            typeof item === 'string' || typeof item === 'number',
        )
        .map((item) => String(item)),
    );
  } catch {
    return new Set<string>();
  }
}

async function addIdToStoredSet(
  storageKey: string,
  levelId: string,
): Promise<Set<string>> {
  return runVoteSerialized(async () => {
    const current = await readIdSet(storageKey);
    current.add(levelId);
    await AsyncStorage.setItem(storageKey, JSON.stringify(Array.from(current)));
    return current;
  });
}

/** Читает из `AsyncStorage` множества лайкнутых и пройденных карт комьюнити. */
export async function getCommunityVoteState(): Promise<CommunityVoteState> {
  const [likedLevelIds, completedLevelIds] = await Promise.all([
    readIdSet(LIKED_LEVELS_STORAGE_KEY),
    readIdSet(COMPLETED_LEVELS_STORAGE_KEY),
  ]);
  return { likedLevelIds, completedLevelIds };
}

/**
 * Фиксирует первую победу (`VICTORY`) на уровне комьюнити на текущем устройстве:
 * записывает `id` в локальный список `completedLevelIds` и один раз вызывает
 * `supabase.rpc('increment_level_completion', { p_level_id })`.
 * При повторной победе на том же устройстве счётчик в БД не накручивается.
 */
export async function completeCommunityLevel(
  target: Pick<CommunityLevel, 'id' | 'rpcId'>,
): Promise<{
  readonly alreadyCompleted: boolean;
  readonly remoteIncremented: boolean;
}> {
  const normId = String(target.id);
  if (inFlightCompletionIds.has(normId)) {
    return { alreadyCompleted: true, remoteIncremented: false };
  }

  const existingCompleted = await readIdSet(COMPLETED_LEVELS_STORAGE_KEY);
  if (existingCompleted.has(normId)) {
    return { alreadyCompleted: true, remoteIncremented: false };
  }

  inFlightCompletionIds.add(normId);
  try {
    await addIdToStoredSet(COMPLETED_LEVELS_STORAGE_KEY, normId);
    let remoteIncremented = false;
    try {
      const client = getSupabaseClient();
      const { error } = await client.rpc('increment_level_completion', {
        p_level_id: target.rpcId,
      });
      if (!error) {
        remoteIncremented = true;
      }
    } catch {
      // Отсутствие сети не мешает сохранить локальную отметку «Пройдено» на устройстве
    }
    return { alreadyCompleted: false, remoteIncremented };
  } finally {
    inFlightCompletionIds.delete(normId);
  }
}

/**
 * Отправляет лайк уровня через RPC `increment_level_like({ p_level_id })`,
 * блокируя параллельные и повторные нажатия с одного устройства через память и `AsyncStorage`.
 */
export async function likeCommunityLevel(
  target: Pick<CommunityLevel, 'id' | 'rpcId'>,
): Promise<{ readonly alreadyLiked: boolean }> {
  const normId = String(target.id);
  if (inFlightLikeIds.has(normId)) {
    return { alreadyLiked: true };
  }

  const existingLikes = await readIdSet(LIKED_LEVELS_STORAGE_KEY);
  if (existingLikes.has(normId)) {
    return { alreadyLiked: true };
  }

  inFlightLikeIds.add(normId);
  try {
    const client = getSupabaseClient();
    const { error } = await client.rpc('increment_level_like', {
      p_level_id: target.rpcId,
    });
    if (error) {
      throw classifySupabaseError(error);
    }

    await addIdToStoredSet(LIKED_LEVELS_STORAGE_KEY, normId);
    return { alreadyLiked: false };
  } catch (err) {
    throw classifySupabaseError(err);
  } finally {
    inFlightLikeIds.delete(normId);
  }
}
