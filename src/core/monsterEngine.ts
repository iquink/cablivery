import {
  CableSegment,
  CrateEntity,
  DefeatReason,
  GameState,
  GameStatus,
  GridDirection,
  GridPos,
  MonsterEntity,
  PortalPair,
  RepeaterNode,
  TacticalThreatKind,
  ThreatAttackSource,
} from '../types/game';
import {
  DIRECTION_VECTORS,
  areOrthogonalNeighbors,
  isInBounds,
  oppositeDirection,
  samePos,
} from './grid';
import {
  HUNTER_DETECTION_RANGE,
  MonsterNavContext,
  canMonsterStepTo,
  directionBetweenNeighbors,
  findControlledAdjacentThreat,
  findHunterDetectionPath,
  getMonsterKind,
  hasCableJackAt,
  hasCrateAt,
  hasEdge,
  hasMonsterAt,
  hasSurfaceCableAt,
  hasTile,
  hasWallAt,
  isExitCoveredByEntity,
  isExitUnlocked,
} from './rules';

/** Глубокое клонирование монстра для снимков `Undo` и рабочих копий хода. */
export function cloneMonster(m: MonsterEntity): MonsterEntity {
  const kind = getMonsterKind(m);
  return {
    id: m.id,
    dir: m.dir,
    pos: { x: m.pos.x, y: m.pos.y },
    ...(kind === 'HUNTER' || kind === 'SENTRY' ? { kind } : {}),
    ...(m.isAlerted ? { isAlerted: true } : {}),
    ...(m.chaseTrail && m.chaseTrail.length > 0
      ? { chaseTrail: m.chaseTrail.map((p) => ({ x: p.x, y: p.y })) }
      : {}),
    ...(m.isStalled ? { isStalled: true } : {}),
  };
}

/**
 * Единая реакция `ALERT → ATTACK` для `SENTRY` и `HUNTER` при появлении игрока на
 * контролируемой соседней фронтальной клетке (`dist === 1`):
 * переводит юнит в красное активное состояние с 1-клеточной линией атаки и формирует
 * `ThreatAttackSource`, чтобы UI отыграл общую фазу телеграфа `ALERT → ATTACK`.
 */
export function buildAdjacentThreatAlert(
  monster: MonsterEntity,
  kind: TacticalThreatKind,
  targetPos: GridPos,
): {
  readonly alertedMonster: MonsterEntity;
  readonly attackSource: ThreatAttackSource;
} {
  const pos = { x: monster.pos.x, y: monster.pos.y };
  const target = { x: targetPos.x, y: targetPos.y };
  return {
    alertedMonster: {
      id: monster.id,
      pos,
      dir: monster.dir,
      kind,
      isAlerted: true,
      chaseTrail: [target],
    },
    attackSource: {
      monsterId: monster.id,
      monsterKind: kind,
      from: pos,
      target,
    },
  };
}

/**
 * Вычисляет стартовые рантайм-флаги всех монстров при запуске раунда `PLAY`:
 * - `SENTRY`: если игрок стартует на контролируемой соседней клетке — переводится в `isAlerted: true`;
 * - `HUNTER`: если игрок уже стоит на прямой линии слежки (`dir`, 1–2 клетки) без преград —
 *   стартует в активном состоянии `isAlerted: true` с заполненным `chaseTrail`;
 * - `PATROL`: если заперт спереди и сзади одновременно — получает `isStalled: true`, чтобы
 *   держать исходное направление без кружения на месте и стартовать со следующего хода после освобождения.
 */
