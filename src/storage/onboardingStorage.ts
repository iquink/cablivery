import AsyncStorage from '@react-native-async-storage/async-storage';

/** Ключ хранения просмотренных экранов онбординга в `AsyncStorage`. */
export const ONBOARDING_STORAGE_KEY = '@cablivery_onboarding_v1';

export type OnboardingTipKind = 'SWIPE' | 'SPOOL' | 'PORTAL_GUN';

export interface OnboardingState {
  readonly seenSwipe: boolean;
  readonly seenSpool: boolean;
  readonly seenPortalGun: boolean;
}

export const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  seenSwipe: false,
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
