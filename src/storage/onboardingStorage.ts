import AsyncStorage from '@react-native-async-storage/async-storage';

/** Ключ хранения просмотренных экранов онбординга в `AsyncStorage`. */
export const ONBOARDING_STORAGE_KEY = '@cablivery_onboarding_v1';

export type OnboardingTipKind =
  | 'SWIPE'
  | 'EXIT_SERVER'
  | 'CAMERA'
  | 'SPOOL'
  | 'CRATE'
  | 'PORTAL_GUN'
  | 'NINJA';

/**
 * Единая переиспользуемая константа скорости анимаций всех подсказок и мини-плееров
 * (`< 1` — медленнее базовой скорости; применяется во всех сценах онбординга
 * и пульсации стрелок первого хода на поле).
 */
export const ONBOARDING_ANIMATION_SPEED = 0.6;

/** Базовые длительности одного цикла сцен мини-плеера (мс при скорости `1.0`). */
export const ONBOARDING_BASE_LOOP_MS: Readonly<Record<OnboardingTipKind, number>> = {
  SWIPE: 4000,
  EXIT_SERVER: 3800,
  CAMERA: 3800,
  SPOOL: 6400,
  CRATE: 5600,
  PORTAL_GUN: 4400,
  NINJA: 6400,
};

/** Итоговая длительность одного цикла сцены с учётом `ONBOARDING_ANIMATION_SPEED`. */
export function getOnboardingLoopDurationMs(kind: OnboardingTipKind): number {
  return Math.round(ONBOARDING_BASE_LOOP_MS[kind] / ONBOARDING_ANIMATION_SPEED);
}

/** Фиксированный порядок сцен в карусели «Как играть» (кнопка `?`). */
export const ONBOARDING_CAROUSEL_ORDER: readonly OnboardingTipKind[] = [
  'SWIPE',
  'EXIT_SERVER',
  'CAMERA',
  'SPOOL',
  'CRATE',
  'PORTAL_GUN',
  'NINJA',
];

export interface OnboardingState {
  readonly seenSwipe: boolean;
  readonly seenExitServer: boolean;
  readonly seenCamera: boolean;
  readonly seenSpool: boolean;
  readonly seenCrate: boolean;
  readonly seenPortalGun: boolean;
  readonly seenNinja: boolean;
}

export const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  seenSwipe: false,
  seenExitServer: false,
  seenCamera: false,
  seenSpool: false,
  seenCrate: false,
  seenPortalGun: false,
  seenNinja: false,
};

let onboardingQueue: Promise<unknown> = Promise.resolve();

function runOnboardingSerialized<T>(op: () => Promise<T>): Promise<T> {
  const next = onboardingQueue.then(op, op);
  onboardingQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function sanitizeOnboardingState(raw: unknown): OnboardingState {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_ONBOARDING_STATE;
  }
  const obj = raw as Record<string, unknown>;
  return {
    seenSwipe: Boolean(obj.seenSwipe),
    seenExitServer: Boolean(obj.seenExitServer),
    seenCamera: Boolean(obj.seenCamera),
    seenSpool: Boolean(obj.seenSpool),
    seenCrate: Boolean(obj.seenCrate),
    seenPortalGun: Boolean(obj.seenPortalGun),
    seenNinja: Boolean(obj.seenNinja),
  };
}

/** Загружает флаги просмотренных мини-плееров онбординга из `AsyncStorage`. */
export async function loadOnboardingState(): Promise<OnboardingState> {
  return runOnboardingSerialized(async () => {
    try {
      const raw = await AsyncStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (!raw) {
        return DEFAULT_ONBOARDING_STATE;
      }
      return sanitizeOnboardingState(JSON.parse(raw));
    } catch {
      return DEFAULT_ONBOARDING_STATE;
    }
  });
}

/** Возвращает новое состояние с отмеченным как просмотренный `kind`. */
export function withOnboardingSeen(
  state: OnboardingState,
  kind: OnboardingTipKind,
): OnboardingState {
  switch (kind) {
    case 'SWIPE':
      return state.seenSwipe ? state : { ...state, seenSwipe: true };
    case 'EXIT_SERVER':
      return state.seenExitServer ? state : { ...state, seenExitServer: true };
    case 'CAMERA':
      return state.seenCamera ? state : { ...state, seenCamera: true };
    case 'SPOOL':
      return state.seenSpool ? state : { ...state, seenSpool: true };
    case 'CRATE':
      return state.seenCrate ? state : { ...state, seenCrate: true };
    case 'PORTAL_GUN':
      return state.seenPortalGun ? state : { ...state, seenPortalGun: true };
    case 'NINJA':
      return state.seenNinja ? state : { ...state, seenNinja: true };
  }
}

/** Возвращает новое состояние с отмеченными как просмотренные всеми элементами очереди `kinds`. */
export function withOnboardingSeenMany(
  state: OnboardingState,
  kinds: readonly OnboardingTipKind[],
): OnboardingState {
  let next = state;
  for (const kind of kinds) {
    next = withOnboardingSeen(next, kind);
  }
  return next;
}

/** Проверяет, был ли уже показан мини-плеер указанного типа. */
export function isOnboardingSeen(
  state: OnboardingState,
  kind: OnboardingTipKind,
): boolean {
  switch (kind) {
    case 'SWIPE':
      return state.seenSwipe;
    case 'EXIT_SERVER':
      return state.seenExitServer;
    case 'CAMERA':
      return state.seenCamera;
    case 'SPOOL':
      return state.seenSpool;
    case 'CRATE':
      return state.seenCrate;
    case 'PORTAL_GUN':
      return state.seenPortalGun;
    case 'NINJA':
      return state.seenNinja;
  }
}

/** Асинхронно сохраняет отметки о просмотре нескольких мини-плееров онбординга за одну запись. */
export async function markOnboardingTipsSeen(
  kinds: readonly OnboardingTipKind[],
): Promise<OnboardingState> {
  return runOnboardingSerialized(async () => {
    let current = DEFAULT_ONBOARDING_STATE;
    try {
      const raw = await AsyncStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (raw) {
        current = sanitizeOnboardingState(JSON.parse(raw));
      }
    } catch {
      current = DEFAULT_ONBOARDING_STATE;
    }

    const updated = withOnboardingSeenMany(current, kinds);
    if (updated === current) {
      return current;
    }
    try {
      await AsyncStorage.setItem(
        ONBOARDING_STORAGE_KEY,
        JSON.stringify(updated),
      );
    } catch {
      // Ошибка записи не должна прерывать игровую сессию
    }
    return updated;
  });
}

/** Асинхронно сохраняет отметку о просмотре мини-плеера онбординга в `AsyncStorage`. */
export async function markOnboardingTipSeen(
  kind: OnboardingTipKind,
): Promise<OnboardingState> {
  return markOnboardingTipsSeen([kind]);
}
