import { useEffect, useState } from 'react';
import { StudioMode, ThreatAttackSource } from '../types/game';

/** Фазы единой визуальной реакции `ALERT → ATTACK` для часового (`SENTRY`) и охотника (`HUNTER`). */
export type ThreatAttackPhase = 'IDLE' | 'ALERT' | 'ATTACK' | 'RESOLVED';

/**
 * Единые тайминги реакции `ALERT → ATTACK` (мс):
 * - сначала юнит переходит в красный режим тревоги с подсветкой линии контроля (`THREAT_ALERT_PHASE_MS`);
 * - затем вспыхивает фаза атаки (`THREAT_ATTACK_PHASE_MS`), после чего открывается карточка поражения.
 */
export const THREAT_ALERT_PHASE_MS = 460;
export const THREAT_ATTACK_PHASE_MS = 220;

export interface UseThreatAttackSequenceParams {
  readonly mode: StudioMode;
  readonly isDefeat: boolean;
  readonly threatAttackSource: ThreatAttackSource | null;
  /** Ключ сброса при смене уровня, рестарте раунда или откате `Undo`. */
  readonly resetKey: string;
}

export interface ThreatAttackSequenceState {
  readonly phase: ThreatAttackPhase;
  readonly activeThreat: ThreatAttackSource | null;
  /** Пока `true`, плашка поражения `OutcomeCard` придержана, чтобы игрок увидел `ALERT → ATTACK`. */
  readonly isOutcomeDelayed: boolean;
}

/**
 * Единый переиспользуемый контроллер реакции `ALERT → ATTACK`, общий для `SENTRY` и `HUNTER`.
 * При любом `Undo`, `RESTART`, смене уровня или переходе в `EDIT` таймеры синхронно отменяются,
 * исключая зависшие вспышки и запоздалое появление карточки поражения.
 */
export function useThreatAttackSequence({
  mode,
  isDefeat,
  threatAttackSource,
  resetKey,
}: UseThreatAttackSequenceParams): ThreatAttackSequenceState {
  const isActive =
    mode === 'PLAY' && isDefeat && threatAttackSource !== null;
  const [phase, setPhase] = useState<ThreatAttackPhase>(
    isActive ? 'ALERT' : 'IDLE',
  );

  useEffect(() => {
    if (!isActive) {
      setPhase('IDLE');
      return;
    }

    setPhase('ALERT');
    let attackTimer: ReturnType<typeof setTimeout> | null = null;

    const alertTimer = setTimeout(() => {
      setPhase('ATTACK');
      attackTimer = setTimeout(() => {
        setPhase('RESOLVED');
      }, THREAT_ATTACK_PHASE_MS);
    }, THREAT_ALERT_PHASE_MS);

    return () => {
      clearTimeout(alertTimer);
      if (attackTimer !== null) {
        clearTimeout(attackTimer);
      }
    };
  }, [
    isActive,
    resetKey,
    threatAttackSource?.monsterId,
    threatAttackSource?.from.x,
    threatAttackSource?.from.y,
    threatAttackSource?.target.x,
    threatAttackSource?.target.y,
  ]);

  const effectivePhase: ThreatAttackPhase = isActive ? phase : 'IDLE';
  return {
    phase: effectivePhase,
    activeThreat: isActive ? threatAttackSource : null,
    isOutcomeDelayed:
      isActive && (effectivePhase === 'ALERT' || effectivePhase === 'ATTACK'),
  };
}
