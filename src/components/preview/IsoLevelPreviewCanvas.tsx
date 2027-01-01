import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { G } from 'react-native-svg';
import { LevelData, RepeaterNode } from '../../types/game';
import { BOARD_COLORS } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import {
  cropLevelToUsedBounds,
  getActiveChannels,
  hasTile,
  samePos,
} from '../../core';
import { ElevatedLayerSvg } from '../board/ElevatedLayerSvg';
import { GroundLayerSvg } from '../board/GroundLayerSvg';
import {
  TILE_RATIO,
  clamp,
  computeDioramaWorldBounds,
} from '../board/isoMath';
import {
  buildAdjacentTilePairs,
  buildElevatedRenderItems,
  buildGroundRenderItems,
  sortByIsoDepth,
} from '../board/sceneGraph';

export interface IsoLevelPreviewCanvasProps {
  readonly level: LevelData;
  readonly height?: number;
}

const EMPTY_MECHANISM_MAP: Readonly<Record<string, number>> = {};

/**
 * Увеличенное изометрическое превью карты в режиме чистого просмотра (без кнопок редактирования и HUD).
 * Всегда рендерится на светлом чертёжном полотне `BOARD_COLORS.paper`, автоматически центрируя
 * и масштабируя обрезанную диораму уровня внутри заданного прямоугольника.
 */
