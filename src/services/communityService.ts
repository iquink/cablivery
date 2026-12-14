import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CommunityLevel,
  CommunitySortMode,
  LevelData,
} from '../types/game';
import {
  cropLevelToUsedBounds,
  decodeLevel,
  encodeLevel,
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

/** Список актуальных колонок `public.community_levels` (без удалённой колонки `title`). */
const COMMUNITY_SELECT_COLUMNS =
  'id, level_number, level_code, grid_cols, grid_rows, likes_count, broken_reports_count, created_at';

/**
 * Порог жалоб «непроходимо», начиная с которого фильтр «Скрыть проблемные» отсеивает карту.
 * Прежний порог 5 был недостижим для малого каталога: карты с реальными жалобами оставались
 * в выдаче, и переключатель выглядел неработающим.
 */
export const PROBLEMATIC_REPORTS_THRESHOLD = 1;

/** Ключи `AsyncStorage` для локального учёта голосов и пройденных карт комьюнити на устройстве. */
export const LIKED_LEVELS_STORAGE_KEY = '@cablivery_liked_levels';
export const REPORTED_BROKEN_LEVELS_STORAGE_KEY =
  '@cablivery_reported_broken_levels';
export const COMPLETED_LEVELS_STORAGE_KEY = '@cablivery_completed_levels';

interface CommunityLevelRow {
  readonly id: string | number;
  readonly level_number?: number | string | null;
  readonly level_code: string;
  readonly grid_cols: number;
  readonly grid_rows: number;
  readonly likes_count: number;
  readonly broken_reports_count: number;
  readonly created_at: string;
}

export interface CommunityVoteState {
  readonly likedLevelIds: ReadonlySet<string>;
  readonly reportedBrokenLevelIds: ReadonlySet<string>;
  readonly completedLevelIds: ReadonlySet<string>;
}

/**
 * Формула рейтинга карты для вкладки «Топ» (дизлайков нет, каждая жалоба о непроходимости
 * штрафует рейтинг с весом 4, чтобы сломанные уровни опускались вниз выдачи).
 */
export function computeCommunityScore(
  likesCount: number,
  brokenReportsCount: number,
): number {
  return likesCount - brokenReportsCount * 4;
}

/**
 * Определяет, считается ли уровень «проблемным» для пользовательского фильтра:
 * есть хотя бы `PROBLEMATIC_REPORTS_THRESHOLD` пометок «непроходимо», и жалоб больше, чем лайков.
 */
export function isProblematicCommunityLevel(
  likesCount: number,
  brokenReportsCount: number,
): boolean {
  return (
    brokenReportsCount >= PROBLEMATIC_REPORTS_THRESHOLD &&
    likesCount < brokenReportsCount
  );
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
 * Чистая детерминированная фильтрация и сортировка загруженных карт комьюнити.
 * Вынесена на клиентскую сторону поверх выборки PostgREST, так как выражение
 * `likes_count - broken_reports_count * 4`, фильтр «Избранное» по локальным `likedLevelIds`
 * и сравнение двух колонок `likes_count < broken_reports_count` не поддерживаются стандартными
 * query-параметрами `.order()` / `.lt()` без вычисляемых колонок в БД.
 */
export function sortAndFilterCommunityLevels(
  levels: readonly CommunityLevel[],
  sortMode: CommunitySortMode,
  hideProblematic: boolean,
  locallyReportedIds?: ReadonlySet<string>,
  likedLevelIds?: ReadonlySet<string>,
): CommunityLevel[] {
  let filtered =
    sortMode === 'FAVORITES'
      ? levels.filter((item) => likedLevelIds?.has(item.id) ?? false)
      : [...levels];

  // Карту, которую пользователь сам пометил «непроходимо», скрываем сразу: серверный счётчик
  // обновится только при следующей загрузке каталога, а владелец жалобы уже вынес вердикт.
  if (hideProblematic) {
    filtered = filtered.filter(
      (item) =>
        !locallyReportedIds?.has(item.id) &&
        !isProblematicCommunityLevel(
          item.likesCount,
          item.brokenReportsCount,
        ),
    );
  }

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
    (typeof row.id !== 'string' && typeof row.id !== 'number') ||
    typeof row.level_code !== 'string'
  ) {
    return null;
  }

  try {
    const decoded = decodeLevel(row.level_code);
    const check = validateLevelForPlay(decoded.data);
    if (!check.valid) {
      return null;
    }

    const croppedData = cropLevelToUsedBounds(decoded.data);
    const levelNumber = parseLevelNumber(row.level_number);
    const likesCount = Math.max(0, Math.floor(Number(row.likes_count) || 0));
    const brokenReportsCount = Math.max(
      0,
      Math.floor(Number(row.broken_reports_count) || 0),
    );
    const gridCols = croppedData.width;
    const gridRows = croppedData.height;

    return {
      id: String(row.id),
      rpcId: row.id,
      levelNumber,
      levelCode: row.level_code,
      levelData: croppedData,
      gridCols,
      gridRows,
      likesCount,
      brokenReportsCount,
      score: computeCommunityScore(likesCount, brokenReportsCount),
      createdAt:
        typeof row.created_at === 'string' && row.created_at
          ? row.created_at
          : new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

/** Загружает каталог уровней из `public.community_levels` с порядковыми номерами `level_number` из БД. */
export async function fetchCommunityLevels(options?: {
  readonly sortMode?: CommunitySortMode;
  readonly hideProblematic?: boolean;
  readonly limit?: number;
  readonly includeIds?: readonly string[];
}): Promise<CommunityLevel[]> {
  const sortMode = options?.sortMode ?? 'NEW';
  const hideProblematic = options?.hideProblematic ?? false;
  const limit = options?.limit ?? 120;

  try {
    const client = getSupabaseClient();
    let query = client
      .from(COMMUNITY_LEVELS_TABLE)
      .select(COMMUNITY_SELECT_COLUMNS);

    if (sortMode === 'TOP') {
      query = query
        .order('likes_count', { ascending: false })
        .order('level_number', { ascending: false })
        .limit(Math.max(limit, 200));
    } else {
      query = query.order('level_number', { ascending: false }).limit(limit);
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
      hideProblematic,
    );
  } catch (err) {
    throw classifySupabaseError(err);
  }
}

/**
 * Загружает одну карту комьюнити по её первичному ключу `<id>` (для открытия по deep-link `cablivery://community/<id>`).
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
    if (!mapped) {
      throw new CommunityServiceError(
        'INVALID_LEVEL',
        'Код уровня комьюнити повреждён',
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
 * обрезает внешние пустые поля, вычисляет `grid_cols` / `grid_rows` и публикует запись
 * в `public.community_levels` (порядковый номер `level_number` присваивается базой данных).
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

  // Обрезаем внешние пустые клетки и кодируем уровень без свободного текстового названия,
  // чтобы `grid_cols` / `grid_rows` и `level_code` в БД не содержали пользовательских строк.
  const croppedData = cropLevelToUsedBounds(decodedData);
  const canonicalCode = encodeLevel(croppedData);
  const gridCols = croppedData.width;
  const gridRows = croppedData.height;

  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from(COMMUNITY_LEVELS_TABLE)
      .insert({
        level_code: canonicalCode,
        grid_cols: gridCols,
        grid_rows: gridRows,
        likes_count: 0,
        broken_reports_count: 0,
      })
      .select(COMMUNITY_SELECT_COLUMNS)
      .single();

    if (error) {
      throw classifySupabaseError(error);
    }

    const mapped = data
      ? mapRowToCommunityLevel(data as CommunityLevelRow)
      : null;
    if (mapped) {
      return mapped;
    }

    const fallbackId = `published-${Date.now()}`;
    return {
      id: fallbackId,
      rpcId: fallbackId,
      levelNumber: null,
      levelCode: canonicalCode,
      levelData: croppedData,
      gridCols,
      gridRows,
      likesCount: 0,
      brokenReportsCount: 0,
      score: 0,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    throw classifySupabaseError(err);
  }
}

// ============================================================================
// Локальный учёт голосов в AsyncStorage с защитой от гонок и повторных кликов
// ============================================================================

let voteStorageQueue: Promise<unknown> = Promise.resolve();
const inFlightLikeIds = new Set<string>();
const inFlightBrokenIds = new Set<string>();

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

/** Читает из `AsyncStorage` множества лайкнутых, помеченных непроходимыми и пройденных карт комьюнити. */
export async function getCommunityVoteState(): Promise<CommunityVoteState> {
  const [likedLevelIds, reportedBrokenLevelIds, completedLevelIds] =
    await Promise.all([
      readIdSet(LIKED_LEVELS_STORAGE_KEY),
      readIdSet(REPORTED_BROKEN_LEVELS_STORAGE_KEY),
      readIdSet(COMPLETED_LEVELS_STORAGE_KEY),
    ]);
  return { likedLevelIds, reportedBrokenLevelIds, completedLevelIds };
}

/** Сохраняет идентификатор пройденного уровня комьюнити в `completedLevelIds` (`AsyncStorage`). */
export async function markCommunityLevelCompleted(
  levelId: string,
): Promise<ReadonlySet<string>> {
  return addIdToStoredSet(COMPLETED_LEVELS_STORAGE_KEY, String(levelId));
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

/**
 * Отправляет жалобу «Непроходимо» через RPC `report_level_broken({ p_level_id })`,
 * блокируя параллельные и повторные отправки с одного устройства через память и `AsyncStorage`.
 */
export async function reportCommunityLevelBroken(
  target: Pick<CommunityLevel, 'id' | 'rpcId'>,
): Promise<{ readonly alreadyReported: boolean }> {
  const normId = String(target.id);
  if (inFlightBrokenIds.has(normId)) {
    return { alreadyReported: true };
  }

  const existingReports = await readIdSet(REPORTED_BROKEN_LEVELS_STORAGE_KEY);
  if (existingReports.has(normId)) {
    return { alreadyReported: true };
  }

  inFlightBrokenIds.add(normId);
  try {
    const client = getSupabaseClient();
    const { error } = await client.rpc('report_level_broken', {
      p_level_id: target.rpcId,
    });
    if (error) {
      throw classifySupabaseError(error);
    }

    await addIdToStoredSet(REPORTED_BROKEN_LEVELS_STORAGE_KEY, normId);
    return { alreadyReported: false };
  } catch (err) {
    throw classifySupabaseError(err);
  } finally {
    inFlightBrokenIds.delete(normId);
  }
}
