import AsyncStorage from '@react-native-async-storage/async-storage';

/** Ключ хранения просмотренных экранов онбординга в `AsyncStorage`. */
export const ONBOARDING_STORAGE_KEY = '@cablivery_onboarding_v1';

export type OnboardingTipKind = 'SWIPE' | 'CAMERA' | 'SPOOL' | 'PORTAL_GUN';

/**
 * Единая переиспользуемая константа скорости анимаций всех подсказок и мини-плееров
 * (`< 1` — медленнее базовой скорости; применяется в `SWIPE`, `CAMERA`, `SPOOL`, `PORTAL_GUN`
 * и пульсации стрелок первого хода на поле).
 */
export const ONBOARDING_ANIMATION_SPEED = 0.6;

/** Базовые длительности одного цикла сцен мини-плеера (мс при скорости `1.0`). */
export const ONBOARDING_BASE_LOOP_MS: Readonly<Record<OnboardingTipKind, number>> = {
  SWIPE: 4000,
  CAMERA: 3800,
  SPOOL: 6400,
  PORTAL_GUN: 4400,
};

/** Итоговая длительность одного цикла сцены с учётом `ONBOARDING_ANIMATION_SPEED`. */
export function getOnboardingLoopDurationMs(kind: OnboardingTipKind): number {
  return Math.round(ONBOARDING_BASE_LOOP_MS[kind] / ONBOARDING_ANIMATION_SPEED);
}

/** Фиксированный порядок сцен в карусели «Как играть» (кнопка `?`). */
export const ONBOARDING_CAROUSEL_ORDER: readonly OnboardingTipKind[] = [
  'SWIPE',
  'CAMERA',
  'SPOOL',
  'PORTAL_GUN',
];

export interface OnboardingState {
  readonly seenSwipe: boolean;
  readonly seenCamera: boolean;
  readonly seenSpool: boolean;
  readonly seenPortalGun: boolean;
}

export const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  seenSwipe: false,
  seenCamera: false,
  seenSpool: false,
  seenPortalGun: false,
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
    seenCamera: Boolean(obj.seenCamera),
    seenSpool: Boolean(obj.seenSpool),
    seenPortalGun: Boolean(obj.seenPortalGun),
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
    case 'CAMERA':
      return state.seenCamera ? state : { ...state, seenCamera: true };
    case 'SPOOL':
      return state.seenSpool ? state : { ...state, seenSpool: true };
    case 'PORTAL_GUN':
      return state.seenPortalGun ? state : { ...state, seenPortalGun: true };
  }
}

/** Проверяет, был ли уже показан мини-плеер указанного типа. */
export function isOnboardingSeen(
  state: OnboardingState,
  kind: OnboardingTipKind,
): boolean {
  switch (kind) {
    case 'SWIPE':
      return state.seenSwipe;
    case 'CAMERA':
      return state.seenCamera;
    case 'SPOOL':
      return state.seenSpool;
    case 'PORTAL_GUN':
      return state.seenPortalGun;
  }
}

/** Асинхронно сохраняет отметку о просмотре мини-плеера онбординга в `AsyncStorage`. */
export async function markOnboardingTipSeen(
  kind: OnboardingTipKind,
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

    const updated = withOnboardingSeen(current, kind);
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
