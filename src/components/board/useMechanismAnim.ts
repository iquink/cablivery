import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CableSegment,
  CrateEntity,
  GridPos,
  MonsterEntity,
  PressurePlate,
  StudioMode,
} from '../../types/game';
import { isBarrierOpen, isPressurePlatePressed, posKey } from '../../core';
import { clamp, MECHANISM_ANIM_DURATION_MS } from './isoMath';
import { AdjacentTilePair } from './sceneGraph';

/** Длительность плавного выезда/убирания сервера выхода из-под земли (мс). */
const EXIT_SERVER_ANIM_DURATION_MS = 280;

/**
 * Плавная интерполяция (`0..1`) механических элементов на поле:
 * - `plate:x,y` — степень нажатия кнопки в пол (`0` — поднята, `1` — утоплена);
 * - `barrier:key` — степень открытия шлагбаума (`0` — поднят, `1` — полностью убран в паз мостика);
 * - `exit:server` — выезд сервера выхода (`0` — убран под пол, `1` — полностью выехал на позицию).
 *
 * При старте или перезапуске карты в `PLAY` сервер всегда стартует из-под земли (`0`):
 * если условий блокировки нет — он плавно выезжает сразу при старте, а если выход заблокирован
 * репитерами или каналом кнопки — остаётся под полом до снятия всех условий.
 */
export function useMechanismAnim(params: {
  readonly mode: StudioMode;
  readonly exitSpawnKey?: string;
  readonly pressurePlates: readonly PressurePlate[];
  readonly adjacentTilePairs: readonly AdjacentTilePair[];
  readonly playerPos: GridPos | null;
  readonly exitPos: GridPos | null;
  readonly isExitLocked: boolean;
  readonly crates: readonly CrateEntity[];
  readonly monsters: readonly MonsterEntity[];
  readonly cablePath: readonly CableSegment[];
}): {
  readonly mechanismTargets: Readonly<Record<string, number>>;
  readonly mechanismAnim: Readonly<Record<string, number>>;
} {
  const {
    mode,
    exitSpawnKey = 'default',
    pressurePlates,
    adjacentTilePairs,
    playerPos,
    exitPos,
    isExitLocked,
    crates,
    monsters,
    cablePath,
  } = params;

  const mechanismTargets = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const plate of pressurePlates) {
      const k = `plate:${posKey(plate.pos)}`;
      const pressed =
        mode === 'PLAY' &&
        isPressurePlatePressed(plate.pos, playerPos, crates, monsters);
      map[k] = pressed ? 1 : 0;
    }

    for (const pair of adjacentTilePairs) {
      if (pair.edgeState.kind === 'BARRIER') {
        const k = `barrier:${pair.key}`;
        const open =
          mode === 'PLAY' &&
          isBarrierOpen(
            pair.edgeState.channel,
            pair.a,
            pair.b,
            pressurePlates,
            playerPos,
            crates,
            monsters,
            cablePath,
          );
        map[k] = open ? 1 : 0;
      }
    }

    if (exitPos) {
      map['exit:server'] = mode === 'EDIT' ? 1 : isExitLocked ? 0 : 1;
    }

    return map;
  }, [
    mode,
    pressurePlates,
    adjacentTilePairs,
    playerPos,
    exitPos,
    isExitLocked,
    crates,
    monsters,
    cablePath,
  ]);

  const spawnToken = `${mode}:${exitSpawnKey}`;
  const prevSpawnTokenRef = useRef<string | null>(null);

  const [mechanismAnim, setMechanismAnim] = useState<Record<string, number>>(
    () => {
      // В режиме PLAY стартовое положение сервера — под полом (0), чтобы он плавно выехал при старте
      if (mode === 'PLAY' && 'exit:server' in mechanismTargets) {
        return { ...mechanismTargets, 'exit:server': 0 };
      }
      return mechanismTargets;
    },
  );
  const mechanismAnimRef = useRef<Record<string, number>>(mechanismAnim);
  mechanismAnimRef.current = mechanismAnim;

  useEffect(() => {
    const isFreshPlaySpawn =
      mode === 'PLAY' && prevSpawnTokenRef.current !== spawnToken;
    prevSpawnTokenRef.current = spawnToken;

    const fromSnapshot = { ...mechanismAnimRef.current };
    let needsAnim = false;
    const startSnapshot: Record<string, number> = {};

    for (const [k, targetVal] of Object.entries(mechanismTargets)) {
      if (k === 'exit:server' && isFreshPlaySpawn) {
        startSnapshot[k] = 0;
        if (Math.abs(targetVal) > 0.01) {
          needsAnim = true;
        }
        continue;
      }

      const curVal = fromSnapshot[k];
      if (curVal === undefined) {
        startSnapshot[k] = targetVal;
      } else {
        startSnapshot[k] = curVal;
        if (Math.abs(curVal - targetVal) > 0.01) {
          needsAnim = true;
        }
      }
    }

    if (!needsAnim) {
      mechanismAnimRef.current = mechanismTargets;
      setMechanismAnim(mechanismTargets);
      return;
    }

    let rafId: number | null = null;
    const startTs = Date.now();

    const stepAnim = () => {
      const elapsed = Date.now() - startTs;
      const frameValues: Record<string, number> = {};
      let anyRunning = false;

      for (const [k, targetVal] of Object.entries(mechanismTargets)) {
        const startVal = startSnapshot[k] ?? targetVal;
        const duration =
          k === 'exit:server'
            ? EXIT_SERVER_ANIM_DURATION_MS
            : MECHANISM_ANIM_DURATION_MS;
        const t = clamp(elapsed / duration, 0, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        frameValues[k] = startVal + (targetVal - startVal) * eased;
        if (t < 1 && Math.abs(startVal - targetVal) > 0.01) {
          anyRunning = true;
        }
      }

      mechanismAnimRef.current = frameValues;
      setMechanismAnim(frameValues);

      if (anyRunning) {
        rafId = requestAnimationFrame(stepAnim);
      }
    };

    rafId = requestAnimationFrame(stepAnim);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [mechanismTargets, mode, spawnToken]);

  return { mechanismTargets, mechanismAnim };
}
