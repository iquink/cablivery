import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Defs,
  G,
  Line,
  LinearGradient,
  Polyline,
  Rect,
  Stop,
} from 'react-native-svg';
import { CampaignLevelEntry } from '../../types/game';
import { isCampaignStageUnlocked } from '../../core';
import { BOARD_COLORS, ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { MenuBurgerIcon } from './StudioIcons';

/** Укрупнённые размеры узлов трассы и главной кнопки действия в стиле Swiss. */
const SIDE_NODE_SIZE = 36;
const CURRENT_NODE_SIZE = 56;
const CTA_BUTTON_HEIGHT = 54;
const CTA_TO_CURRENT_GAP = 16;

/** Запас за границами полотна, чтобы крайние узлы и пунктирные сегменты уходили за край экрана. */
const OFFSCREEN_BLEED = 96;

/**
 * Охранная зона под плавающую кнопку меню `☰ CABLIVERY` в верхнем левом углу
 * (`top: 10, left: 14`, ширина ~150px, высота ~40px + визуальный запас):
 * верхние узлы и их подписи не заходят в эту область ни на одном этапе кампании.
 */
const MENU_CLEAR_RIGHT = 176;
const MENU_CLEAR_BOTTOM = 66;

/**
 * Фиксированные в экранных координатах горизонтальные коэффициенты изгибов трассы
 * (доли от `maxDx`), не зависящие от номера текущего этапа `currentIndex`:
 * - верхняя ветвь (`rel < 0`) стабильно отведена вправо от левого верхнего угла (`☰ CABLIVERY`),
 *   сохраняя геометрический зигзаг в правой половине экрана;
 * - нижняя ветвь (`rel > 0`) уходит симметричной ломаной влево-вправо от центра.
 */
const UPPER_SCREEN_FACTORS = [0.92, 0.36, 0.96, 0.46, 0.92, 0.42] as const;
const LOWER_SCREEN_FACTORS = [-0.94, 0.88, -0.84, 0.92, -0.88, 0.86] as const;

type VisibleNodeKind = 'COMPLETED' | 'CURRENT' | 'UPCOMING';

interface PositionedRouteNode {
  readonly stage: CampaignLevelEntry;
  readonly index: number;
  readonly rel: number;
  readonly kind: VisibleNodeKind;
  readonly isCompleted: boolean;
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly opacity: number;
  readonly interactive: boolean;
}

interface EdgeRunoffSegment {
  readonly points: string;
  readonly isCompletedStyle: boolean;
  readonly opacity: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function formatStageNumber(order: number): string {
  return String(order).padStart(2, '0');
}

/** Убирает дублирующий префикс `"01 · "` из названия этапа, так как номер уже выведен в самом узле. */
function stripStageNumberPrefix(title: string): string {
  return title.replace(/^\d+\s*[·•-]\s*/, '').trim() || title;
}

/**
 * Вычисляет фиксированное в экранных координатах горизонтальное смещение слота `rel`
 * относительно центральной оси `cx`.
 *
 * Почему смещение зависит строго от экранного слота `rel`, а не от индекса этапа `currentIndex`:
 * при прохождении этапов номера и карточки движутся вдоль неизменной трассы,
 * форма и фаза изгибов на экране не переворачиваются, а верхняя ветвь всегда отведена вправо
 * от кнопки меню `☰ CABLIVERY`.
 */
function computeScreenRouteOffsetX(
  rel: number,
  y: number,
  cx: number,
  canvasW: number,
  maxDx: number,
): number {
  if (rel === 0) return 0;

  let dx: number;
  if (rel < 0) {
    const stepIdx = (Math.abs(rel) - 1) % UPPER_SCREEN_FACTORS.length;
    dx = UPPER_SCREEN_FACTORS[stepIdx] * maxDx;

    // Для узлов, попадающих по высоте в верхнюю полосу рядом с кнопкой `☰ CABLIVERY`,
    // дополнительно гарантируем свободный зазор слева даже на узких экранах.
    if (y - SIDE_NODE_SIZE * 0.5 < MENU_CLEAR_BOTTOM) {
      const minSafeX = MENU_CLEAR_RIGHT + SIDE_NODE_SIZE * 0.5;
      const maxSafeX = Math.max(minSafeX, canvasW - SIDE_NODE_SIZE * 0.5 - 12);
      const safeX = clamp(Math.max(cx + dx, minSafeX), minSafeX, maxSafeX);
      dx = safeX - cx;
    }
  } else {
    const stepIdx = (rel - 1) % LOWER_SCREEN_FACTORS.length;
    dx = LOWER_SCREEN_FACTORS[stepIdx] * maxDx;
  }

  return dx;
}

/**
 * Строит строгий геометрический отрезок кабельной трассы между точками `(x1, y1)` и `(x2, y2)`
 * из вертикальных, горизонтальных и 45°-фасок без хаотичных кривых (в духе швейцарских схем).
 */
function buildSwissCablePoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) < 1) {
    return `${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
  }

  const midY = y1 + dy * 0.5;
  const signX = dx > 0 ? 1 : -1;
  const signY = dy >= 0 ? 1 : -1;
  const chamfer = Math.min(15, Math.abs(dx) * 0.28, Math.abs(dy) * 0.24);

  const pts: [number, number][] = [
    [x1, y1],
    [x1, midY - signY * chamfer],
    [x1 + signX * chamfer, midY],
    [x2 - signX * chamfer, midY],
    [x2, midY + signY * chamfer],
    [x2, y2],
  ];

  return pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
}

/**
 * Плавно снижает прозрачность узлов и подписей по мере удаления от центра
 * и приближения к верхнему/нижнему краям полотна, не затрагивая центральный узел и CTA.
 */
function computeNodeOpacity(
  rel: number,
  y: number,
  canvasH: number,
  topFogH: number,
  bottomFogH: number,
): number {
  const absRel = Math.abs(rel);
  if (absRel === 0) return 1;

  const distanceOpacity =
    absRel === 1 ? 1 : absRel === 2 ? 0.72 : absRel === 3 ? 0.42 : 0.22;

  let edgeFactor = 1;
  if (rel < 0 && topFogH > 0) {
    const t = clamp(y / (topFogH * 1.12), 0, 1);
    edgeFactor = 0.14 + 0.86 * t;
  } else if (rel > 0 && bottomFogH > 0) {
    const distFromBottom = canvasH - y;
    const t = clamp(distFromBottom / (bottomFogH * 1.12), 0, 1);
    edgeFactor = 0.14 + 0.86 * t;
  }

  return clamp(Math.min(distanceOpacity, edgeFactor), 0.12, 1);
}

export interface StartScreenViewProps {
  readonly campaignStages: readonly CampaignLevelEntry[];
  readonly completedCampaignIds: ReadonlySet<string>;
  readonly campaignCompletedCount: number;
  readonly isCampaignAllCompleted: boolean;
  readonly currentCampaignStageId: string | null;
  readonly isCampaignReplayInProgress: boolean;
  readonly onOpenAppMenu: () => void;
  readonly onPlayCampaignStage: (stage: CampaignLevelEntry) => void;
  readonly onReplayCampaignFromStart: () => void;
  readonly onOpenCampaignStages: () => void;
}

/**
 * Стартовый экран запуска Cablivery в стиле Swiss Minimalism:
 * - единая компактная шапка только с бургер-меню `☰ CABLIVERY` (все прочие разделы — внутри меню);
 * - вертикальная витиеватая кабельная трасса кампании с текущим этапом строго по центру экрана;
 * - крайние сегменты и узлы уходят за верхнюю и нижнюю границы экрана, плавно растворяясь
 *   в «тумане» (падение прозрачности + градиентные маски в цвет фона текущей темы оболочки);
 * - главная контрастная кнопка действия (`СТАРТ` / `ПРОДОЛЖИТЬ` / `ПРОЙТИ ЗАНОВО`) над текущим узлом.
 */
export const StartScreenView: React.FC<StartScreenViewProps> = ({
  campaignStages,
  completedCampaignIds,
  campaignCompletedCount,
  isCampaignAllCompleted,
  currentCampaignStageId,
  isCampaignReplayInProgress,
  onOpenAppMenu,
  onPlayCampaignStage,
  onReplayCampaignFromStart,
  onOpenCampaignStages,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({
    w: 390,
    h: 680,
  });
  const [isLayoutReady, setIsLayoutReady] = useState(false);
  const [isSceneReady, setIsSceneReady] = useState(false);

  const handleCanvasLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setCanvasSize((prev) =>
        Math.abs(prev.w - width) < 1 && Math.abs(prev.h - height) < 1
          ? prev
          : { w: width, h: height },
      );
      setIsLayoutReady(true);
    }
  }, []);

  useEffect(() => {
    if (!isLayoutReady) {
      setIsSceneReady(false);
      return;
    }
    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (!cancelled) {
        setIsSceneReady(true);
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [isLayoutReady]);

  // Финальное состояние 100% прохождения действует только пока игрок не запустил «Пройти заново»:
  // в этом режиме последний этап рисуется как пройденный узел, а над ним показывается «Пройти заново».
  const showCompletedFinishState =
    isCampaignAllCompleted && !isCampaignReplayInProgress;

  // Определяем центральный узел: при активном «Пройти заново» следуем за `currentCampaignStageId`,
  // при обычном прохождении — берём первый непройденный этап, при 100% завершении — финальный этап.
  const currentIndex = useMemo(() => {
    if (campaignStages.length === 0) return -1;
    if (isCampaignReplayInProgress && currentCampaignStageId) {
      const replayIdx = campaignStages.findIndex(
        (stage) => stage.id === currentCampaignStageId,
      );
      if (replayIdx >= 0) {
        return replayIdx;
      }
    }
    const firstUncompleted = campaignStages.findIndex(
      (stage) => !completedCampaignIds.has(stage.id),
    );
    if (firstUncompleted >= 0) {
      return firstUncompleted;
    }
    return campaignStages.length - 1;
  }, [
    campaignStages,
    completedCampaignIds,
    isCampaignReplayInProgress,
    currentCampaignStageId,
  ]);

  const currentStage =
    currentIndex >= 0 ? (campaignStages[currentIndex] ?? null) : null;

  // Строим узлы трассы с выходом за верхнюю и нижнюю границы полотна + параметры градиентного тумана
  const routeLayout = useMemo(() => {
    const w = canvasSize.w;
    const h = canvasSize.h;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const ctaBottomY = cy - CURRENT_NODE_SIZE * 0.5 - CTA_TO_CURRENT_GAP;
    const ctaTopY = ctaBottomY - CTA_BUTTON_HEIGHT;

    // Высота градиентных масок тумана ограничена так, чтобы они не задевали CTA и центральный узел:
    // - `topFogH` / `bottomFogH` мягко растворяют саму линию трассы под подписями этапов;
    // - `outerEdgeFogH` сглаживает обрез крайних узлов на самой кромке экрана.
    const topFogH = clamp(Math.min(h * 0.28, ctaTopY - 12), 78, 196);
    const bottomFogH = clamp(Math.min(h * 0.30, h - (cy + 70)), 86, 212);
    const outerEdgeFogH = clamp(h * 0.10, 44, 74);

    if (currentIndex < 0 || campaignStages.length === 0) {
      return {
        cx,
        cy,
        ctaTopY,
        ctaBottomY,
        topFogH,
        bottomFogH,
        outerEdgeFogH,
        nodes: [] as PositionedRouteNode[],
        topRunoffs: [] as EdgeRunoffSegment[],
        bottomRunoffs: [] as EdgeRunoffSegment[],
      };
    }

    // Постоянный вертикальный ритм: трасса естественно доходит до краёв экрана и выходит за них
    const stepY = clamp(h * 0.132, 82, 102);
    const prevFirstGap = clamp(h * 0.085, 48, 64);
    const prev1Y = ctaTopY - prevFirstGap;
    const nextFirstOffset = clamp(h * 0.165, 104, 122);
    const next1Y = cy + nextFirstOffset;

    // Сколько шагов нужно вверх и вниз, чтобы гарантированно выйти за границы полотна `[-BLEED .. h+BLEED]`
    const maxPrevSteps = Math.max(
      2,
      Math.ceil((prev1Y + OFFSCREEN_BLEED) / stepY) + 1,
    );
    const maxNextSteps = Math.max(
      3,
      Math.ceil((h + OFFSCREEN_BLEED - next1Y) / stepY) + 1,
    );

    const windowStart = Math.max(0, currentIndex - maxPrevSteps);
    const windowEnd = Math.min(
      campaignStages.length - 1,
      currentIndex + maxNextSteps,
    );

    const maxDx = Math.min(72, Math.max(40, w * 0.21));

    const nodes: PositionedRouteNode[] = [];
    for (let idx = windowStart; idx <= windowEnd; idx += 1) {
      const stage = campaignStages[idx];
      const rel = idx - currentIndex;
      const isCompleted = completedCampaignIds.has(stage.id);
      const kind: VisibleNodeKind =
        rel === 0 ? 'CURRENT' : rel < 0 ? 'COMPLETED' : 'UPCOMING';

      let y = cy;
      if (rel < 0) {
        y = prev1Y - (Math.abs(rel) - 1) * stepY;
      } else if (rel > 0) {
        y = next1Y + (rel - 1) * stepY;
      }

      const dx = computeScreenRouteOffsetX(rel, y, cx, w, maxDx);
      const opacity = computeNodeOpacity(rel, y, h, topFogH, bottomFogH);
      // Узлы, ушедшие в глубокий край/за экран, отключаются от тапов во избежание случайных нажатий
      const interactive =
        rel === 0 || (y >= 22 && y <= h - 22 && opacity >= 0.28);

      nodes.push({
        stage,
        index: idx,
        rel,
        kind,
        isCompleted,
        x: cx + dx,
        y,
        dx,
        opacity,
        interactive,
      });
    }

    // Продлеваем кабельную трассу за верхний край экрана по той же фиксированной геометрии:
    // - если есть более ранние этапы или первый видимый узел ещё внутри экрана, ведём ломаную до y < -OFFSCREEN_BLEED;
    // - при 0 пройденных этапах (нет узлов выше CTA) строим вводную пунктирную линию сверху прямо в кнопку «СТАРТ».
    const topRunoffs: EdgeRunoffSegment[] = [];
    const firstNode = nodes[0];
    if (firstNode) {
      let curX = firstNode.rel === 0 ? cx : firstNode.x;
      let curY =
        firstNode.rel === 0
          ? ctaTopY
          : firstNode.y - SIDE_NODE_SIZE * 0.5;
      let virtualRel = firstNode.rel;
      const isLeadInBeforeStart = firstNode.rel === 0;
      let safety = 0;

      while (curY > -OFFSCREEN_BLEED && safety < 6) {
        virtualRel -= 1;
        const nextY = virtualRel === -1 ? prev1Y : curY - stepY;
        const nextDx = computeScreenRouteOffsetX(
          virtualRel,
          nextY,
          cx,
          w,
          maxDx,
        );
        const nextX = cx + nextDx;
        // Крайние пунктирные сегменты идут полупрозрачно и плавно затухают к верхнему краю
        const isCompletedRunoff = !isLeadInBeforeStart && windowStart > 0;
        const segOpacity = isCompletedRunoff
          ? clamp(
              computeNodeOpacity(virtualRel, nextY, h, topFogH, bottomFogH),
              0.16,
              0.68,
            )
          : clamp(0.36 - safety * 0.1, 0.08, 0.36);

        topRunoffs.push({
          points: buildSwissCablePoints(curX, curY, nextX, nextY),
          // Сплошная 4px линия только если выше реально существуют пройденные этапы;
          // до этапа 01 используется приглушённая вводная пунктирная линия.
          isCompletedStyle: isCompletedRunoff,
          opacity: segOpacity,
        });

        curX = nextX;
        curY = nextY;
        safety += 1;
      }
    }

    // Продлеваем кабельную трассу за нижний край экрана (для середины кампании и 100% финиша)
    const bottomRunoffs: EdgeRunoffSegment[] = [];
    const lastNode = nodes[nodes.length - 1];
    if (lastNode) {
      let curX = lastNode.x;
      let curY =
        lastNode.y +
        (lastNode.rel === 0
          ? CURRENT_NODE_SIZE * 0.5
          : SIDE_NODE_SIZE * 0.5);
      let virtualRel = lastNode.rel;
      let safety = 0;

      while (curY < h + OFFSCREEN_BLEED && safety < 6) {
        virtualRel += 1;
        const nextY = virtualRel === 1 ? next1Y : curY + stepY;
        const nextDx = computeScreenRouteOffsetX(
          virtualRel,
          nextY,
          cx,
          w,
          maxDx,
        );
        const nextX = cx + nextDx;
        const segOpacity = clamp(
          computeNodeOpacity(virtualRel, nextY, h, topFogH, bottomFogH) * 0.52,
          0.08,
          0.36,
        );

        bottomRunoffs.push({
          points: buildSwissCablePoints(curX, curY, nextX, nextY),
          isCompletedStyle: false,
          opacity: segOpacity,
        });

        curX = nextX;
        curY = nextY;
        safety += 1;
      }
    }

    return {
      cx,
      cy,
      ctaTopY,
      ctaBottomY,
      topFogH,
      bottomFogH,
      outerEdgeFogH,
      nodes,
      topRunoffs,
      bottomRunoffs,
    };
  }, [canvasSize, campaignStages, completedCampaignIds, currentIndex]);

  const ctaLabel = showCompletedFinishState
    ? t.startScreen.campaignReplayBtn
    : campaignCompletedCount > 0 || isCampaignReplayInProgress
      ? t.startScreen.campaignContinueBtn
      : t.startScreen.campaignStartBtn;

  const handlePrimaryCtaPress = useCallback(() => {
    if (showCompletedFinishState) {
      onReplayCampaignFromStart();
      return;
    }
    if (currentStage) {
      onPlayCampaignStage(currentStage);
      return;
    }
    onOpenCampaignStages();
  }, [
    showCompletedFinishState,
    currentStage,
    onReplayCampaignFromStart,
    onPlayCampaignStage,
    onOpenCampaignStages,
  ]);

  const getStageLabel = useCallback(
    (stage: CampaignLevelEntry) =>
      stripStageNumberPrefix(t.campaignModal.stageTitles[stage.id]),
    [t],
  );

  const completedLineColor = shellTheme.textPrimary;
  const upcomingLineColor = shellTheme.textDisabled;

  return (
    <View style={styles.root}>
      {/* Полотно вертикальной кабельной трассы кампании (скрыто до готовности onLayout и первого кадра) */}
      <View style={styles.routeCanvas} onLayout={handleCanvasLayout}>
        {isLayoutReady && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { opacity: isSceneReady ? 1 : 0 },
            ]}
            pointerEvents={isSceneReady ? 'auto' : 'none'}
          >
            {currentStage ? (
              <>
            {/*
              Векторный слой трассы с градиентным затуханием линий СТРОГО ПОД подписями этапов:
              крайние пунктирные сегменты уходят за границы полотна и мягко растворяются в цвет фона
              оболочки (`shellTheme.bg`), проходя полупрозрачно под текстом без потери читаемости.
            */}
            <Svg
              key={`route-lines-${shellTheme.mode}`}
              width={canvasSize.w}
              height={canvasSize.h}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              <Defs>
                <LinearGradient
                  id="startLineFogTop"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <Stop offset="0%" stopColor={shellTheme.bg} stopOpacity={1} />
                  <Stop
                    offset="25%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0.86}
                  />
                  <Stop
                    offset="60%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0.42}
                  />
                  <Stop
                    offset="100%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0}
                  />
                </LinearGradient>

                <LinearGradient
                  id="startLineFogBottom"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <Stop
                    offset="0%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0}
                  />
                  <Stop
                    offset="40%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0.42}
                  />
                  <Stop
                    offset="75%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0.86}
                  />
                  <Stop
                    offset="100%"
                    stopColor={shellTheme.bg}
                    stopOpacity={1}
                  />
                </LinearGradient>
              </Defs>

              {/* Верхние уходящие за край экрана сегменты трассы */}
              {routeLayout.topRunoffs.map((seg, idx) => (
                <Polyline
                  key={`top-runoff-${idx}`}
                  points={seg.points}
                  fill="none"
                  stroke={
                    seg.isCompletedStyle
                      ? completedLineColor
                      : upcomingLineColor
                  }
                  strokeOpacity={seg.opacity}
                  strokeWidth={seg.isCompletedStyle ? 4 : 2}
                  strokeDasharray={seg.isCompletedStyle ? undefined : '6,5'}
                  strokeLinejoin="miter"
                  strokeLinecap="square"
                />
              ))}

              {/* Отрезки кабельной трассы между соседними узлами */}
              {routeLayout.nodes.map((node, idx) => {
                const nextNode = routeLayout.nodes[idx + 1];
                if (!nextNode) return null;

                const segOpacity = (node.opacity + nextNode.opacity) * 0.5;

                // Между последним пройденным и центральным текущим узлом линия входит в верх кнопки действия,
                // чтобы не перечёркивать её текст; ниже кнопки идёт вертикальный оранжевый коннектор.
                if (node.rel < 0 && nextNode.rel === 0) {
                  return (
                    <Polyline
                      key={`seg-${node.stage.id}-${nextNode.stage.id}`}
                      points={buildSwissCablePoints(
                        node.x,
                        node.y + SIDE_NODE_SIZE * 0.5,
                        routeLayout.cx,
                        routeLayout.ctaTopY,
                      )}
                      fill="none"
                      stroke={completedLineColor}
                      strokeOpacity={segOpacity}
                      strokeWidth={4}
                      strokeLinejoin="miter"
                      strokeLinecap="square"
                    />
                  );
                }

                // Сплошная 4px линия между пройденными узлами выше центра
                if (node.rel < 0 && nextNode.rel < 0) {
                  return (
                    <Polyline
                      key={`seg-${node.stage.id}-${nextNode.stage.id}`}
                      points={buildSwissCablePoints(
                        node.x,
                        node.y + SIDE_NODE_SIZE * 0.5,
                        nextNode.x,
                        nextNode.y - SIDE_NODE_SIZE * 0.5,
                      )}
                      fill="none"
                      stroke={completedLineColor}
                      strokeOpacity={segOpacity}
                      strokeWidth={4}
                      strokeLinejoin="miter"
                      strokeLinecap="square"
                    />
                  );
                }

                // Полупрозрачная пунктирная 2px линия к предстоящим узлам ниже центра
                // (сниженная прозрачность позволяет ей аккуратно проходить под подписями этапов)
                const startHalf =
                  node.rel === 0
                    ? CURRENT_NODE_SIZE * 0.5
                    : SIDE_NODE_SIZE * 0.5;
                const dashedOpacity = clamp(segOpacity * 0.62, 0.14, 0.62);
                return (
                  <Polyline
                    key={`seg-${node.stage.id}-${nextNode.stage.id}`}
                    points={buildSwissCablePoints(
                      node.x,
                      node.y + startHalf,
                      nextNode.x,
                      nextNode.y - SIDE_NODE_SIZE * 0.5,
                    )}
                    fill="none"
                    stroke={upcomingLineColor}
                    strokeOpacity={dashedOpacity}
                    strokeWidth={2}
                    strokeDasharray="6,5"
                    strokeLinejoin="miter"
                    strokeLinecap="square"
                  />
                );
              })}

              {/* Нижние уходящие за край экрана сегменты трассы */}
              {routeLayout.bottomRunoffs.map((seg, idx) => (
                <Polyline
                  key={`bot-runoff-${idx}`}
                  points={seg.points}
                  fill="none"
                  stroke={upcomingLineColor}
                  strokeOpacity={seg.opacity}
                  strokeWidth={2}
                  strokeDasharray="6,5"
                  strokeLinejoin="miter"
                  strokeLinecap="square"
                />
              ))}

              {/* Мягкое растворение линий трассы в цвет фона оболочки под слоем узлов и подписей */}
              <Rect
                x={0}
                y={0}
                width={canvasSize.w}
                height={routeLayout.topFogH}
                fill="url(#startLineFogTop)"
              />
              <Rect
                x={0}
                y={Math.max(0, canvasSize.h - routeLayout.bottomFogH)}
                width={canvasSize.w}
                height={routeLayout.bottomFogH}
                fill="url(#startLineFogBottom)"
              />

              {/* Соединительный штрих между главной кнопкой действия и центральным узлом */}
              <G>
                <Line
                  x1={routeLayout.cx}
                  y1={routeLayout.ctaBottomY}
                  x2={routeLayout.cx}
                  y2={routeLayout.cy - CURRENT_NODE_SIZE * 0.5}
                  stroke={
                    showCompletedFinishState
                      ? completedLineColor
                      : BOARD_COLORS.orangePortal
                  }
                  strokeWidth={4}
                />
                <Rect
                  x={routeLayout.cx - 3.5}
                  y={routeLayout.ctaBottomY - 3.5}
                  width={7}
                  height={7}
                  fill={
                    showCompletedFinishState
                      ? completedLineColor
                      : BOARD_COLORS.orangePortal
                  }
                />
              </G>
            </Svg>

            {/* Главная контрастная кнопка действия прямо над центральным текущим узлом (вне зоны тумана) */}
            <View
              pointerEvents="box-none"
              style={[
                styles.ctaAnchor,
                {
                  top: routeLayout.ctaTopY,
                  height: CTA_BUTTON_HEIGHT,
                },
              ]}
            >
              <Pressable
                onPress={handlePrimaryCtaPress}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.ctaButton,
                  pressed && styles.btnPressed,
                ]}
              >
                <View style={styles.ctaAccentBar} />
                <Text style={styles.ctaButtonText}>{ctaLabel}</Text>
              </Pressable>
            </View>

            {/* Узлы трассы и подписи этапов с плавным затуханием к краям экрана */}
            {routeLayout.nodes.map((node) => {
              const numText = formatStageNumber(node.stage.order);
              const stageTitle = getStageLabel(node.stage);

              if (node.kind === 'CURRENT') {
                const isFinalCompletedCenter = showCompletedFinishState;
                return (
                  <React.Fragment key={node.stage.id}>
                    <Pressable
                      onPress={() => onPlayCampaignStage(node.stage)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isFinalCompletedCenter
                          ? t.startScreen.stageCompletedA11y(
                              node.stage.order,
                              stageTitle,
                            )
                          : t.startScreen.stageCurrentA11y(
                              node.stage.order,
                              stageTitle,
                            )
                      }
                      style={({ pressed }) => [
                        styles.currentNode,
                        {
                          left: node.x - CURRENT_NODE_SIZE * 0.5,
                          top: node.y - CURRENT_NODE_SIZE * 0.5,
                        },
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.currentNodeInner,
                          isFinalCompletedCenter &&
                            styles.currentNodeInnerCompleted,
                        ]}
                      >
                        <Text
                          style={[
                            styles.currentNodeNumber,
                            isFinalCompletedCenter &&
                              styles.currentNodeNumberCompleted,
                          ]}
                        >
                          {numText}
                        </Text>
                      </View>
                      {isFinalCompletedCenter && (
                        <View style={styles.completedCenterCheckBadge}>
                          <Text style={styles.completedCenterCheckText}>✓</Text>
                        </View>
                      )}
                    </Pressable>

                    {/* Название текущего этапа строго под центральным узлом с полупрозрачной подложкой */}
                    <View
                      pointerEvents="none"
                      style={[
                        styles.currentLabelAnchor,
                        { top: node.y + CURRENT_NODE_SIZE * 0.5 + 10 },
                      ]}
                    >
                      <View style={styles.currentLabelPill}>
                        <View style={styles.currentLabelVeil} />
                        <Text
                          numberOfLines={1}
                          style={styles.currentLabelText}
                        >
                          {stageTitle}
                        </Text>
                      </View>
                    </View>
                  </React.Fragment>
                );
              }

              const isCompletedNode = node.kind === 'COMPLETED';
              // Подпись выносится в более широкую сторону относительно зигзага, чтобы названия не обрезались.
              // В верхнем левом углу под кнопкой `☰ CABLIVERY` подпись не пересекает кнопку меню.
              const isNearTopMenu = node.y - 11 < MENU_CLEAR_BOTTOM;
              let labelOnRight = node.dx <= 0;
              let labelLeft = labelOnRight
                ? node.x + SIDE_NODE_SIZE * 0.5 + 14
                : 16;
              let labelWidth = labelOnRight
                ? Math.max(88, canvasSize.w - labelLeft - 16)
                : Math.max(88, node.x - SIDE_NODE_SIZE * 0.5 - 14 - 16);
              let showSideLabel = true;

              if (isNearTopMenu && !labelOnRight) {
                const clampedLeft = Math.max(16, MENU_CLEAR_RIGHT);
                const leftRoom =
                  node.x - SIDE_NODE_SIZE * 0.5 - 12 - clampedLeft;
                const rightStart = node.x + SIDE_NODE_SIZE * 0.5 + 12;
                const rightRoom = canvasSize.w - rightStart - 12;
                if (leftRoom >= 64) {
                  labelLeft = clampedLeft;
                  labelWidth = leftRoom;
                } else if (rightRoom >= 60) {
                  labelOnRight = true;
                  labelLeft = rightStart;
                  labelWidth = rightRoom;
                } else {
                  showSideLabel = false;
                }
              }

              const handleNodePress = () => {
                if (
                  isCampaignStageUnlocked(
                    campaignStages,
                    node.stage.id,
                    completedCampaignIds,
                  )
                ) {
                  onPlayCampaignStage(node.stage);
                } else {
                  onOpenCampaignStages();
                }
              };

              return (
                <React.Fragment key={node.stage.id}>
                  <Pressable
                    disabled={!node.interactive}
                    onPress={handleNodePress}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={
                      isCompletedNode
                        ? t.startScreen.stageCompletedA11y(
                            node.stage.order,
                            stageTitle,
                          )
                        : t.startScreen.stageUpcomingA11y(
                            node.stage.order,
                            stageTitle,
                          )
                    }
                    style={({ pressed }) => [
                      styles.sideNode,
                      isCompletedNode
                        ? styles.completedNode
                        : styles.upcomingNode,
                      {
                        left: node.x - SIDE_NODE_SIZE * 0.5,
                        top: node.y - SIDE_NODE_SIZE * 0.5,
                        opacity: node.opacity,
                      },
                      pressed && node.interactive && styles.btnPressed,
                    ]}
                  >
                    <Text
                      style={
                        isCompletedNode
                          ? styles.completedNodeNumber
                          : styles.upcomingNodeNumber
                      }
                    >
                      {numText}
                    </Text>
                  </Pressable>

                  {showSideLabel && (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.sideLabelBox,
                        {
                          left: labelLeft,
                          width: labelWidth,
                          top: node.y - 11,
                          opacity: node.opacity,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.sideLabelText,
                          !isCompletedNode && styles.upcomingLabelText,
                          { textAlign: labelOnRight ? 'left' : 'right' },
                        ]}
                      >
                        {stageTitle}
                      </Text>
                    </View>
                  )}
                </React.Fragment>
              );
            })}

            {/*
              Узкая верхняя/нижняя кромка тумана поверх крайних узлов на самом обрезе экрана:
              смягчает выход дальних квадратов за пределы контейнера, не перекрывая читаемые подписи,
              CTA-кнопку и центральный узел (`pointerEvents="none"`).
            */}
            <Svg
              key={`route-edge-fog-${shellTheme.mode}`}
              width={canvasSize.w}
              height={canvasSize.h}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              <Defs>
                <LinearGradient
                  id="startRouteEdgeFogTop"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <Stop offset="0%" stopColor={shellTheme.bg} stopOpacity={1} />
                  <Stop
                    offset="45%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0.62}
                  />
                  <Stop
                    offset="100%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0}
                  />
                </LinearGradient>

                <LinearGradient
                  id="startRouteEdgeFogBottom"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <Stop
                    offset="0%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0}
                  />
                  <Stop
                    offset="55%"
                    stopColor={shellTheme.bg}
                    stopOpacity={0.62}
                  />
                  <Stop
                    offset="100%"
                    stopColor={shellTheme.bg}
                    stopOpacity={1}
                  />
                </LinearGradient>
              </Defs>

              <Rect
                x={0}
                y={0}
                width={canvasSize.w}
                height={routeLayout.outerEdgeFogH}
                fill="url(#startRouteEdgeFogTop)"
              />
              <Rect
                x={0}
                y={Math.max(0, canvasSize.h - routeLayout.outerEdgeFogH)}
                width={canvasSize.w}
                height={routeLayout.outerEdgeFogH}
                fill="url(#startRouteEdgeFogBottom)"
              />
            </Svg>
          </>
            ) : (
              <View style={styles.emptyWrap}>
                <Text style={styles.emptyText}>
                  {t.campaignModal.emptyTitle}
                </Text>
              </View>
            )}
          </View>
        )}

        {(!isLayoutReady || !isSceneReady) && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={shellTheme.textPrimary} />
          </View>
        )}
      </View>

      {/* Плавающая кнопка меню ☰ CABLIVERY в верхнем левом углу поверх трассы (без полосы шапки и разделителя) */}
      <Pressable
        onPress={onOpenAppMenu}
        accessibilityRole="button"
        accessibilityLabel={t.header.brandMenuA11y}
        style={({ pressed }) => [
          styles.brandBadge,
          pressed && styles.btnPressed,
        ]}
      >
        <MenuBurgerIcon color={shellTheme.brandBadgeText} size={15} />
        <Text style={styles.brandBadgeText}>CABLIVERY</Text>
      </Pressable>
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: shell.bg,
      position: 'relative',
    },
    btnPressed: {
      opacity: 0.74,
    },
    brandBadge: {
      position: 'absolute',
      top: 10,
      left: 14,
      zIndex: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingVertical: 9,
      paddingHorizontal: 14,
      backgroundColor: shell.brandBadgeBg,
      borderWidth: 2.2,
      borderColor: shell.brandBadgeBorder,
    },
    brandBadgeText: {
      fontSize: 13.5,
      fontWeight: '900',
      letterSpacing: 1.2,
      color: shell.brandBadgeText,
    },
    routeCanvas: {
      flex: 1,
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
      backgroundColor: shell.bg,
    },
    ctaAnchor: {
      position: 'absolute',
      left: 0,
      right: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ctaButton: {
      minWidth: 212,
      height: CTA_BUTTON_HEIGHT,
      paddingHorizontal: 28,
      backgroundColor: shell.accentFill,
      borderWidth: 2.5,
      borderColor: shell.borderStrong,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    ctaAccentBar: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: 6,
      backgroundColor: BOARD_COLORS.orangePortal,
    },
    ctaButtonText: {
      fontSize: 16,
      fontWeight: '900',
      letterSpacing: 1.8,
      color: shell.accentText,
      textTransform: 'uppercase',
    },
    currentNode: {
      position: 'absolute',
      width: CURRENT_NODE_SIZE,
      height: CURRENT_NODE_SIZE,
      backgroundColor: shell.bg,
      borderWidth: 3,
      borderColor: shell.borderStrong,
      padding: 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    currentNodeInner: {
      width: '100%',
      height: '100%',
      backgroundColor: BOARD_COLORS.orangePortal,
      alignItems: 'center',
      justifyContent: 'center',
    },
    currentNodeInnerCompleted: {
      backgroundColor: shell.accentFill,
    },
    currentNodeNumber: {
      fontSize: 19,
      fontWeight: '900',
      letterSpacing: 1,
      color: BOARD_COLORS.white,
    },
    currentNodeNumberCompleted: {
      color: shell.accentText,
    },
    completedCenterCheckBadge: {
      position: 'absolute',
      top: -6,
      right: -6,
      width: 20,
      height: 20,
      backgroundColor: shell.successBadgeBg,
      borderWidth: 2,
      borderColor: shell.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    completedCenterCheckText: {
      fontSize: 11,
      fontWeight: '900',
      lineHeight: 13,
      color: BOARD_COLORS.white,
    },
    currentLabelAnchor: {
      position: 'absolute',
      left: 16,
      right: 16,
      alignItems: 'center',
    },
    currentLabelPill: {
      position: 'relative',
      paddingHorizontal: 12,
      paddingVertical: 3,
    },
    currentLabelVeil: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: shell.bg,
      opacity: 0.56,
    },
    currentLabelText: {
      fontSize: 15,
      fontWeight: '900',
      letterSpacing: 1.1,
      color: shell.textPrimary,
      textTransform: 'uppercase',
      textAlign: 'center',
    },
    sideNode: {
      position: 'absolute',
      width: SIDE_NODE_SIZE,
      height: SIDE_NODE_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
    },
    completedNode: {
      backgroundColor: shell.accentFill,
      borderWidth: 2.2,
      borderColor: shell.borderStrong,
    },
    completedNodeNumber: {
      fontSize: 14,
      fontWeight: '900',
      letterSpacing: 0.5,
      color: shell.accentText,
    },
    upcomingNode: {
      backgroundColor: shell.bg,
      borderWidth: 2,
      borderColor: shell.textDisabled,
    },
    upcomingNodeNumber: {
      fontSize: 14,
      fontWeight: '800',
      letterSpacing: 0.5,
      color: shell.textDisabled,
    },
    sideLabelBox: {
      position: 'absolute',
      height: 22,
      justifyContent: 'center',
    },
    sideLabelText: {
      fontSize: 12.5,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: shell.textSecondary,
      textTransform: 'uppercase',
    },
    upcomingLabelText: {
      color: shell.textDisabled,
    },
    emptyWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    emptyText: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.8,
      color: shell.textSecondary,
      textAlign: 'center',
    },
  });
}