export const IsoLevelPreviewCanvas: React.FC<IsoLevelPreviewCanvasProps> = ({
  level: rawLevel,
  height = 216,
}) => {
  const { shellTheme } = useAppPreferences();
  const [viewSize, setViewSize] = useState<{ w: number; h: number }>({
    w: 310,
    h: height,
  });
  const [isLayoutReady, setIsLayoutReady] = useState(false);
  const [isRenderReady, setIsRenderReady] = useState(false);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const { width: lw, height: lh } = e.nativeEvent.layout;
    if (lw > 0 && lh > 0) {
      setViewSize((prev) =>
        Math.abs(prev.w - lw) < 1 && Math.abs(prev.h - lh) < 1
          ? prev
          : { w: lw, h: lh },
      );
      setIsLayoutReady(true);
    }
  }, []);

  useEffect(() => {
    if (!isLayoutReady) {
      setIsRenderReady(false);
      return;
    }
    setIsRenderReady(false);
    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (!cancelled) {
        setIsRenderReady(true);
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [isLayoutReady, rawLevel, viewSize.w, viewSize.h]);

  const level = useMemo(() => cropLevelToUsedBounds(rawLevel), [rawLevel]);

  const baseStepX = 44;
  const baseStepY = baseStepX * 0.5;
  const hw = baseStepX * TILE_RATIO;
  const hh = baseStepY * TILE_RATIO;
  const slabDepth = Math.max(4.5, hh * 0.3);
  const bridgeDepth = Math.max(3.4, slabDepth * 0.72);

  const adjacentTilePairs = useMemo(
    () => buildAdjacentTilePairs(level.tiles, level.edges, level.barriers),
    [level.tiles, level.edges, level.barriers],
  );

  const groundItems = useMemo(
    () => buildGroundRenderItems(level.tiles, adjacentTilePairs),
    [level.tiles, adjacentTilePairs],
  );

  const sortedRepeaters = useMemo<RepeaterNode[]>(
    () =>
      sortByIsoDepth(
        level.repeaters
          .filter((pos) => hasTile(level.tiles, pos))
          .map((pos, idx) => ({
            id: `prev-rep-${idx}-${pos.x}-${pos.y}`,
            pos,
            isConnected: samePos(pos, level.playerStart),
          })),
        (r) => r.pos,
      ),
    [level.repeaters, level.tiles, level.playerStart],
  );

  const sortedPressurePlates = useMemo(
    () =>
      sortByIsoDepth(
        level.pressurePlates.filter((p) => hasTile(level.tiles, p.pos)),
        (p) => p.pos,
      ),
    [level.pressurePlates, level.tiles],
  );

  const activeChannels = useMemo(
    () =>
      getActiveChannels(
        level.pressurePlates,
        level.playerStart,
        level.crates,
        level.monsters,
      ),
    [level.pressurePlates, level.playerStart, level.crates, level.monsters],
  );

  const isExitLocked = useMemo(() => {
    if (sortedRepeaters.some((r) => !r.isConnected)) return true;
    if (level.exitChannel && !activeChannels[level.exitChannel]) return true;
    return false;
  }, [sortedRepeaters, level.exitChannel, activeChannels]);

  const elevatedItems = useMemo(
    () =>
      buildElevatedRenderItems({
        mode: 'PLAY',
        width: level.width,
        height: level.height,
        tiles: level.tiles,
        adjacentTilePairs,
        mechanismAnim: EMPTY_MECHANISM_MAP,
        mechanismTargets: EMPTY_MECHANISM_MAP,
        spoolStands: level.spoolStands,
        hasSpool: true,
        spoolPos: null,
        hasPortalGun: false,
        portalGunPos: level.portalGunPos,
        hasHackRemote: false,
        hackRemotePos: level.hackRemotePos ?? null,
        hasInvisibility: false,
        invisibilityPos: level.invisibilityPos ?? null,
        exitPos: level.exitPos,
        exitChannel: level.exitChannel,
        // В статическом предпросмотре показываем сервер поднятым, чтобы точка финиша сразу читалась на схеме
        isExitLocked: false,
        playerPos: level.playerStart,
        crates: level.crates,
        walls: level.walls,
        monsters: level.monsters,
      }),
    [level, adjacentTilePairs],
  );

  const { zoom, translateX, translateY } = useMemo(() => {
    const bounds = computeDioramaWorldBounds(
      'PLAY',
      level.tiles,
      level.width,
      level.height,
      baseStepX,
    );
    const padX = 18;
    const padY = 18;
    const availW = Math.max(40, viewSize.w - padX * 2);
    const availH = Math.max(40, viewSize.h - padY * 2);
    const fitZoom = clamp(
      Math.min(
        availW / Math.max(1, bounds.worldW),
        availH / Math.max(1, bounds.worldH),
      ),
      0.15,
      1.12,
    );
    return {
      zoom: fitZoom,
      translateX: viewSize.w * 0.5 - bounds.centerX * fitZoom,
      translateY: viewSize.h * 0.5 - bounds.centerY * fitZoom,
    };
  }, [level.tiles, level.width, level.height, viewSize.w, viewSize.h]);

  return (
    <View
      onLayout={handleLayout}
      pointerEvents="none"
      style={[
        styles.canvasFrame,
        {
          height,
          borderColor: shellTheme.borderStrong,
          backgroundColor: shellTheme.boardBackdrop,
        },
      ]}
    >
      {isLayoutReady && (
        <View
          style={[
            StyleSheet.absoluteFill,
            { opacity: isRenderReady ? 1 : 0 },
          ]}
        >
          <Svg width={viewSize.w} height={viewSize.h}>
            <G
              transform={`translate(${translateX.toFixed(2)}, ${translateY.toFixed(2)}) scale(${zoom.toFixed(4)})`}
            >
              <GroundLayerSvg
                mode="PLAY"
                activeEditorTool="TILE"
                baseStepX={baseStepX}
                baseStepY={baseStepY}
                hw={hw}
                hh={hh}
                slabDepth={slabDepth}
                bridgeDepth={bridgeDepth}
                boardSlabRim={shellTheme.boardSlabRim}
                ghostStroke={shellTheme.boardGhostStroke}
                tiles={level.tiles}
                emptyEditSlots={[]}
                groundItems={groundItems}
                adjacentTilePairs={adjacentTilePairs}
                signalWireLines={[]}
                sortedPressurePlates={sortedPressurePlates}
                pressurePlates={level.pressurePlates}
                sortedRepeaters={sortedRepeaters}
                crates={level.crates}
                activeChannels={activeChannels}
                mechanismAnim={EMPTY_MECHANISM_MAP}
                mechanismTargets={EMPTY_MECHANISM_MAP}
                playerStart={level.playerStart}
                exitPos={level.exitPos}
                exitChannel={level.exitChannel}
                isExitLocked={isExitLocked}
                portals={{ orange: null, blue: null }}
                selectedPortalColor={null}
                validPortalTargets={[]}
                selectedEdgeStart={null}
                cablePath={[]}
                cableJacks={[]}
                cabledNodePositions={[]}
              />

              <ElevatedLayerSvg
                mode="PLAY"
                baseStepX={baseStepX}
                hw={hw}
                hh={hh}
                hasSpool
                hasPortalGun={false}
                elevatedItems={elevatedItems}
              />
            </G>
          </Svg>
        </View>
      )}

      {(!isLayoutReady || !isRenderReady) && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color={shellTheme.textPrimary} />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  canvasFrame: {
    width: '100%',
    backgroundColor: BOARD_COLORS.paper,
    borderWidth: 2,
    position: 'relative',
    overflow: 'hidden',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
