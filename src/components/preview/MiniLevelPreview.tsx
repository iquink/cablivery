import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Polygon, Rect } from 'react-native-svg';
import { LevelData } from '../../types/game';
import { BOARD_COLORS, CHANNEL_COLORS } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import {
  cropLevelToUsedBounds,
  getMonsterKind,
  getPressurePlateAt,
  hasCrateAt,
  hasRepeaterPosAt,
  hasWallAt,
  parseEdgeKey,
  samePos,
} from '../../core';
import { diamondPoints, pointsAttr } from '../board/isoMath';

export interface MiniLevelPreviewProps {
  readonly level: LevelData;
  readonly size?: number;
}

/**
 * Компактная изометрическая миниатюра уровня для карточек в окне «Уровни» и «Моя библиотека».
 */
export const MiniLevelPreview: React.FC<MiniLevelPreviewProps> = ({
  level: rawLevel,
  size = 56,
}) => {
  const { shellTheme } = useAppPreferences();
  const level = useMemo(() => cropLevelToUsedBounds(rawLevel), [rawLevel]);
  const stepX = useMemo(() => {
    const span = Math.max(4, level.width + level.height);
    return (size - 8) / span;
  }, [size, level.width, level.height]);
  const stepY = stepX * 0.5;
  const hw = stepX * 0.78;
  const hh = stepY * 0.78;

  const uMid = (level.width - level.height) * 0.5;
  const originX = size * 0.5 - uMid * stepX;
  const originY = size * 0.5 - (level.width + level.height - 2) * stepY * 0.5;

  const sortedTiles = useMemo(
    () =>
      [...level.tiles].sort((a, b) =>
        a.x + a.y !== b.x + b.y ? a.x + a.y - (b.x + b.y) : a.x - b.x,
      ),
    [level.tiles],
  );

  return (
    <View
      style={[
        styles.miniBox,
        {
          width: size,
          height: size,
          borderColor: shellTheme.borderStrong,
          backgroundColor: shellTheme.boardBackdrop,
        },
      ]}
    >
      <Svg width={size} height={size}>
        {sortedTiles.map((t) => {
          const sx = originX + (t.x - t.y) * stepX;
          const sy = originY + (t.x + t.y) * stepY;
          const isPlayer = samePos(t, level.playerStart);
          const isExit = samePos(t, level.exitPos);
          const isPortalGun = samePos(t, level.portalGunPos);
          const isHackRemote = samePos(t, level.hackRemotePos ?? null);
          const isInvisibility = samePos(t, level.invisibilityPos ?? null);
          const isRepeater = hasRepeaterPosAt(level.repeaters, t);
          const plate = getPressurePlateAt(level.pressurePlates, t);
          const isCrate = hasCrateAt(level.crates, t);
          const isWall = hasWallAt(level.walls, t);
          const monsterAtTile = level.monsters.find((m) => samePos(m.pos, t));

          let fillColor: string = BOARD_COLORS.white;
          if (isCrate) fillColor = BOARD_COLORS.crateTop;
          else if (isWall) fillColor = BOARD_COLORS.wallTop;
          else if (monsterAtTile) {
            fillColor =
              getMonsterKind(monsterAtTile) === 'HUNTER'
                ? BOARD_COLORS.hunterCalmTop
                : BOARD_COLORS.ink;
          }

          return (
            <G key={`mini-${t.x}-${t.y}`}>
              <Polygon
                points={pointsAttr(diamondPoints(sx, sy, hw, hh))}
                fill={fillColor}
                stroke={BOARD_COLORS.ink}
                strokeWidth={0.9}
              />
              {plate && (
                <Polygon
                  points={pointsAttr(
                    diamondPoints(sx, sy, hw * 0.52, hh * 0.52),
                  )}
                  fill={CHANNEL_COLORS[plate.channel]}
                />
              )}
              {isRepeater && !isCrate && (
                <G>
                  <Rect
                    x={sx - Math.max(2.1, hw * 0.42)}
                    y={sy - Math.max(1.1, hh * 0.24)}
                    width={Math.max(1.6, hw * 0.3)}
                    height={Math.max(2.2, hh * 0.48)}
                    fill={BOARD_COLORS.white}
                    stroke={BOARD_COLORS.ink}
                    strokeWidth={0.85}
                  />
                  <Rect
                    x={sx + Math.max(0.5, hw * 0.12)}
                    y={sy - Math.max(1.1, hh * 0.24)}
                    width={Math.max(1.6, hw * 0.3)}
                    height={Math.max(2.2, hh * 0.48)}
                    fill={BOARD_COLORS.white}
                    stroke={BOARD_COLORS.ink}
                    strokeWidth={0.85}
                  />
                </G>
              )}
              {isPortalGun && (
                <G>
                  <Circle
                    cx={sx - hw * 0.2}
                    cy={sy}
                    r={Math.max(1.2, hw * 0.24)}
                    fill={BOARD_COLORS.orangePortal}
                  />
                  <Circle
                    cx={sx + hw * 0.2}
                    cy={sy}
                    r={Math.max(1.2, hw * 0.24)}
                    fill={BOARD_COLORS.bluePortal}
                  />
                </G>
              )}
              {isHackRemote && (
                <Circle
                  cx={sx}
                  cy={sy}
                  r={Math.max(1.4, hw * 0.3)}
                  fill={BOARD_COLORS.hunterPathLine}
                  stroke={BOARD_COLORS.ink}
                  strokeWidth={0.7}
                />
              )}
              {isInvisibility && (
                <Rect
                  x={sx - Math.max(1.6, hw * 0.32)}
                  y={sy - Math.max(1.2, hh * 0.3)}
                  width={Math.max(3.2, hw * 0.64)}
                  height={Math.max(2.4, hh * 0.6)}
                  fill={BOARD_COLORS.ink}
                  stroke={BOARD_COLORS.white}
                  strokeWidth={0.7}
                />
              )}
              {isPlayer && (
                <Circle
                  cx={sx}
                  cy={sy}
                  r={Math.max(1.4, hw * 0.34)}
                  fill={BOARD_COLORS.ink}
                />
              )}
              {isExit && !isCrate && (
                <G>
                  <Rect
                    x={sx - Math.max(1.8, hw * 0.36)}
                    y={sy - Math.max(2.6, hh * 0.72)}
                    width={Math.max(3.6, hw * 0.72)}
                    height={Math.max(2.4, hh * 0.55)}
                    fill={
                      level.exitChannel
                        ? CHANNEL_COLORS[level.exitChannel]
                        : BOARD_COLORS.white
                    }
                    stroke={BOARD_COLORS.ink}
                    strokeWidth={0.75}
                  />
                  <Rect
                    x={sx - Math.max(1.6, hw * 0.32)}
                    y={sy - Math.max(0.2, hh * 0.1)}
                    width={Math.max(3.2, hw * 0.64)}
                    height={Math.max(1.8, hh * 0.42)}
                    fill={BOARD_COLORS.ink}
                  />
                </G>
              )}
            </G>
          );
        })}

        {level.barriers.map((br) => {
          const parsed = parseEdgeKey(br.key);
          if (!parsed) return null;
          const mx = (parsed[0].x + parsed[1].x) * 0.5;
          const my = (parsed[0].y + parsed[1].y) * 0.5;
          const sx = originX + (mx - my) * stepX;
          const sy = originY + (mx + my) * stepY;
          return (
            <Circle
              key={`mini-br-${br.key}`}
              cx={sx}
              cy={sy}
              r={Math.max(1.3, hw * 0.28)}
              fill={CHANNEL_COLORS[br.channel]}
              stroke={BOARD_COLORS.ink}
              strokeWidth={0.8}
            />
          );
        })}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  miniBox: {
    backgroundColor: BOARD_COLORS.paper,
    borderWidth: 1.5,
    borderColor: BOARD_COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

