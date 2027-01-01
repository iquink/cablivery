import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Polygon, Rect } from 'react-native-svg';
import { GestureDetector } from 'react-native-gesture-handler';
import {
  BarrierEdge,
  CableSegment,
  CrateEntity,
  CrateMoveOption,
  EdgeKey,
  EditorTool,
  EliminatedMonsterInfo,
  GridDirection,
  GridPos,
  InvisibilityState,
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
import { CONTROL_HEIGHTS } from '../../theme/spacing';
import { useAppPreferences } from '../../i18n';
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
  readonly hasHackRemote?: boolean;
  readonly hackRemotePos?: GridPos | null;
  readonly hasInvisibility?: boolean;
  readonly invisibilityPos?: GridPos | null;
  readonly invisibilityState?: InvisibilityState;
  readonly onPressInvisibility?: () => void;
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
  /** Активен ли режим прицеливания одноразового радиопульта взлома. */
  readonly selectedHackRemote?: boolean;
  /** ID монстров, подсвеченных ярко-красным контуром при выборе радиопульта. */
  readonly hackTargetIds?: readonly string[];
  /** Позиции монстров, подсвеченных ярко-красным контуром при выборе радиопульта. */
  readonly hackTargetPositions?: readonly GridPos[];
  /** Доступные направления первого шага на первом уровне кампании (мигающие стрелки). */
  readonly firstMoveHintDirections?: readonly GridDirection[];
  /** Доступные направления сдвига/отката соседних ящиков (мигающие чёрные стрелки). */
  readonly crateMoveOptions?: readonly CrateMoveOption[];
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
  hasHackRemote = false,
  hackRemotePos = null,
  hasInvisibility = false,
  invisibilityPos = null,
  invisibilityState = 'NONE',
  onPressInvisibility,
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
  selectedHackRemote = false,
  hackTargetIds = [],
  hackTargetPositions = [],
  firstMoveHintDirections = [],
  crateMoveOptions = [],
  activeEditorTool,
  onSwipeDirection,
  onTapCell,
  onTapOutsideCell,
  onLongPressCell,
  onToggleEdge,
}) => {
  const { shellTheme } = useAppPreferences();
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
      hackRemotePos: hasHackRemote ? null : hackRemotePos,
      invisibilityPos: hasInvisibility ? null : invisibilityPos,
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
    hasHackRemote,
    hackRemotePos,
    hasInvisibility,
    invisibilityPos,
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

  // Мигание стрелок на доступных соседних клетках (первый ход + стрелки движения ящиков)
  const [firstMoveHintPulse, setFirstMoveHintPulse] = useState<number>(1);
  const showFirstMoveHints =
    mode === 'PLAY' &&
    !isVictory &&
    playerPos !== null &&
    firstMoveHintDirections.length > 0;
  const showCrateMoveArrows =
    mode === 'PLAY' &&
    !isVictory &&
    selectedPortalColor === null &&
    !selectedHackRemote &&
    crateMoveOptions.length > 0;

  useEffect(() => {
    if (!showFirstMoveHints && !showCrateMoveArrows) {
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
  }, [showFirstMoveHints, showCrateMoveArrows]);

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
        hasHackRemote,
        hackRemotePos,
        hasInvisibility,
        invisibilityPos,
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
      hasHackRemote,
      hackRemotePos,
      hasInvisibility,
      invisibilityPos,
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
    <View
      style={[styles.outerWrap, { backgroundColor: shellTheme.boardBackdrop }]}
      onLayout={handleLayout}
    >
      <GestureDetector gesture={composedGesture}>
        <View
          style={[
            styles.container,
            { backgroundColor: shellTheme.boardBackdrop },
          ]}
        >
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
                boardSlabRim={shellTheme.boardSlabRim}
                ghostStroke={shellTheme.boardGhostStroke}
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
                hackTargetPositions={
                  mode === 'PLAY' && selectedHackRemote
                    ? hackTargetPositions
                    : []
                }
                portalAimCrosshair={portalAimCrosshair}
                firstMoveHintDirections={
                  showFirstMoveHints ? firstMoveHintDirections : []
                }
                firstMoveHintPulse={firstMoveHintPulse}
                crateMoveOptions={showCrateMoveArrows ? crateMoveOptions : []}
                crateArrowPulse={firstMoveHintPulse}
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
                hasHackRemote={hasHackRemote}
                hackTargetIds={
                  mode === 'PLAY' && selectedHackRemote ? hackTargetIds : []
                }
                invisibilityState={
                  mode === 'PLAY' ? invisibilityState : 'NONE'
                }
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

      <Pressable
        onPress={handleResetCamera}
        style={[
          styles.cameraPill,
          mode === 'PLAY' && hasInvisibility && !isVictory
            ? styles.cameraPillShiftedForNinja
            : undefined,
          {
            backgroundColor: shellTheme.surface,
            borderColor: shellTheme.borderStrong,
          },
        ]}
      >
        <Text
          style={[styles.cameraPillText, { color: shellTheme.textPrimary }]}
        >
          {zoomPercent}% · ⌖
        </Text>
      </Pressable>

      {/* Квадратная кнопка бонуса невидимости «ниндзя» без подписей (2× от обычной кнопки управления) */}
      {mode === 'PLAY' && hasInvisibility && !isVictory && (
        <Pressable
          onPress={onPressInvisibility}
          accessibilityRole="button"
          accessibilityLabel="Ninja invisibility"
          style={[
            styles.ninjaActionButton,
            {
              backgroundColor:
                invisibilityState === 'ACTIVE'
                  ? BOARD_COLORS.ink
                  : shellTheme.surface,
              borderColor:
                invisibilityState === 'ARMED'
                  ? BOARD_COLORS.ink
                  : shellTheme.borderStrong,
              borderWidth: invisibilityState === 'ARMED' ? 3.5 : 2,
            },
          ]}
        >
          <Svg width={34} height={34} viewBox="0 0 34 34">
            {/* Хвостики повязки ниндзя */}
            <Line
              x1={7}
              y1={14}
              x2={2.5}
              y2={10}
              stroke={
                invisibilityState === 'ACTIVE'
                  ? BOARD_COLORS.white
                  : shellTheme.textPrimary
              }
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Line
              x1={7}
              y1={17.5}
              x2={3}
              y2={20}
              stroke={
                invisibilityState === 'ACTIVE'
                  ? BOARD_COLORS.white
                  : shellTheme.textPrimary
              }
              strokeWidth={2}
              strokeLinecap="round"
            />
            {/* Силуэт головы/маски ниндзя */}
            <Rect
              x={7}
              y={7}
              width={20}
              height={20}
              rx={4}
              fill={
                invisibilityState === 'ACTIVE'
                  ? BOARD_COLORS.white
                  : BOARD_COLORS.ink
              }
              stroke={
                invisibilityState === 'ACTIVE'
                  ? BOARD_COLORS.white
                  : shellTheme.borderStrong
              }
              strokeWidth={1.6}
            />
            {/* Прорезь маски */}
            <Polygon
              points="10,14 24,14 22.5,20 11.5,20"
              fill={
                invisibilityState === 'ACTIVE'
                  ? BOARD_COLORS.ink
                  : BOARD_COLORS.white
              }
            />
            <Circle
              cx={14.2}
              cy={17}
              r={1.7}
              fill={
                invisibilityState === 'ACTIVE'
                  ? BOARD_COLORS.white
                  : BOARD_COLORS.ink
              }
            />
            <Circle
              cx={19.8}
              cy={17}
              r={1.7}
              fill={
                invisibilityState === 'ACTIVE'
                  ? BOARD_COLORS.white
                  : BOARD_COLORS.ink
              }
            />
          </Svg>
        </Pressable>
      )}
    </View>
  );
};

const NINJA_BTN_SIZE = CONTROL_HEIGHTS.iconSm * 2;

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
  cameraPillShiftedForNinja: {
    right: NINJA_BTN_SIZE + 20,
  },
  ninjaActionButton: {
    position: 'absolute',
    top: 8,
    right: 12,
    width: NINJA_BTN_SIZE,
    height: NINJA_BTN_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: BOARD_COLORS.ink,
    letterSpacing: 0.4,
  },
});

