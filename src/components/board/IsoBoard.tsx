import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { G } from 'react-native-svg';
import { GestureDetector } from 'react-native-gesture-handler';
import {
  BarrierEdge,
  CableSegment,
  CrateEntity,
  EdgeKey,
  EditorTool,
  EliminatedMonsterInfo,
  GridDirection,
  GridPos,
  MonsterEntity,
  PortalColor,
  PortalPair,
  PressurePlate,
  RepeaterNode,
  SignalChannel,
  StudioMode,
  ThreatAttackSource,
} from '../../types/game';
import { ThreatAttackPhase } from '../../hooks/useThreatAttackSequence';
import { ONBOARDING_ANIMATION_SPEED } from '../../storage/onboardingStorage';
import { HOLOGRAM_DISSOLVE_MS } from './entities/HologramDissolveSvg';
import { BOARD_COLORS } from '../../theme/swissTheme';
import {
  getActiveChannels,
  getMonsterKind,
  getVisibleHunterTrail,
  hasTile,
  isExitCoveredByEntity,
} from '../../core';
import { ElevatedLayerSvg } from './ElevatedLayerSvg';
import { GroundLayerSvg } from './GroundLayerSvg';
import { clamp, TILE_RATIO } from './isoMath';
import {
  buildAdjacentTilePairs,
  buildCabledNodePositions,
  buildElevatedRenderItems,
  buildEmptyEditSlots,
  buildGroundRenderItems,
  buildPortalAimCrosshair,
  buildSignalWireTraces,
  sortByIsoDepth,
} from './sceneGraph';
import { useIsoCamera } from './useIsoCamera';
import { useMechanismAnim } from './useMechanismAnim';

export interface IsoBoardProps {
  readonly mode: StudioMode;
  readonly levelKey?: string;
  readonly exitSpawnKey?: string;
  readonly editOriginShift?: GridPos;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly GridPos[];
  readonly edges: readonly EdgeKey[];
  readonly barriers?: readonly BarrierEdge[];
  readonly spoolStands?: readonly GridPos[];
  readonly pressurePlates?: readonly PressurePlate[];
  readonly playerStart?: GridPos | null;
  readonly playerPos: GridPos | null;
  readonly exitPos: GridPos | null;
  readonly exitChannel?: SignalChannel | null;
  readonly crates: readonly CrateEntity[];
  readonly walls: readonly GridPos[];
  readonly monsters: readonly MonsterEntity[];
  readonly repeaters?: readonly RepeaterNode[];
  readonly portals: PortalPair;
  readonly hasPortalGun?: boolean;
  readonly portalGunPos?: GridPos | null;
  readonly hasSpool?: boolean;
  readonly spoolPos?: GridPos | null;
  readonly cablePath?: readonly CableSegment[];
  readonly cableJacks?: readonly GridPos[];
  readonly isVictory?: boolean;
  readonly victoryStandPos?: GridPos | null;
  readonly threatAttackPhase?: ThreatAttackPhase;
  readonly threatAttackSource?: ThreatAttackSource | null;
  readonly lastEliminatedMonster?: EliminatedMonsterInfo | null;
  readonly selectedPortalColor: PortalColor | null;
  readonly validPortalTargets: readonly GridPos[];
  /** Доступные направления первого шага на первом уровне кампании (мигающие стрелки). */
  readonly firstMoveHintDirections?: readonly GridDirection[];
  readonly activeEditorTool: EditorTool;
  readonly onSwipeDirection?: (direction: GridDirection) => void;
  readonly onTapCell?: (pos: GridPos) => void;
  readonly onTapOutsideCell?: () => void;
  readonly onLongPressCell?: (pos: GridPos) => void;
  readonly onToggleEdge?: (a: GridPos, b: GridPos) => void;
}

