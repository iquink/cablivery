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

/**
 * Плавная интерполяция (`0..1`) механических элементов на поле:
 * - `plate:x,y` — степень нажатия кнопки в пол (`0` — поднята, `1` — утоплена);
 * - `barrier:key` — степень открытия шлагбаума (`0` — поднят, `1` — полностью убран в паз мостика).
 */
export function useMechanismAnim(params: {
  readonly mode: StudioMode;
  readonly pressurePlates: readonly PressurePlate[];
  readonly adjacentTilePairs: readonly AdjacentTilePair[];
  readonly playerPos: GridPos | null;
  readonly crates: readonly CrateEntity[];
  readonly monsters: readonly MonsterEntity[];
  readonly cablePath: readonly CableSegment[];
}): {
  readonly mechanismTargets: Readonly<Record<string, number>>;
  readonly mechanismAnim: Readonly<Record<string, number>>;
} {
  const {
    mode,
    pressurePlates,
    adjacentTilePairs,
    playerPos,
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
    return map;
  }, [
    mode,
    pressurePlates,
    adjacentTilePairs,
    playerPos,
    crates,
    monsters,
    cablePath,
  ]);

  const [mechanismAnim, setMechanismAnim] = useState<Record<string, number>>(
    () => mechanismTargets,
  );
  const mechanismAnimRef = useRef<Record<string, number>>(mechanismAnim);
  mechanismAnimRef.current = mechanismAnim;

  useEffect(() => {
    const fromSnapshot = { ...mechanismAnimRef.current };
    let needsAnim = false;
    const startSnapshot: Record<string, number> = {};

    for (const [k, targetVal] of Object.entries(mechanismTargets)) {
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
      const t = clamp(elapsed / MECHANISM_ANIM_DURATION_MS, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const frameValues: Record<string, number> = {};

      for (const [k, targetVal] of Object.entries(mechanismTargets)) {
        const startVal = startSnapshot[k] ?? targetVal;
        frameValues[k] = startVal + (targetVal - startVal) * eased;
      }

      mechanismAnimRef.current = frameValues;
      setMechanismAnim(frameValues);

      if (t < 1) {
        rafId = requestAnimationFrame(stepAnim);
      }
    };

    rafId = requestAnimationFrame(stepAnim);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [mechanismTargets]);

  return { mechanismTargets, mechanismAnim };
}

