import { SupabaseClient, createClient } from '@supabase/supabase-js';
import { CommunityErrorCode } from '../types/game';

/**
 * Таймаут сетевого запроса к Supabase (мс).
 * Бесплатный проект Supabase после 7 дней неактивности может уходить на паузу
 * или долго «просыпаться»: жёсткий предел ожидания защищает мобильный UI от вечного спиннера.
 */
export const SUPABASE_REQUEST_TIMEOUT_MS = 10_000;

/** HTTP-статусы шлюза/прокси, характерные для остановленного или недоступного инстанса Supabase. */
const PAUSED_OR_GATEWAY_STATUSES = new Set([
  502, 503, 504, 520, 521, 522, 523, 524, 530, 540,
]);

/**
 * Типизированная ошибка облачного сервиса комьюнити.
 * Не содержит сырых стектрейсов для показа пользователю — UI переводит `code` через словарь `RU / EN`.
 */
export class CommunityServiceError extends Error {
  readonly code: CommunityErrorCode;

  constructor(code: CommunityErrorCode, message: string) {
    super(message);
    this.name = 'CommunityServiceError';
    this.code = code;
  }
}

function readSupabaseEnv(): { url: string; anonKey: string } {
  const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
  const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  return { url, anonKey };
}

/** Проверяет наличие публичных переменных окружения `EXPO_PUBLIC_SUPABASE_*`. */
export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = readSupabaseEnv();
  return url.length > 0 && anonKey.length > 0;
}

/**
 * Обёртка над глобальным `fetch` с принудительным прерыванием по `AbortController`
 * и распознаванием кодов шлюза при паузе бесплатного проекта Supabase.
 */
async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, SUPABASE_REQUEST_TIMEOUT_MS);

  const externalSignal = init?.signal;
  const handleExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', handleExternalAbort, {
        once: true,
      });
    }
  }

  try {
    const response = await fetch(input, {
      ...init,
      signal: controller.signal,
    });

    if (PAUSED_OR_GATEWAY_STATUSES.has(response.status)) {
      throw new CommunityServiceError(
        'TIMEOUT_OR_PAUSED',
        `Supabase gateway returned HTTP ${response.status}`,
      );
    }

    return response;
  } catch (err) {
    if (err instanceof CommunityServiceError) {
      throw err;
    }
    if (timedOut) {
      throw new CommunityServiceError(
        'TIMEOUT_OR_PAUSED',
        'Превышено время ожидания ответа от Supabase',
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', handleExternalAbort);
    }
  }
}

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

/**
 * Лениво создаёт и переиспользует клиент Supabase без фонового хранения сессий авторизации
 * (голосование и публикация в Cablivery работают анонимно через RLS и RPC).
 * Никогда не роняет приложение на этапе импорта модуля при отсутствии `.env`.
 */
export function getSupabaseClient(): SupabaseClient {
  const { url, anonKey } = readSupabaseEnv();
  if (!url || !anonKey) {
    throw new CommunityServiceError(
      'NOT_CONFIGURED',
      'Переменные EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY не заданы',
    );
  }

  const nextKey = `${url}::${anonKey}`;
  if (!cachedClient || cachedConfigKey !== nextKey) {
    cachedClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: fetchWithTimeout,
      },
    });
    cachedConfigKey = nextKey;
  }

  return cachedClient;
}

/**
 * Преобразует произвольные исключения `fetch`, ошибки PostgREST / RPC и таймауты
 * в предсказуемый `CommunityServiceError` для безопасного показа в UI с кнопкой «Повторить».
 */
export function classifySupabaseError(err: unknown): CommunityServiceError {
  if (err instanceof CommunityServiceError) {
    return err;
  }

  const rawMessage =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message ?? '')
      : String(err ?? '');
  const rawCode =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code: unknown }).code ?? '')
      : '';
  const rawStatus =
    err && typeof err === 'object' && 'status' in err
      ? Number((err as { status: unknown }).status)
      : NaN;

  const combined = `${rawCode} ${rawMessage}`.toLowerCase();

  if (
    PAUSED_OR_GATEWAY_STATUSES.has(rawStatus) ||
    /paused|project_paused|hibernat|sleeping|inactive|timed?\s*out|abort|540|521|522|530|503|504/.test(
      combined,
    )
  ) {
    return new CommunityServiceError(
      'TIMEOUT_OR_PAUSED',
      rawMessage || 'Сервер комьюнити не отвечает или проект на паузе',
    );
  }

  if (
    /network request failed|failed to fetch|networkerror|err_network|enotfound|econnrefused|econnreset|offline|socket|dns/.test(
      combined,
    )
  ) {
    return new CommunityServiceError(
      'NETWORK_ERROR',
      rawMessage || 'Ошибка сетевого подключения к Supabase',
    );
  }

  return new CommunityServiceError(
    'SERVER_ERROR',
    rawMessage || 'Ошибка запроса к серверу комьюнити',
  );
}