export function initializeMonstersForPlay(
  monsters: readonly MonsterEntity[],
  initialPlayer: GridPos,
  initNavCtx: MonsterNavContext,
): MonsterEntity[] {
  return monsters.map((m, idx) => {
    const kind = getMonsterKind(m);
    if (kind === 'SENTRY') {
      const adjPath = findControlledAdjacentThreat(
        m,
        initialPlayer,
        idx,
        initNavCtx,
      );
      if (adjPath && adjPath.length >= 2) {
        return buildAdjacentThreatAlert(m, 'SENTRY', initialPlayer)
          .alertedMonster;
      }
      return {
        id: m.id,
        pos: { x: m.pos.x, y: m.pos.y },
        dir: m.dir,
        kind: 'SENTRY',
      };
    }

    if (kind === 'HUNTER') {
      const initPath = findHunterDetectionPath(
        m.pos,
        m.dir,
        initialPlayer,
        idx,
        initNavCtx,
        HUNTER_DETECTION_RANGE,
      );
      if (initPath && initPath.length >= 2) {
        return {
          id: m.id,
          pos: { x: m.pos.x, y: m.pos.y },
          dir: m.dir,
          kind: 'HUNTER',
          isAlerted: true,
          chaseTrail: initPath.slice(1).map((p) => ({ x: p.x, y: p.y })),
        };
      }
      return {
        id: m.id,
        pos: { x: m.pos.x, y: m.pos.y },
        dir: m.dir,
        kind: 'HUNTER',
      };
    }

    const fVec = DIRECTION_VECTORS[m.dir];
    const bVec = DIRECTION_VECTORS[oppositeDirection(m.dir)];
    const canForward = canMonsterStepTo(
      m.pos,
      { x: m.pos.x + fVec.x, y: m.pos.y + fVec.y },
      idx,
      initNavCtx,
    );
    const canBackward = canMonsterStepTo(
      m.pos,
      { x: m.pos.x + bVec.x, y: m.pos.y + bVec.y },
      idx,
      initNavCtx,
    );
    return {
      id: m.id,
      pos: { x: m.pos.x, y: m.pos.y },
      dir: m.dir,
      ...(!canForward && !canBackward ? { isStalled: true } : {}),
    };
  });
}

/** Входные данные Фазы 3 (последовательный ход монстров-багов и проверка перехвата/обрыва кабеля). */
export interface StepMonstersPhaseParams {
  readonly state: GameState;
  readonly prevPlayerPos: GridPos;
  readonly phase1PlayerPos: GridPos;
  readonly nextPlayerPos: GridPos;
  readonly playerTeleported: boolean;
  readonly nextCrates: readonly CrateEntity[];
  readonly nextMonsters: MonsterEntity[];
  readonly nextRepeaters: readonly RepeaterNode[];
  readonly nextPortals: PortalPair;
  readonly nextPortalGunPos: GridPos | null;
  readonly nextHackRemotePos?: GridPos | null;
  readonly nextInvisibilityPos?: GridPos | null;
  /** `true`, если игрок совершил ход в активном режиме невидимости «ниндзя» (обход монстров без обрыва кабеля). */
  readonly playerInvisible?: boolean;
  readonly nextCablePath: readonly CableSegment[];
  readonly nextCableJacks: readonly GridPos[];
  readonly getPairedPortalExit: (
    portals: PortalPair,
    pos: GridPos,
  ) => { entry: GridPos; exit: GridPos } | null;
  readonly clearUnpairedPortalAt: (
    portals: PortalPair,
    pos: GridPos,
  ) => PortalPair;
}

export interface StepMonstersPhaseResult {
  readonly portals: PortalPair;
  readonly status: GameStatus;
  readonly defeatReason: DefeatReason | null;
  readonly threatAttackSource: ThreatAttackSource | null;
}

/**
 * Повторно проверяет луч слежки охотника с новой позиции `pos` в направлении `dir`
 * (после телепортации самого охотника либо по достижении конца оборванного следа).
 * Если игрок оказался прямо на контролируемой соседней клетке (`dist === 1`),
 * возвращает `attackSource` для единой реакции `ALERT → ATTACK`.
 */
function recheckHunterWatchLine(
  monsterId: string,
  pos: GridPos,
  dir: GridDirection,
  nextPlayerPos: GridPos,
  monsterIdx: number,
  navCtx: MonsterNavContext,
): {
  readonly monster: MonsterEntity;
  readonly attackSource: ThreatAttackSource | null;
} {
  const postDetect = findHunterDetectionPath(
    pos,
    dir,
    nextPlayerPos,
    monsterIdx,
    navCtx,
    HUNTER_DETECTION_RANGE,
  );
  if (postDetect && postDetect.length === 2) {
    const reaction = buildAdjacentThreatAlert(
      { id: monsterId, pos, dir, kind: 'HUNTER' },
      'HUNTER',
      nextPlayerPos,
    );
    return {
      monster: reaction.alertedMonster,
      attackSource: reaction.attackSource,
    };
  }
  if (postDetect && postDetect.length >= 3) {
    return {
      monster: {
        id: monsterId,
        pos,
        dir,
        kind: 'HUNTER',
        isAlerted: true,
        chaseTrail: postDetect.slice(1).map((p) => ({ x: p.x, y: p.y })),
      },
      attackSource: null,
    };
  }
  return {
    monster: {
      id: monsterId,
      pos,
      dir,
      kind: 'HUNTER',
    },
    attackSource: null,
  };
}