const DEFAULT_ORIGIN_SHIFT: GridPos = { x: 0, y: 0 };
/** Длительность плавной доводки финального кабеля от персонажа к серверу EXIT (мс). */
const VICTORY_CABLE_ANIM_MS = 220;
/** Интервал шага анимации зелёных псевдосимволов («Матрица») на мониторе сервера (мс). */
const MATRIX_FRAME_INTERVAL_MS = 72;

/**
 * Центральный интерактивный холст изометрической сцены Cablivery.
 * Объединяет мультитач-камеру (`useIsoCamera`), плавную анимацию кнопок/шлагбаумов (`useMechanismAnim`),
 * Z-сортированный граф сцены (`sceneGraph`) и двухуровневый векторный рендер (`GroundLayerSvg` + `ElevatedLayerSvg`).
 */
export const IsoBoard: React.FC<IsoBoardProps> = ({
  mode,
  levelKey = 'default',
  exitSpawnKey,
  editOriginShift = DEFAULT_ORIGIN_SHIFT,
  width,
  height,
  tiles,
  edges,
  barriers = [],
  spoolStands = [],
  pressurePlates = [],
  playerStart = null,
  playerPos,
  exitPos,
  exitChannel = null,
  crates,
  walls,
  monsters,
  repeaters = [],
  portals,
  hasPortalGun = false,
  portalGunPos = null,
  hasSpool = true,
  spoolPos = null,
  cablePath = [],
  cableJacks = [],
  isVictory = false,
  victoryStandPos = null,
  threatAttackPhase = 'IDLE',
  threatAttackSource = null,
  lastEliminatedMonster = null,
  selectedPortalColor,
  validPortalTargets,
  firstMoveHintDirections = [],
  activeEditorTool,
  onSwipeDirection,
  onTapCell,
  onTapOutsideCell,
  onLongPressCell,
  onToggleEdge,
}) => {
  const adjacentTilePairs = useMemo(
    () => buildAdjacentTilePairs(tiles, edges, barriers),
    [tiles, edges, barriers],
  );

  const {
    boardSize,
    baseStepX,
    baseStepY,
    zoom,
    zoomPercent,
    translateX,
    translateY,
    selectedEdgeStart,
    composedGesture,
    handleLayout,
    handleResetCamera,
  } = useIsoCamera({
    mode,
    levelKey,
    editOriginShift,
    width,
    height,
    tiles,
    playerPos,
    activeEditorTool,
    adjacentTilePairs,
    onSwipeDirection,
    onTapCell,
    onTapOutsideCell,
    onLongPressCell,
    onToggleEdge,
  });

  const activeChannels = useMemo(
    () =>
      mode === 'PLAY'
        ? getActiveChannels(pressurePlates, playerPos, crates, monsters)
        : { A: false, B: false, C: false },
    [mode, pressurePlates, playerPos, crates, monsters],
  );

  const isExitLocked = useMemo(() => {
    if (mode !== 'PLAY') return false;
    if (repeaters.some((r) => !r.isConnected)) return true;
    if (exitChannel && !activeChannels[exitChannel]) return true;
    return false;
  }, [mode, repeaters, exitChannel, activeChannels]);

  // Пока клетка EXIT накрыта ящиком (в EDIT и PLAY) либо стоящим на ней игроком/монстром до победы,
  // сервер визуально удерживается под полом, чтобы не прорезаться сквозь объект и плавно выезжать после его ухода.
  const isExitVisuallyLocked = useMemo(
    () =>
      isExitLocked ||
      (!isVictory &&
        exitPos !== null &&
        isExitCoveredByEntity(
          exitPos,
          mode === 'PLAY' ? playerPos : null,
          crates,
          mode === 'PLAY' ? monsters : [],
        )),
    [isExitLocked, isVictory, exitPos, mode, playerPos, crates, monsters],
  );

  const { mechanismTargets, mechanismAnim } = useMechanismAnim({
    mode,
    exitSpawnKey: exitSpawnKey ?? levelKey,
    pressurePlates,
    adjacentTilePairs,
    playerPos,
    exitPos,
    isExitLocked: isExitVisuallyLocked,
    crates,
    monsters,
    cablePath,
  });

  const groundItems = useMemo(
    () => buildGroundRenderItems(tiles, adjacentTilePairs),
    [tiles, adjacentTilePairs],
  );

  const cabledNodePositions = useMemo(
    () => buildCabledNodePositions(cablePath),
    [cablePath],
  );

  // Маршруты преследования/контроля активных `HUNTER` и `SENTRY` строятся строго по `chaseTrail`
  const hunterChasePaths = useMemo<GridPos[][]>(() => {
    if (mode !== 'PLAY' || !playerPos || isVictory) {
      return [];
    }
    const navCtx = {
      width,
      height,
      tiles,
      edges,
      barriers,
      walls,
      pressurePlates,
      playerPos,
      crates,
      monsters,
      cablePath,
      spoolPos,
      portalGunPos: hasPortalGun ? null : portalGunPos,
      blockedExitPos: isExitVisuallyLocked ? null : exitPos,
    };
    const paths: GridPos[][] = [];
    for (let i = 0; i < monsters.length; i += 1) {
      const m = monsters[i];
      const kind = getMonsterKind(m);
      if ((kind !== 'HUNTER' && kind !== 'SENTRY') || !m.isAlerted) {
        continue;
      }
      const route = getVisibleHunterTrail(m.pos, m.chaseTrail, i, navCtx);
      if (route.length >= 2) {
        paths.push(route);
      }
    }
    return paths;
  }, [
    mode,
    playerPos,
    isVictory,
    width,
    height,
    tiles,
    edges,
    barriers,
    walls,
    pressurePlates,
    crates,
    monsters,
    cablePath,
    spoolPos,
    hasPortalGun,
    portalGunPos,
    isExitVisuallyLocked,
    exitPos,
  ]);

  const sortedRepeaters = useMemo(
    () =>
      sortByIsoDepth(
        repeaters.filter((r) => hasTile(tiles, r.pos)),
        (r) => r.pos,
      ),
    [repeaters, tiles],
  );

  const sortedPressurePlates = useMemo(
    () =>
      sortByIsoDepth(
        pressurePlates.filter((p) => hasTile(tiles, p.pos)),
        (p) => p.pos,
      ),
    [pressurePlates, tiles],
  );

  const [victoryCableProgress, setVictoryCableProgress] = useState<number>(
    isVictory ? 1 : 0,
  );
  const [matrixTick, setMatrixTick] = useState<number>(0);

  // Анимация финиша: плавная доводка последнего сегмента кабеля к серверу EXIT
  // и поток падающих зелёных псевдосимволов («Матрица») на мониторе сервера.
  useEffect(() => {
    if (mode !== 'PLAY' || !isVictory) {
      setVictoryCableProgress(0);
      setMatrixTick(0);
      return;
    }

    let rafId: number | null = null;
    const startTs = Date.now();
    let lastMatrixTs = startTs;
    let tickCounter = 0;

    setVictoryCableProgress(0);
    setMatrixTick(0);

    const frame = () => {
      const now = Date.now();
      const elapsed = now - startTs;
      const rawT = clamp(elapsed / VICTORY_CABLE_ANIM_MS, 0, 1);
      const easedT = 1 - Math.pow(1 - rawT, 3);
      setVictoryCableProgress(easedT);

      if (now - lastMatrixTs >= MATRIX_FRAME_INTERVAL_MS) {
        lastMatrixTs = now;
        tickCounter += 1;
        setMatrixTick(tickCounter);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [mode, isVictory, exitSpawnKey]);

  // Плавная анимация цифровых помех / растворения голограммы при уничтожении `SENTRY` или `HUNTER` сбоку/сзади
  const [dissolvingEnemy, setDissolvingEnemy] =
    useState<EliminatedMonsterInfo | null>(null);
  const [dissolveProgress, setDissolveProgress] = useState(1);

  useEffect(() => {
    if (mode !== 'PLAY' || !lastEliminatedMonster) {
      setDissolvingEnemy(null);
      setDissolveProgress(1);
      return;
    }

    let rafId: number | null = null;
    const startTs = Date.now();
    setDissolvingEnemy(lastEliminatedMonster);
    setDissolveProgress(0);

    const step = () => {
      const t = clamp((Date.now() - startTs) / HOLOGRAM_DISSOLVE_MS, 0, 1);
      setDissolveProgress(t);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDissolvingEnemy(null);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [
    mode,
    exitSpawnKey,
    lastEliminatedMonster?.id,
    lastEliminatedMonster?.turn,
  ]);

  // Мигание стрелок на доступных соседних клетках в первый ход первого уровня кампании
  const [firstMoveHintPulse, setFirstMoveHintPulse] = useState<number>(1);
  const showFirstMoveHints =
    mode === 'PLAY' &&
    !isVictory &&
    playerPos !== null &&
    firstMoveHintDirections.length > 0;

  useEffect(() => {
    if (!showFirstMoveHints) {
      setFirstMoveHintPulse(1);
      return;
    }

    let rafId: number | null = null;
    const startTs = Date.now();
    const tick = () => {
      const elapsed = Date.now() - startTs;
      setFirstMoveHintPulse(
        0.5 +
          0.5 *
            Math.sin((elapsed / 1000) * Math.PI * 2.2 * ONBOARDING_ANIMATION_SPEED),
      );
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [showFirstMoveHints]);

  // Полупрозрачная крестовина прострела Tunnel Gun по 4 направлениям при активном выборе портала
  const portalAimCrosshair = useMemo(
    () =>
      mode === 'PLAY' && selectedPortalColor !== null && !isVictory
        ? buildPortalAimCrosshair({
            playerPos,
            width,
            height,
            walls,
            crates,
            monsters,
            validPortalTargets,
            baseStepX,
          })
        : null,
    [
      mode,
      selectedPortalColor,
      isVictory,
      playerPos,
      width,
      height,
      walls,
      crates,
      monsters,
      validPortalTargets,
      baseStepX,
    ],
  );

  // На победе визуально оставляем монтажника на соседней плитке перед сервером,
  // чтобы куб игрока не перекрывал корпус и монитор сервера EXIT.
  const visualPlayerPos =
    mode === 'PLAY' && isVictory && victoryStandPos
      ? victoryStandPos
      : playerPos;

  const elevatedItems = useMemo(
    () =>
      buildElevatedRenderItems({
        mode,
        width,
        height,
        tiles,
        adjacentTilePairs,
        mechanismAnim,
        mechanismTargets,
        spoolStands,
        hasSpool,
        spoolPos,
        hasPortalGun,
        portalGunPos,
        exitPos,
        exitChannel,
        isExitLocked: isExitVisuallyLocked,
        playerPos: visualPlayerPos,
        crates,
        walls,
        monsters,
      }),
    [
      mode,
      width,
      height,
      tiles,
      adjacentTilePairs,
      mechanismAnim,
      mechanismTargets,
      spoolStands,
      hasSpool,
      spoolPos,
      hasPortalGun,
      portalGunPos,
      exitPos,
      exitChannel,
      isExitVisuallyLocked,
      visualPlayerPos,
      crates,
      walls,
      monsters,
    ],
  );

  const emptyEditSlots = useMemo(
    () => buildEmptyEditSlots(mode, width, height, tiles),
    [mode, width, height, tiles],
  );

  const signalWireLines = useMemo(
    () =>
      buildSignalWireTraces({
        mode,
        sortedPressurePlates,
        adjacentTilePairs,
        exitChannel,
        exitPos,
        tiles,
        baseStepX,
      }),
    [
      mode,
      sortedPressurePlates,
      adjacentTilePairs,
      exitChannel,
      exitPos,
      tiles,
      baseStepX,
    ],
  );

  const hw = baseStepX * TILE_RATIO;
  const hh = baseStepY * TILE_RATIO;
  const slabDepth = Math.max(4.5, hh * 0.3);
  const bridgeDepth = Math.max(3.4, slabDepth * 0.72);

  return (
    <View style={styles.outerWrap} onLayout={handleLayout}>
      <GestureDetector gesture={composedGesture}>
        <View style={styles.container}>
          <Svg width={boardSize.w} height={boardSize.h}>
            <G
              transform={`translate(${translateX.toFixed(2)}, ${translateY.toFixed(2)}) scale(${zoom.toFixed(4)})`}
            >
              <GroundLayerSvg
                mode={mode}
                activeEditorTool={activeEditorTool}
                baseStepX={baseStepX}
                baseStepY={baseStepY}
                hw={hw}
                hh={hh}
                slabDepth={slabDepth}
                bridgeDepth={bridgeDepth}
                tiles={tiles}
                emptyEditSlots={emptyEditSlots}
                groundItems={groundItems}
                adjacentTilePairs={adjacentTilePairs}
                signalWireLines={signalWireLines}
                sortedPressurePlates={sortedPressurePlates}
                pressurePlates={pressurePlates}
                sortedRepeaters={sortedRepeaters}
                crates={crates}
                activeChannels={activeChannels}
                mechanismAnim={mechanismAnim}
                mechanismTargets={mechanismTargets}
                playerStart={playerStart}
                exitPos={exitPos}
                exitChannel={exitChannel}
                isExitLocked={isExitVisuallyLocked}
                portals={portals}
                selectedPortalColor={selectedPortalColor}
                validPortalTargets={validPortalTargets}
                portalAimCrosshair={portalAimCrosshair}
                firstMoveHintDirections={
                  showFirstMoveHints ? firstMoveHintDirections : []
                }
                firstMoveHintPulse={firstMoveHintPulse}
                playerPos={playerPos}
                selectedEdgeStart={selectedEdgeStart}
                cablePath={cablePath}
                cableJacks={cableJacks}
                cabledNodePositions={cabledNodePositions}
                hunterChasePaths={hunterChasePaths}
                threatAttackPhase={threatAttackPhase}
                threatAttackSource={threatAttackSource}
                isVictory={mode === 'PLAY' && isVictory}
                victoryStandPos={victoryStandPos}
                victoryCableProgress={victoryCableProgress}
              />

              <ElevatedLayerSvg
                mode={mode}
                baseStepX={baseStepX}
                hw={hw}
                hh={hh}
                hasSpool={hasSpool}
                hasPortalGun={hasPortalGun}
                isVictory={mode === 'PLAY' && isVictory}
                victoryCableProgress={victoryCableProgress}
                matrixTick={matrixTick}
                activeThreatMonsterId={
                  threatAttackPhase === 'ALERT' || threatAttackPhase === 'ATTACK'
                    ? (threatAttackSource?.monsterId ?? null)
                    : null
                }
                dissolvingEnemy={dissolvingEnemy}
                dissolveProgress={dissolveProgress}
                elevatedItems={elevatedItems}
              />
            </G>
          </Svg>
        </View>
      </GestureDetector>

      <Pressable onPress={handleResetCamera} style={styles.cameraPill}>
        <Text style={styles.cameraPillText}>{zoomPercent}% · ⌖</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrap: {
    flex: 1,
    width: '100%',
    backgroundColor: BOARD_COLORS.paper,
    position: 'relative',
  },
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: BOARD_COLORS.paper,
  },
  cameraPill: {
    position: 'absolute',
    top: 8,
    right: 12,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderWidth: 1.5,
    borderColor: BOARD_COLORS.ink,
    backgroundColor: BOARD_COLORS.white,
  },
  cameraPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: BOARD_COLORS.ink,
    letterSpacing: 0.4,
  },
});