/**
 * Выполняет Фазу 3 одного хода (`movePlayer`):
 * 1) последовательно обновляет каждого монстра (`HUNTER` и `PATROL`) с учётом
 *    динамически меняющихся кнопок, барьеров, парных/непарных порталов и выехавшего `EXIT`;
 * 2) проверяет перехват игрока (`MONSTER_CAUGHT`) и повреждение кабеля/муфты/катушки (`CABLE_CUT`).
 */
export function stepMonstersPhase(
  params: StepMonstersPhaseParams,
): StepMonstersPhaseResult {
  const {
    state,
    prevPlayerPos,
    phase1PlayerPos,
    nextPlayerPos,
    playerTeleported,
    nextCrates,
    nextMonsters,
    nextRepeaters,
    nextPortalGunPos,
    nextHackRemotePos = null,
    nextInvisibilityPos = null,
    playerInvisible = false,
    nextCablePath,
    nextCableJacks,
    getPairedPortalExit,
    clearUnpairedPortalAt,
  } = params;

  let portals = params.nextPortals;
  let threatAttackSource: ThreatAttackSource | null = null;

  const buildNavCtx = (): MonsterNavContext => {
    const exitUnlockedNow = isExitUnlocked(
      state.exitPos,
      nextRepeaters,
      state.exitChannel,
      state.pressurePlates,
      nextPlayerPos,
      nextCrates,
      nextMonsters,
    );
    // При финальном подключении кабеля к разблокированному EXIT сервер уже выехал и перекрывает клетку,
    // а если на клетке EXIT остаётся игрок без катушки, ящик или монстр — люк ещё удерживается под объектом.
    const playerPluggingExit =
      state.hasSpool &&
      state.exitPos !== null &&
      samePos(nextPlayerPos, state.exitPos) &&
      exitUnlockedNow;
    const exitEmergedNow =
      exitUnlockedNow &&
      (playerPluggingExit ||
        !isExitCoveredByEntity(
          state.exitPos,
          nextPlayerPos,
          nextCrates,
          nextMonsters,
        ));
    return {
      width: state.width,
      height: state.height,
      tiles: state.tiles,
      edges: state.edges,
      barriers: state.barriers,
      walls: state.walls,
      pressurePlates: state.pressurePlates,
      playerPos: nextPlayerPos,
      crates: nextCrates,
      monsters: nextMonsters,
      cablePath: nextCablePath,
      spoolPos: state.spoolPos,
      portalGunPos: nextPortalGunPos,
      hackRemotePos: nextHackRemotePos,
      invisibilityPos: nextInvisibilityPos,
      blockedExitPos: exitEmergedNow ? state.exitPos : null,
    };
  };

  const resolveMonsterMoveTarget = (
    monsterIdx: number,
    targetPos: GridPos,
    blockedExitPos: GridPos | null,
  ): { readonly pos: GridPos; readonly teleported: boolean } => {
    let finalPos: GridPos = targetPos;
    let teleported = false;
    const monsterJump = getPairedPortalExit(portals, targetPos);

    if (monsterJump) {
      const exitBusy =
        samePos(nextPlayerPos, monsterJump.exit) ||
        samePos(nextPortalGunPos, monsterJump.exit) ||
        samePos(nextHackRemotePos, monsterJump.exit) ||
        samePos(nextInvisibilityPos, monsterJump.exit) ||
        samePos(blockedExitPos, monsterJump.exit) ||
        hasWallAt(state.walls, monsterJump.exit) ||
        hasCrateAt(nextCrates, monsterJump.exit) ||
        nextMonsters.some(
          (other, idx) =>
            idx !== monsterIdx && samePos(other.pos, monsterJump.exit),
        );

      if (!exitBusy) {
        finalPos = {
          x: monsterJump.exit.x,
          y: monsterJump.exit.y,
        };
        portals = { orange: null, blue: null };
        teleported = true;
      }
    } else {
      // Заход монстра-бага на непарный портал закрывает его; сам баг продолжает ход
      portals = clearUnpairedPortalAt(portals, finalPos);
    }

    return { pos: finalPos, teleported };
  };

  for (let i = 0; i < nextMonsters.length; i += 1) {
    const monster = nextMonsters[i];
    const navCtx = buildNavCtx();
    const kind = getMonsterKind(monster);

    if (kind === 'SENTRY') {
      // В режиме невидимости «ниндзя» сторож не замечает и не атакует игрока в этот ход
      const adjHit = playerInvisible
        ? null
        : findControlledAdjacentThreat(
            monster,
            nextPlayerPos,
            i,
            navCtx,
          );
      if (adjHit && adjHit.length >= 2) {
        const reaction = buildAdjacentThreatAlert(
          monster,
          'SENTRY',
          nextPlayerPos,
        );
        nextMonsters[i] = reaction.alertedMonster;
        if (!threatAttackSource) {
          threatAttackSource = reaction.attackSource;
        }
      } else {
        nextMonsters[i] = {
          id: monster.id,
          pos: { x: monster.pos.x, y: monster.pos.y },
          dir: monster.dir,
          kind: 'SENTRY',
        };
      }
      continue;
    }

    if (kind === 'HUNTER') {
      // 1) Спокойный охотник следит строго вдоль `monster.dir` на 1..2 клетки:
      //    - на контролируемой соседней клетке (dist === 1) запускает единую реакцию `ALERT → ATTACK` (DEFEAT),
      //      не оставаясь в неестественном состоянии «разрыв 0 и преследование»;
      //    - на дистанции 2 клетки (dist === 2) в этот ход только активируется и начинает погоню со следующего хода.
      if (!monster.isAlerted) {
        const detectPath = playerInvisible
          ? null
          : findHunterDetectionPath(
              monster.pos,
              monster.dir,
              nextPlayerPos,
              i,
              navCtx,
              HUNTER_DETECTION_RANGE,
            );
        if (detectPath && detectPath.length === 2) {
          const reaction = buildAdjacentThreatAlert(
            monster,
            'HUNTER',
            nextPlayerPos,
          );
          nextMonsters[i] = reaction.alertedMonster;
          if (!threatAttackSource) {
            threatAttackSource = reaction.attackSource;
          }
        } else if (detectPath && detectPath.length >= 3) {
          nextMonsters[i] = {
            id: monster.id,
            pos: { x: monster.pos.x, y: monster.pos.y },
            dir: monster.dir,
            kind: 'HUNTER',
            isAlerted: true,
            chaseTrail: detectPath.slice(1).map((p) => ({ x: p.x, y: p.y })),
          };
        } else {
          nextMonsters[i] = {
            id: monster.id,
            pos: { x: monster.pos.x, y: monster.pos.y },
            dir: monster.dir,
            kind: 'HUNTER',
          };
        }
        continue;
      }

      // 2) Уже активированный охотник дописывает физический шаг игрока (до телепортации)
      //    в конец следа и шагает строго по следу без непредсказуемого разворота по BFS.
      let trail: GridPos[] = (monster.chaseTrail ?? []).map((p) => ({
        x: p.x,
        y: p.y,
      }));
      const trailTip =
        trail.length > 0 ? trail[trail.length - 1] : monster.pos;

      if (!playerInvisible && samePos(prevPlayerPos, trailTip)) {
        const existingIdx = trail.findIndex((p) =>
          samePos(p, phase1PlayerPos),
        );
        trail =
          existingIdx >= 0
            ? trail.slice(0, existingIdx + 1)
            : [...trail, { x: phase1PlayerPos.x, y: phase1PlayerPos.y }];
      } else if (!playerInvisible && !playerTeleported) {
        const rejoinIdx = trail.findIndex((p) => samePos(p, nextPlayerPos));
        if (rejoinIdx >= 0) {
          trail = trail.slice(0, rejoinIdx + 1);
        }
      }

      const stepTarget = trail[0];
      if (
        !stepTarget ||
        !areOrthogonalNeighbors(monster.pos, stepTarget) ||
        !canMonsterStepTo(monster.pos, stepTarget, i, navCtx)
      ) {
        nextMonsters[i] = {
          id: monster.id,
          pos: { x: monster.pos.x, y: monster.pos.y },
          dir: monster.dir,
          kind: 'HUNTER',
        };
        continue;
      }

      const stepDir = directionBetweenNeighbors(
        monster.pos,
        stepTarget,
        monster.dir,
      );
      const moved = resolveMonsterMoveTarget(
        i,
        stepTarget,
        navCtx.blockedExitPos ?? null,
      );
      const remainingTrail = trail.slice(1);

      nextMonsters[i] = {
        id: monster.id,
        pos: moved.pos,
        dir: stepDir,
        kind: 'HUNTER',
        isAlerted: true,
      };

      if (samePos(moved.pos, nextPlayerPos)) {
        continue;
      }

      const postNavCtx = buildNavCtx();

      if (moved.teleported || remainingTrail.length === 0) {
        if (playerInvisible) {
          nextMonsters[i] = {
            id: monster.id,
            pos: moved.pos,
            dir: stepDir,
            kind: 'HUNTER',
          };
          continue;
        }
        const rechecked = recheckHunterWatchLine(
          monster.id,
          moved.pos,
          stepDir,
          nextPlayerPos,
          i,
          postNavCtx,
        );
        nextMonsters[i] = rechecked.monster;
        if (rechecked.attackSource && !threatAttackSource) {
          threatAttackSource = rechecked.attackSource;
        }
        continue;
      }

      const nextStep = remainingTrail[0];
      const nextDir = directionBetweenNeighbors(moved.pos, nextStep, stepDir);
      nextMonsters[i] =
        areOrthogonalNeighbors(moved.pos, nextStep) &&
        canMonsterStepTo(moved.pos, nextStep, i, postNavCtx)
          ? {
              id: monster.id,
              pos: moved.pos,
              dir: nextDir,
              kind: 'HUNTER',
              isAlerted: true,
              chaseTrail: remainingTrail,
            }
          : {
              id: monster.id,
              pos: moved.pos,
              dir: nextDir,
              kind: 'HUNTER',
            };
      continue;
    }

    // Патрульный баг (`PATROL`) с мгновенным разворотом при встрече с препятствием:
    // - если был заперт с обеих сторон (`isStalled === true`) и проход открылся —
    //   в этот ход только снимает ступор (и при открытии сзади разворачивается), а первый шаг делает на следующий ход;
    // - если впереди свободно — шагает на `mTarget`; сразу после шага (по `postNavCtx`) проверяет
    //   следующую клетку впереди: при упирании в преграду/границу и свободном тыле мгновенно разворачивается
    //   на 180° в тот же ход (а при запирании с обеих сторон переходит в `isStalled: true`);
    // - если впереди преграда уже до шага, но сзади свободно — мгновенно разворачивается на 180° и в тот же ход
    //   шагает на `backTarget` (с той же проверкой разворота по прибытии);
    // - если заперт с обеих сторон — замирает (`isStalled: true`) без кружения.
    const resolvePatrolAfterMove = (
      movedPos: GridPos,
      travelDir: GridDirection,
    ): MonsterEntity => {
      // Временно фиксируем позицию бага в `nextMonsters[i]`, чтобы `postNavCtx` учитывал кнопки/барьеры с новой клетки
      nextMonsters[i] = {
        id: monster.id,
        pos: movedPos,
        dir: travelDir,
      };
      const postNavCtx = buildNavCtx();
      const aheadVec = DIRECTION_VECTORS[travelDir];
      const aheadPos: GridPos = {
        x: movedPos.x + aheadVec.x,
        y: movedPos.y + aheadVec.y,
      };
      if (canMonsterStepTo(movedPos, aheadPos, i, postNavCtx)) {
        return {
          id: monster.id,
          pos: movedPos,
          dir: travelDir,
        };
      }

      const revDir = oppositeDirection(travelDir);
      const revVec = DIRECTION_VECTORS[revDir];
      const behindPos: GridPos = {
        x: movedPos.x + revVec.x,
        y: movedPos.y + revVec.y,
      };
      if (canMonsterStepTo(movedPos, behindPos, i, postNavCtx)) {
        return {
          id: monster.id,
          pos: movedPos,
          dir: revDir,
        };
      }

      const aheadHasDynamic =
        isInBounds(aheadPos, state.width, state.height) &&
        hasTile(state.tiles, aheadPos) &&
        hasEdge(state.edges, movedPos, aheadPos) &&
        !hasWallAt(state.walls, aheadPos);
      const behindHasPassage =
        isInBounds(behindPos, state.width, state.height) &&
        hasTile(state.tiles, behindPos) &&
        hasEdge(state.edges, movedPos, behindPos) &&
        !hasWallAt(state.walls, behindPos);
      return {
        id: monster.id,
        pos: movedPos,
        dir: aheadHasDynamic && !behindHasPassage ? travelDir : revDir,
        isStalled: true,
      };
    };

    const fVec = DIRECTION_VECTORS[monster.dir];
    const mTarget: GridPos = {
      x: monster.pos.x + fVec.x,
      y: monster.pos.y + fVec.y,
    };
    const canForward = canMonsterStepTo(monster.pos, mTarget, i, navCtx);

    if (canForward) {
      if (monster.isStalled) {
        nextMonsters[i] = {
          id: monster.id,
          pos: { x: monster.pos.x, y: monster.pos.y },
          dir: monster.dir,
        };
      } else {
        const moved = resolveMonsterMoveTarget(
          i,
          mTarget,
          navCtx.blockedExitPos ?? null,
        );
        nextMonsters[i] = resolvePatrolAfterMove(moved.pos, monster.dir);
      }
      continue;
    }

    const backDir = oppositeDirection(monster.dir);
    const bVec = DIRECTION_VECTORS[backDir];
    const backTarget: GridPos = {
      x: monster.pos.x + bVec.x,
      y: monster.pos.y + bVec.y,
    };
    const canBackward = canMonsterStepTo(monster.pos, backTarget, i, navCtx);

    if (canBackward) {
      if (monster.isStalled) {
        nextMonsters[i] = {
          id: monster.id,
          pos: { x: monster.pos.x, y: monster.pos.y },
          dir: backDir,
        };
      } else {
        const moved = resolveMonsterMoveTarget(
          i,
          backTarget,
          navCtx.blockedExitPos ?? null,
        );
        nextMonsters[i] = resolvePatrolAfterMove(moved.pos, backDir);
      }
    } else if (monster.isStalled) {
      nextMonsters[i] = {
        id: monster.id,
        pos: { x: monster.pos.x, y: monster.pos.y },
        dir: monster.dir,
        isStalled: true,
      };
    } else {
      // Если впереди мостик с временным препятствием (барьер/ящик/пушка), а сзади постоянный
      // край или стена — сохраняем направление, чтобы баг не отворачивался в тупик.
      const forwardHasDynamicPassage =
        isInBounds(mTarget, state.width, state.height) &&
        hasTile(state.tiles, mTarget) &&
        hasEdge(state.edges, monster.pos, mTarget) &&
        !hasWallAt(state.walls, mTarget);
      const backwardHasPassage =
        isInBounds(backTarget, state.width, state.height) &&
        hasTile(state.tiles, backTarget) &&
        hasEdge(state.edges, monster.pos, backTarget) &&
        !hasWallAt(state.walls, backTarget);
      nextMonsters[i] = {
        id: monster.id,
        pos: { x: monster.pos.x, y: monster.pos.y },
        dir:
          forwardHasDynamicPassage && !backwardHasPassage
            ? monster.dir
            : backDir,
        isStalled: true,
      };
    }
  }

  if (playerInvisible) {
    // Бонус невидимости на 1 ход («ниндзя») позволяет пройти мимо монстра без перехвата и без обрыва кабеля
    return {
      portals,
      status: 'PLAYING',
      defeatReason: null,
      threatAttackSource: null,
    };
  }

  if (threatAttackSource !== null) {
    return {
      portals,
      status: 'DEFEAT',
      defeatReason: 'MONSTER_CAUGHT',
      threatAttackSource,
    };
  }

  if (hasMonsterAt(nextMonsters, nextPlayerPos)) {
    return {
      portals,
      status: 'DEFEAT',
      defeatReason: 'MONSTER_CAUGHT',
      threatAttackSource: null,
    };
  }

  const cableDamaged = nextMonsters.some(
    (m) =>
      hasSurfaceCableAt(nextCablePath, m.pos) ||
      hasCableJackAt(nextCableJacks, m.pos) ||
      samePos(m.pos, state.spoolPos),
  );
  if (cableDamaged) {
    return {
      portals,
      status: 'DEFEAT',
      defeatReason: 'CABLE_CUT',
      threatAttackSource: null,
    };
  }

  return {
    portals,
    status: 'PLAYING',
    defeatReason: null,
    threatAttackSource: null,
  };
}
