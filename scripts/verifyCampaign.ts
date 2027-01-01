/**
 * Программный валидатор 35-уровневой сюжетной кампании Cablivery поверх `src/core` и `levelCodec`.
 *
 * Проверяет для каждого из 35 этапов `CAMPAIGN_LEVELS`:
 *  1. Последовательность `id` (`campaign-01..campaign-35`), `order` (`1..35`) и симметрию `RU/EN` заголовков.
 *  2. Круговое кодирование `encodeLevel -> decodeLevel -> sanitizeLevelData` без потери объектов
 *     и готовность к игре через `validateLevelForPlay`.
 *  3. Разрешимость через `solveLevel` (`fullExplore: false`, с индивидуальным `maxSolveNodes` без обрезки `truncated`).
 *  4. Независимый прогон найденного маршрута через `replay` с проверкой всех условий `VICTORY`
 *     (позиция на `EXIT`, катушка в руках, запитаны все репитеры, активен `exitChannel`, соблюдена
 *     смета `Hardcore`) и полной обратимости стека `undoGame` до исходного `stateKey`.
 *  5. Необходимость целевой механики каждого этапа (абляции, ловушки софтлока, метрики охотников/порталов и провал маршрута «в лоб»).
 *
 * Режимы запуска после компиляции `npx tsc -p scripts/tsconfig.json`:
 *  - без аргументов или `--existing-campaign`: проверяет все 35 уровней `CAMPAIGN_LEVELS`;
 *  - `"CABLIVERY:..."`: декодирует и проверяет произвольный код уровня из командной строки.
 */
import {
  ALL_DIRECTIONS,
  CAMPAIGN_LEVELS,
  CampaignLevelEntry,
  DEFAULT_MAX_UNDOS,
  MAX_GRID_SIZE,
  applyEditorEdgeToggle,
  applyEditorTileTap,
  applyEditorTileTapWithShift,
  areAllRepeatersConnected,
  canUndoGame,
  computeSafeMinGridBounds,
  computeUsedLevelBounds,
  createBlankLevel,
  createGameStateFromLevel,
  cropLevelToUsedBounds,
  decodeBase64ToUtf8,
  decodeLevel,
  encodeLevel,
  encodeUtf8ToBase64,
  findHunterDetectionPath,
  getAvailableCrateMoves,
  getCampaignStageAccess,
  getCampaignUnlockSummary,
  getEdgeState,
  getMonsterKind,
  getRemainingUndos,
  getValidHackTargets,
  getValidPortalTargets,
  getVisibleCampaignStages,
  getVisibleHunterTrail,
  isCampaignStageUnlocked,
  isChannelActive,
  isExitChannelSatisfied,
  isExitServerEmerged,
  isUndoLimitExhausted,
  makeEdgeKey,
  movePlayer,
  normalizeLevelWithExpansionMargin,
  placePortal,
  pullCrate,
  pushCrate,
  removeEntitiesAt,
  resizeLevelGrid,
  resizeLevelGridSafe,
  resolveTargetCampaignStage,
  samePos,
  sanitizeLevelData,
  setLevelMaxUndos,
  setLevelUnlimitedUndos,
  stepInvisibilityActivation,
  toggleSpool,
  undoGame,
  useHackRemote,
  validateLevelForPlay,
} from '../src/core';
import {
  CampaignStageId,
  EdgeKey,
  GameAction,
  GameState,
  GameStepEvent,
  GridPos,
  LevelData,
} from '../src/types/game';
import { TRANSLATIONS } from '../src/i18n/translations';
import { formatActions, replay, solveLevel, stateKey } from './levelSolver';

export interface LevelAblation {
  readonly name: string;
  readonly patch: (level: LevelData) => LevelData;
  /** Персональный лимит узлов BFS для тяжёлых отрицательных абляций. */
  readonly maxNodes?: number;
  /**
   * Для отрицательных абляций с активной `Tunnel Gun` на большом графе:
   * допускает остановку по лимиту узлов при условии `solvable === false`.
   */
  readonly allowBoundedUnsolved?: boolean;
}

/** Проверка ошибочной последовательности действий, ведущей к поражению или необратимому софтлоку. */
export interface SoftlockTrapCheck {
  readonly name: string;
  readonly actions: readonly GameAction[];
  readonly maxNodes?: number;
}

const M_LEFT: GameAction = { type: 'MOVE', direction: 'UP_LEFT' };
const M_RIGHT: GameAction = { type: 'MOVE', direction: 'DOWN_RIGHT' };
const M_UP: GameAction = { type: 'MOVE', direction: 'UP_RIGHT' };
const M_DOWN: GameAction = { type: 'MOVE', direction: 'DOWN_LEFT' };
const P_LEFT: GameAction = { type: 'PUSH_CRATE', direction: 'UP_LEFT' };
const P_RIGHT: GameAction = { type: 'PUSH_CRATE', direction: 'DOWN_RIGHT' };
const P_UP: GameAction = { type: 'PUSH_CRATE', direction: 'UP_RIGHT' };
const M_SPOOL: GameAction = { type: 'TOGGLE_SPOOL' };

interface StageExpectation {
  readonly ablations?: readonly LevelAblation[];
  readonly softlockTraps?: readonly SoftlockTrapCheck[];
  readonly maxSolveNodes?: number;
  readonly expectedRepeaters?: number;
  readonly requiredEvents?: readonly GameStepEvent[];
  readonly requiresSpoolDrop?: boolean;
  readonly requiresCableStepOver?: boolean;
  readonly requiresCableJacks?: boolean;
  readonly requiresMinCableJacks?: number;
  readonly requiresMonsterTeleport?: boolean;
  readonly requiresMinHunterSteps?: number;
  readonly requiresSingleConnectedFloor?: boolean;
  readonly naiveRouteMustFail?: boolean;
  readonly bareWithoutCratesMustFail?: boolean;
  readonly bareWithoutMonstersMustCutCable?: boolean;
  readonly expectedCode?: string;
}

const STAGE_EXPECTATIONS: Readonly<Record<CampaignStageId, StageExpectation>> = {
  'campaign-01': {
    ablations: [
      {
        name: 'разрыв мостика перед репитером',
        patch: (lvl) => ({
          ...lvl,
          edges: lvl.edges.filter((e) => e !== '1,2-2,2'),
        }),
      },
    ],
  },
  'campaign-02': {
    naiveRouteMustFail: true,
  },
  'campaign-03': {
    expectedRepeaters: 1,
    naiveRouteMustFail: true,
  },
  'campaign-04': {
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    naiveRouteMustFail: true,
  },
  'campaign-05': {
    expectedRepeaters: 0,
    requiredEvents: ['PUSHED_CRATE'],
    naiveRouteMustFail: true,
    bareWithoutCratesMustFail: true,
  },
  'campaign-06': {
    expectedRepeaters: 0,
    ablations: [
      {
        name: 'без нажимной плиты A (pressurePlates = [])',
        patch: (lvl) => ({ ...lvl, pressurePlates: [] }),
      },
      {
        name: 'без ящика для удержания плиты (crates = [])',
        patch: (lvl) => ({ ...lvl, crates: [] }),
      },
    ],
    requiredEvents: ['PUSHED_CRATE'],
    naiveRouteMustFail: true,
  },
  'campaign-07': {
    expectedRepeaters: 1,
    ablations: [
      {
        name: 'без ящика (crates = [])',
        patch: (lvl) => ({ ...lvl, crates: [] }),
      },
      {
        name: 'без нажимной плиты A (pressurePlates = [])',
        patch: (lvl) => ({ ...lvl, pressurePlates: [] }),
      },
    ],
    softlockTraps: [
      {
        name: 'толкнуть ящик вверх в тупик (3,0)',
        actions: [M_LEFT, P_UP],
      },
    ],
    requiredEvents: ['PUSHED_CRATE'],
  },
  'campaign-08': {
    ablations: [
      {
        name: 'без нажимной плиты B (pressurePlates = [])',
        patch: (lvl) => ({ ...lvl, pressurePlates: [] }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    requiresCableStepOver: true,
    naiveRouteMustFail: true,
  },
  'campaign-09': {
    expectedRepeaters: 0,
    ablations: [
      {
        name: 'без кнопки A (нельзя пройти барьер A и заклинить его кабелем)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter((p) => p.channel !== 'A'),
        }),
      },
      {
        name: 'без кнопки C (нельзя открыть верхний барьер C для ящика)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter((p) => p.channel !== 'C'),
        }),
      },
      {
        name: 'без верхнего ящика (crate@(1,0) удалён)',
        patch: (lvl) => ({
          ...lvl,
          crates: lvl.crates.filter((c) => !(c.pos.x === 1 && c.pos.y === 0)),
        }),
      },
      {
        name: 'без нижнего ящика (crate@(4,2) удалён)',
        patch: (lvl) => ({
          ...lvl,
          crates: lvl.crates.filter((c) => !(c.pos.x === 4 && c.pos.y === 2)),
        }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    requiresCableStepOver: true,
    naiveRouteMustFail: true,
  },
  'campaign-10': {
    expectedRepeaters: 0,
    ablations: [
      {
        name: 'без кнопки A (барьер A к второму ящику закрыт)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter((p) => p.channel !== 'A'),
        }),
      },
      {
        name: 'без кнопки B (выход EXIT и барьер B закрыты)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter((p) => p.channel !== 'B'),
        }),
      },
      {
        name: 'без ящика #1 (crate@(2,1) удалён)',
        patch: (lvl) => ({
          ...lvl,
          crates: lvl.crates.filter((c) => c.pos.y !== 1),
        }),
      },
      {
        name: 'без ящика #2 (crate@(3,2) удалён)',
        patch: (lvl) => ({
          ...lvl,
          crates: lvl.crates.filter((c) => c.pos.y !== 2),
        }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 6)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 6, hardcoreMode: true }),
      },
    ],
    softlockTraps: [
      {
        name: 'толкнуть ящик #1 влево с катушкой (отрезать себе выход)',
        actions: [M_RIGHT, M_DOWN, P_LEFT, P_LEFT],
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    requiresCableStepOver: true,
    naiveRouteMustFail: true,
  },
  'campaign-11': {
    expectedRepeaters: 1,
    ablations: [
      {
        name: 'без ящика на EXIT (crates = [])',
        patch: (lvl) => ({ ...lvl, crates: [] }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 7)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 7, hardcoreMode: true }),
      },
    ],
    softlockTraps: [
      {
        name: 'налегке толкнуть ящик с EXIT вверх на репитер R(1,0)',
        actions: [M_SPOOL, M_UP, P_UP],
      },
      {
        name: 'протянуть кабель влево к (0,1), сбросить катушку и сдвинуть ящик на B',
        actions: [M_UP, M_LEFT, M_UP, M_SPOOL, P_RIGHT],
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'EXIT_LOCKED_REPEATERS', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    naiveRouteMustFail: true,
  },
  'campaign-12': {
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
    ],
    requiredEvents: ['PORTAL_GUN_PICKED', 'PORTAL_PLACED', 'TELEPORTED_PLAYER'],
    requiresCableJacks: true,
  },
  'campaign-13': {
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
    ],
    requiredEvents: ['PUSHED_CRATE', 'PORTAL_GUN_PICKED', 'TELEPORTED_PLAYER'],
    requiresCableJacks: true,
  },
  'campaign-14': {
    ablations: [
      {
        name: 'без Туннельной пушки на связном полу (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
    ],
    requiredEvents: ['PORTAL_GUN_PICKED', 'PORTAL_PLACED', 'TELEPORTED_PLAYER'],
    requiresCableJacks: true,
    requiresSingleConnectedFloor: true,
  },
  'campaign-15': {
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без ящика для телепортации на кнопку (crates = [])',
        patch: (lvl) => ({ ...lvl, crates: [] }),
      },
      {
        name: 'без нажимной плиты A (pressurePlates = [])',
        patch: (lvl) => ({ ...lvl, pressurePlates: [] }),
      },
    ],
    requiredEvents: ['PORTAL_GUN_PICKED', 'PORTAL_PLACED', 'TELEPORTED_CRATE'],
    naiveRouteMustFail: true,
  },
  'campaign-16': {
    expectedRepeaters: 1,
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без ящика на EXIT (crates = [])',
        patch: (lvl) => ({ ...lvl, crates: [] }),
      },
    ],
    softlockTraps: [
      {
        name: 'сдвинуть ящик с EXIT в тупик (2,1) без портала',
        actions: [
          M_SPOOL,
          M_DOWN,
          M_DOWN,
          M_LEFT,
          M_LEFT,
          M_LEFT,
          M_LEFT,
          M_UP,
          P_RIGHT,
        ],
        maxNodes: 200_000,
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'SPOOL_PICKED',
      'TELEPORTED_PLAYER',
      'TELEPORTED_CRATE',
    ],
    requiresSpoolDrop: true,
    requiresCableJacks: true,
  },
  'campaign-17': {
    expectedRepeaters: 0,
    ablations: [
      {
        name: 'без ящика-заслона (crates = [] — неизбежный CABLE_CUT)',
        patch: (lvl) => ({ ...lvl, crates: [] }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    bareWithoutMonstersMustCutCable: true,
  },
  'campaign-18': {
    bareWithoutMonstersMustCutCable: true,
  },
  'campaign-19': {
    requiredEvents: ['SPOOL_DROPPED', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    requiresCableStepOver: true,
    naiveRouteMustFail: true,
  },
  'campaign-20': {
    expectedRepeaters: 0,
    ablations: [
      {
        name: 'без охотника HUNTER (некем зажать кнопку B)',
        patch: (lvl) => ({ ...lvl, monsters: [] }),
      },
      {
        name: 'без ящика на кнопке A (барьер A закрыт со старта)',
        patch: (lvl) => ({ ...lvl, crates: [] }),
      },
      {
        name: 'без кнопки A (нельзя открыть и захлопнуть барьер A)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter((p) => p.channel !== 'A'),
        }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'PUSHED_CRATE', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
    requiresMinHunterSteps: 3,
    naiveRouteMustFail: true,
  },
  'campaign-21': {
    expectedRepeaters: 1,
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без охотника HUNTER (некем зажать кнопку A)',
        patch: (lvl) => ({ ...lvl, monsters: [] }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 4)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 4, hardcoreMode: true }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
    ],
    softlockTraps: [
      {
        name: 'спуститься в коридор охотника с катушкой (обрыв/перехват)',
        actions: [M_LEFT, M_DOWN, M_DOWN, M_LEFT],
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'PORTAL_PLACED',
      'TELEPORTED_PLAYER',
      'SPOOL_PICKED',
    ],
    requiresSpoolDrop: true,
    requiresCableJacks: true,
    requiresMinHunterSteps: 6,
  },
  'campaign-22': {
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 5)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 5, hardcoreMode: true }),
      },
    ],
    requiredEvents: ['PORTAL_GUN_PICKED', 'PORTAL_PLACED', 'TELEPORTED_PLAYER'],
    requiresCableJacks: true,
  },
  'campaign-23': {
    maxSolveNodes: 3_000_000,
    ablations: [
      {
        name: 'без ящика С1 (crate@(1,0) удалён)',
        patch: (lvl) => ({
          ...lvl,
          crates: lvl.crates.filter((c) => !(c.pos.x === 1 && c.pos.y === 0)),
        }),
      },
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без охотника HUNTER С3 (некем зажать остров B)',
        patch: (lvl) => ({
          ...lvl,
          monsters: lvl.monsters.filter((m) => getMonsterKind(m) !== 'HUNTER'),
        }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PUSHED_CRATE',
      'PORTAL_GUN_PICKED',
      'TELEPORTED_PLAYER',
    ],
    requiresSpoolDrop: true,
    requiresCableJacks: true,
    requiresMonsterTeleport: true,
  },
  'campaign-24': {
    maxSolveNodes: 520_000,
    ablations: [
      {
        name: 'без охотника HUNTER С1 (некем зажать кнопку B за шлюзом A)',
        patch: (lvl) => ({ ...lvl, monsters: [] }),
      },
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без ящика С2 (crate@(3,1) удалён — нечем зажать остров C)',
        patch: (lvl) => ({
          ...lvl,
          crates: lvl.crates.filter((c) => !(c.pos.x === 3 && c.pos.y === 1)),
        }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 10)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 10, hardcoreMode: true }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'TELEPORTED_CRATE',
      'TELEPORTED_PLAYER',
      'PUSHED_CRATE',
    ],
    requiresSpoolDrop: true,
    requiresCableJacks: true,
  },
  'campaign-25': {
    maxSolveNodes: 200_000,
    ablations: [
      {
        name: 'без кнопки A в С1 (нельзя пройти через барьер A за Tunnel Gun)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter(
            (p) => !(p.pos.x === 1 && p.pos.y === 1),
          ),
        }),
      },
      {
        name: 'без патрульного бага PATROL С2 (некем зажать остров B)',
        patch: (lvl) => ({
          ...lvl,
          monsters: lvl.monsters.filter((m) => getMonsterKind(m) !== 'PATROL'),
        }),
      },
      {
        name: 'без охотника HUNTER С3 (некем зажать кнопку C за шлюзом A)',
        patch: (lvl) => ({
          ...lvl,
          monsters: lvl.monsters.filter((m) => getMonsterKind(m) !== 'HUNTER'),
        }),
      },
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 7)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 7, hardcoreMode: true }),
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'PORTAL_PLACED',
      'TELEPORTED_PLAYER',
    ],
    requiresSpoolDrop: true,
    requiresMinCableJacks: 4,
    requiresMonsterTeleport: true,
  },
  'campaign-26': {
    maxSolveNodes: 250_000,
    ablations: [
      {
        name: 'без ящика С1 (crate@(1,1) удалён — нельзя открыть барьеры A)',
        patch: (lvl) => ({
          ...lvl,
          crates: lvl.crates.filter((c) => !(c.pos.x === 1 && c.pos.y === 1)),
        }),
      },
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без ящика С2 (crate@(2,2) удалён — нечем зажать остров B)',
        patch: (lvl) => ({
          ...lvl,
          crates: lvl.crates.filter((c) => !(c.pos.x === 2 && c.pos.y === 2)),
        }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 9)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 9, hardcoreMode: true }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PUSHED_CRATE',
      'PORTAL_GUN_PICKED',
      'TELEPORTED_CRATE',
      'TELEPORTED_PLAYER',
    ],
    requiresSpoolDrop: true,
    requiresCableJacks: true,
  },
  'campaign-27': {
    maxSolveNodes: 200_000,
    ablations: [
      {
        name: 'без кнопки A в С1 (нельзя заклинить барьер A кабелем и пройти к R1/G)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter(
            (p) => !(p.pos.x === 1 && p.pos.y === 1),
          ),
        }),
      },
      {
        name: 'без патрульного бага PATROL С2 (некем зажать остров B)',
        patch: (lvl) => ({
          ...lvl,
          monsters: lvl.monsters.filter((m) => getMonsterKind(m) !== 'PATROL'),
        }),
      },
      {
        name: 'без охотника HUNTER С3 (некем зажать кнопку C за шлюзом A)',
        patch: (lvl) => ({
          ...lvl,
          monsters: lvl.monsters.filter((m) => getMonsterKind(m) !== 'HUNTER'),
        }),
      },
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 9)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 9, hardcoreMode: true }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'PORTAL_PLACED',
      'TELEPORTED_PLAYER',
    ],
    requiresSpoolDrop: true,
    requiresCableJacks: true,
    requiresMonsterTeleport: true,
  },
  'campaign-28': {
    maxSolveNodes: 450_000,
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без HUNTER #1 С2 (некем добежать по chaseTrail до B и открыть барьер B)',
        patch: (lvl) => ({
          ...lvl,
          monsters: lvl.monsters.filter(
            (m) => !(m.pos.x === 2 && m.pos.y === 1),
          ),
        }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
      {
        name: 'без HUNTER #2 С3 (некем зажать остров C)',
        patch: (lvl) => ({
          ...lvl,
          monsters: lvl.monsters.filter(
            (m) => !(m.pos.x === 6 && m.pos.y === 1),
          ),
        }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 8)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 8, hardcoreMode: true }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'TELEPORTED_PLAYER',
      'PUSHED_CRATE',
    ],
    requiresSpoolDrop: true,
    requiresMinCableJacks: 4,
    requiresMonsterTeleport: true,
    requiresMinHunterSteps: 5,
  },
  'campaign-29': {
    maxSolveNodes: 200_000,
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 8)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 8, hardcoreMode: true }),
        maxNodes: 300_000,
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'PORTAL_PLACED',
      'TELEPORTED_PLAYER',
      'SPOOL_PICKED',
    ],
    requiresSpoolDrop: true,
    requiresMinCableJacks: 6,
  },
  'campaign-30': {
    maxSolveNodes: 50_000,
    ablations: [
      {
        name: 'без Патруля (некем активировать A и дожать C)',
        patch: (lvl) => ({ ...lvl, monsters: [] }),
      },
      {
        name: 'без кнопки B (Патруль не выйдет к C)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter((p) => p.channel !== 'B'),
        }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 3)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 3, hardcoreMode: true }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
  },
  'campaign-31': {
    maxSolveNodes: 50_000,
    ablations: [
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 13)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 13, hardcoreMode: true }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'ENEMY_ELIMINATED', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
  },
  'campaign-32': {
    maxSolveNodes: 50_000,
    ablations: [
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 11)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 11, hardcoreMode: true }),
      },
    ],
    requiredEvents: ['SPOOL_DROPPED', 'ENEMY_ELIMINATED', 'SPOOL_PICKED'],
    requiresSpoolDrop: true,
  },
  'campaign-33': {
    maxSolveNodes: 150_000,
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без Патруля (некем активировать A и дожать C)',
        patch: (lvl) => ({ ...lvl, monsters: [] }),
      },
      {
        name: 'без кнопки B (Патруль не выйдет к порталу на C)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter((p) => p.channel !== 'B'),
        }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 3)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 3, hardcoreMode: true }),
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'PORTAL_PLACED',
      'TELEPORTED_PLAYER',
      'SPOOL_PICKED',
    ],
    requiresSpoolDrop: true,
    requiresCableJacks: true,
    requiresMonsterTeleport: true,
  },
  'campaign-34': {
    maxSolveNodes: 200_000,
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без Патруля (некем активировать A и дожать C)',
        patch: (lvl) => ({
          ...lvl,
          monsters: lvl.monsters.filter((m) => getMonsterKind(m) !== 'PATROL'),
        }),
      },
      {
        name: 'без кнопки B (Патруль не выйдет к порталу на C)',
        patch: (lvl) => ({
          ...lvl,
          pressurePlates: lvl.pressurePlates.filter((p) => p.channel !== 'B'),
        }),
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 3)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 3, hardcoreMode: true }),
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'PORTAL_PLACED',
      'TELEPORTED_PLAYER',
      'ENEMY_ELIMINATED',
      'SPOOL_PICKED',
    ],
    requiresSpoolDrop: true,
    requiresCableJacks: true,
    requiresMonsterTeleport: true,
  },
  'campaign-35': {
    maxSolveNodes: 200_000,
    ablations: [
      {
        name: 'без Туннельной пушки (portalGunPos = null)',
        patch: (lvl) => ({ ...lvl, portalGunPos: null }),
      },
      {
        name: 'без Охотника (некем зажать изолированную кнопку C)',
        patch: (lvl) => ({ ...lvl, monsters: [] }),
        maxNodes: 200_000,
      },
      {
        name: 'при ужесточении сметы на 1 м (maxCableLength = 3)',
        patch: (lvl) => ({ ...lvl, maxCableLength: 3, hardcoreMode: true }),
        maxNodes: 250_000,
        allowBoundedUnsolved: true,
      },
    ],
    requiredEvents: [
      'SPOOL_DROPPED',
      'PORTAL_GUN_PICKED',
      'PORTAL_PLACED',
      'SPOOL_PICKED',
    ],
    requiresSpoolDrop: true,
    requiresMonsterTeleport: true,
    requiresMinHunterSteps: 3,
  },
};

const DEFAULT_SOLVE_LIMIT = 200_000;
const EXPECTED_CAMPAIGN_COUNT = 35;

function applyStep(state: GameState, action: GameAction): GameState {
  if (action.type === 'MOVE') return movePlayer(state, action.direction);
  if (action.type === 'PUSH_CRATE') return pushCrate(state, action.direction);
  if (action.type === 'PULL_CRATE') return pullCrate(state, action.direction);
  if (action.type === 'TOGGLE_SPOOL') return toggleSpool(state);
  if (action.type === 'PLACE_PORTAL') {
    return placePortal(state, action.color, action.target);
  }
  if (action.type === 'USE_HACK_REMOTE') {
    return useHackRemote(state, action.target);
  }
  if (action.type === 'STEP_INVISIBILITY') {
    return stepInvisibilityActivation(state);
  }
  return state;
}

function collectStepTrace(
  level: LevelData,
  actions: readonly GameAction[],
): {
  readonly events: GameStepEvent[];
  readonly steppedOverOwnCableHandsFree: boolean;
  readonly monsterTeleports: number;
  readonly hunterSteps: number;
} {
  let state = createGameStateFromLevel(level);
  const events: GameStepEvent[] = [];
  let steppedOverOwnCableHandsFree = false;
  let monsterTeleports = 0;
  let hunterSteps = 0;

  for (const action of actions) {
    const next = applyStep(state, action);
    events.push(next.lastEvent);
    if (
      (action.type === 'MOVE' ||
        action.type === 'PUSH_CRATE' ||
        action.type === 'PULL_CRATE') &&
      !next.hasSpool &&
      next.cablePath.some(
        (seg) =>
          samePos(seg.from, next.playerPos) || samePos(seg.to, next.playerPos),
      )
    ) {
      steppedOverOwnCableHandsFree = true;
    }
    for (let m = 0; m < next.monsters.length; m += 1) {
      const pm = state.monsters[m];
      const nm = next.monsters[m];
      if (!pm || !nm) continue;
      const dist =
        Math.abs(nm.pos.x - pm.pos.x) + Math.abs(nm.pos.y - pm.pos.y);
      if (dist > 1) monsterTeleports += 1;
      if (getMonsterKind(nm) === 'HUNTER' && dist === 1) hunterSteps += 1;
    }
    state = next;
  }

  return {
    events,
    steppedOverOwnCableHandsFree,
    monsterTeleports,
    hunterSteps,
  };
}

/** Проверяет, что `encodeLevel -> decodeLevel -> sanitizeLevelData` не потерял ни одного объекта и типов багов. */
function assertLosslessCodecRoundtrip(
  original: LevelData,
  decoded: LevelData,
): string | null {
  const sanitized = sanitizeLevelData(decoded);
  const checks: [string, unknown, unknown][] = [
    ['width', original.width, sanitized.width],
    ['height', original.height, sanitized.height],
    ['tiles.length', original.tiles.length, sanitized.tiles.length],
    ['edges.length', original.edges.length, sanitized.edges.length],
    ['barriers.length', original.barriers.length, sanitized.barriers.length],
    ['walls.length', original.walls.length, sanitized.walls.length],
    ['crates.length', original.crates.length, sanitized.crates.length],
    ['monsters.length', original.monsters.length, sanitized.monsters.length],
    ['repeaters.length', original.repeaters.length, sanitized.repeaters.length],
    ['spoolStands.length', original.spoolStands.length, sanitized.spoolStands.length],
    [
      'pressurePlates.length',
      original.pressurePlates.length,
      sanitized.pressurePlates.length,
    ],
    ['hasPlayerStart', Boolean(original.playerStart), Boolean(sanitized.playerStart)],
    ['hasExitPos', Boolean(original.exitPos), Boolean(sanitized.exitPos)],
    ['hasPortalGun', Boolean(original.portalGunPos), Boolean(sanitized.portalGunPos)],
    ['exitChannel', original.exitChannel, sanitized.exitChannel],
    ['maxCableLength', original.maxCableLength, sanitized.maxCableLength],
    ['hardcoreMode', original.hardcoreMode, sanitized.hardcoreMode],
    ['unlimitedUndos', original.unlimitedUndos, sanitized.unlimitedUndos],
    ['maxUndos', original.maxUndos, sanitized.maxUndos],
  ];
  for (const [label, a, b] of checks) {
    if (a !== b) {
      return `потеря данных при encode/decode/sanitize в поле ${label}: было ${String(a)}, стало ${String(b)}`;
    }
  }
  for (let i = 0; i < original.monsters.length; i += 1) {
    const om = original.monsters[i];
    const dm = sanitized.monsters[i];
    if (getMonsterKind(om) !== getMonsterKind(dm) || om.dir !== dm.dir) {
      return `потеря типа/направления монстра #${i} при encode/decode/sanitize`;
    }
  }
  return null;
}

/** Кратчайший геометрический маршрут `S -> все репитеры -> E` по плиткам без учёта кабеля и ящиков. */
function findNaiveGeometricRoute(level: LevelData): GameAction[] | null {
  const cropped = cropLevelToUsedBounds(level);
  const start = cropped.playerStart;
  const exit = cropped.exitPos;
  if (!start || !exit) return null;

  const tileSet = new Set(cropped.tiles.map((t) => `${t.x},${t.y}`));
  const wallSet = new Set(cropped.walls.map((t) => `${t.x},${t.y}`));
  const edgeSet = new Set(cropped.edges);
  const reps = cropped.repeaters;
  const fullMask = (1 << reps.length) - 1;

  const dirs: { action: GameAction; dx: number; dy: number }[] = [
    { action: { type: 'MOVE', direction: 'UP_LEFT' }, dx: -1, dy: 0 },
    { action: { type: 'MOVE', direction: 'UP_RIGHT' }, dx: 0, dy: -1 },
    { action: { type: 'MOVE', direction: 'DOWN_RIGHT' }, dx: 1, dy: 0 },
    { action: { type: 'MOVE', direction: 'DOWN_LEFT' }, dx: 0, dy: 1 },
  ];

  const maskAt = (x: number, y: number, mask: number): number => {
    const idx = reps.findIndex((r) => r.x === x && r.y === y);
    return idx >= 0 ? mask | (1 << idx) : mask;
  };

  const startMask = maskAt(start.x, start.y, 0);
  const queue: { x: number; y: number; m: number; path: GameAction[] }[] = [
    { x: start.x, y: start.y, m: startMask, path: [] },
  ];
  const seen = new Set<string>([`${start.x},${start.y},${startMask}`]);

  for (let h = 0; h < queue.length; h += 1) {
    const cur = queue[h];
    if (cur.x === exit.x && cur.y === exit.y && cur.m === fullMask) {
      return cur.path;
    }
    for (const { action, dx, dy } of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const cellKey = `${nx},${ny}`;
      if (!tileSet.has(cellKey) || wallSet.has(cellKey)) continue;
      const ek =
        cur.x < nx || (cur.x === nx && cur.y <= ny)
          ? `${cur.x},${cur.y}-${nx},${ny}`
          : `${nx},${ny}-${cur.x},${cur.y}`;
      if (!edgeSet.has(ek)) continue;
      const nm = maskAt(nx, ny, cur.m);
      const visitKey = `${nx},${ny},${nm}`;
      if (seen.has(visitKey)) continue;
      seen.add(visitKey);
      queue.push({ x: nx, y: ny, m: nm, path: [...cur.path, action] });
    }
  }

  return null;
}

/** Проверяет все инварианты победы и полный откат `undoGame` после `replay`. */
function verifyReplayAndUndo(
  level: LevelData,
  actions: readonly GameAction[],
): string | null {
  const initial = createGameStateFromLevel(level);
  const initialKey = stateKey(initial);
  const finalState = replay(level, actions);

  if (finalState.status !== 'VICTORY') {
    return `итоговый статус ${finalState.status}, ожидался VICTORY`;
  }
  if (!samePos(finalState.playerPos, finalState.exitPos)) {
    return 'игрок не находится на клетке EXIT';
  }
  if (!finalState.hasSpool || finalState.spoolPos !== null) {
    return 'катушка не находится в руках у игрока на финише';
  }
  if (!areAllRepeatersConnected(finalState.repeaters)) {
    return 'не все репитеры подключены на финише';
  }
  if (
    !isExitChannelSatisfied(
      finalState.exitChannel,
      finalState.pressurePlates,
      finalState.playerPos,
      finalState.crates,
      finalState.monsters,
    )
  ) {
    return 'сигнальный канал выхода EXIT не удовлетворён';
  }
  if (
    finalState.hardcoreMode &&
    finalState.maxCableLength !== null &&
    finalState.cableLength > finalState.maxCableLength
  ) {
    return `превышена смета кабеля (${finalState.cableLength} > ${finalState.maxCableLength})`;
  }

  // 1) Проверка реального лимита отмен раунда (если на уровне задан конечный `maxUndos`).
  //    В turn-anchored Undo каждый заряд `maxUndos` списывается за откат хода-движения (`turnCount`),
  //    а побочные действия с катушкой/порталами не создают отдельных списаний.
  if (!level.unlimitedUndos) {
    let limitedState = finalState;
    const expectedAllowed = Math.min(level.maxUndos, finalState.turnCount);
    for (let i = 0; i < expectedAllowed; i += 1) {
      if (!canUndoGame(limitedState)) {
        return `лимит Undo заблокировался раньше времени на шаге ${i}/${expectedAllowed}`;
      }
      const nextUndone = undoGame(limitedState);
      if (nextUndone === limitedState || nextUndone.undosUsed !== i + 1) {
        return `undoGame не увеличил счётчик undosUsed на шаге ${i + 1}`;
      }
      limitedState = nextUndone;
    }
    if (finalState.turnCount > level.maxUndos) {
      if (
        getRemainingUndos(limitedState) !== 0 ||
        !isUndoLimitExhausted(limitedState) ||
        canUndoGame(limitedState) ||
        undoGame(limitedState) !== limitedState
      ) {
        return `undoGame не заблокировался после исчерпания лимита maxUndos=${level.maxUndos}`;
      }
    }
  }

  // 2) Проверка полной изоляции снимков `history` по всей длине победного решения.
  //    Так как до первого `MOVE` стек `history` пуст (сброс катушки на старте не создаёт шаг Undo),
  //    полный откат всех движений возвращает состояние перед первым `MOVE`.
  const unlimitedFinal = level.unlimitedUndos
    ? finalState
    : replay({ ...level, unlimitedUndos: true }, actions);
  const firstMoveIdx = actions.findIndex(
    (a) =>
      a.type === 'MOVE' ||
      a.type === 'PUSH_CRATE' ||
      a.type === 'PULL_CRATE',
  );
  const expectedRollbackKey =
    firstMoveIdx > 0
      ? stateKey(replay(level, actions.slice(0, firstMoveIdx)))
      : initialKey;
  let rolledBack = unlimitedFinal;
  const totalAnchors = unlimitedFinal.history.length;
  if (totalAnchors !== unlimitedFinal.turnCount) {
    return `ожидалось history.length=${unlimitedFinal.turnCount} по числу MOVE, получено ${totalAnchors}`;
  }
  for (let i = 0; i < totalAnchors; i += 1) {
    rolledBack = undoGame(rolledBack);
  }
  if (
    rolledBack.history.length !== 0 ||
    stateKey(rolledBack) !== expectedRollbackKey
  ) {
    return 'полный откат undoGame не восстановил состояние перед первым движением раунда';
  }
  if (rolledBack.undosUsed !== unlimitedFinal.turnCount) {
    return `ожидалось списание undosUsed=${unlimitedFinal.turnCount} по числу MOVE, получено ${rolledBack.undosUsed}`;
  }

  return null;
}

export function verifyCampaignStage(
  stage: CampaignLevelEntry,
  expectedIndex: number,
): boolean {
  let okAll = true;
  const fail = (msg: string): void => {
    okAll = false;
    console.log(`   ✗ ${msg}`);
  };
  const ok = (msg: string): void => console.log(`   ✓ ${msg}`);

  const expectedOrder = expectedIndex + 1;
  const padNum = String(expectedOrder).padStart(2, '0');
  const expectedId = `campaign-${padNum}`;
  const titleRu = TRANSLATIONS.ru.campaignModal.stageTitles[stage.id];
  const titleEn = TRANSLATIONS.en.campaignModal.stageTitles[stage.id];

  console.log(`\n=== Этап ${stage.order} (${stage.id}) · ${titleRu} / ${titleEn} ===`);

  if (stage.id !== expectedId || stage.order !== expectedOrder) {
    fail(`нарушена нумерация этапа: id="${stage.id}" (ожидался "${expectedId}"), order=${stage.order}`);
  }
  if (!titleRu.startsWith(`${padNum} · `) || !titleEn.startsWith(`${padNum} · `)) {
    fail(`заголовки RU/EN должны начинаться с "${padNum} · "`);
  }

  const expectation = STAGE_EXPECTATIONS[stage.id] ?? {};
  const code = encodeLevel(stage.data, titleEn);

  if (expectation.expectedCode && code !== expectation.expectedCode) {
    fail('сгенерированный код CABLIVERY:... не совпал с эталонным компактным кодом 3×3');
  } else if (expectation.expectedCode) {
    ok('код CABLIVERY:... точно совпадает с эталонным компактным уровнем 3×3');
  }

  let decoded: LevelData;
  try {
    const res = decodeLevel(code);
    decoded = res.data;
    ok(`decodeLevel без ошибок (title="${res.title ?? ''}")`);
  } catch (err) {
    fail(`decodeLevel выбросил ошибку: ${String(err)}`);
    return false;
  }

  const roundtripErr = assertLosslessCodecRoundtrip(stage.data, decoded);
  if (roundtripErr) fail(roundtripErr);
  else ok('encodeLevel -> decodeLevel сохранил все объекты без потерь');

  const playValid = validateLevelForPlay(decoded);
  if (!playValid.valid) {
    fail(`validateLevelForPlay: ${playValid.reason ?? playValid.reasonCode}`);
    return false;
  }
  ok('validateLevelForPlay: уровень валиден');

  if (
    expectation.expectedRepeaters !== undefined &&
    decoded.repeaters.length !== expectation.expectedRepeaters
  ) {
    fail(
      `ожидалось ${expectation.expectedRepeaters} репитеров, фактически ${decoded.repeaters.length}`,
    );
  }

  const initState = createGameStateFromLevel(decoded);
  const solveLimit = expectation.maxSolveNodes ?? DEFAULT_SOLVE_LIMIT;
  const res = solveLevel(decoded, {
    maxNodes: solveLimit,
    fullExplore: false,
  });

  if (res.truncated) fail(`решатель упёрся в лимит ${solveLimit} узлов`);
  if (!res.solvable) {
    fail('решатель не нашёл победного пути');
    return false;
  }

  const finalReplay = replay(decoded, res.actions);
  const replayErr = verifyReplayAndUndo(decoded, res.actions);
  const undoInfo = decoded.unlimitedUndos
    ? 'Undo: ∞'
    : `Undo: ${decoded.maxUndos}`;
  if (replayErr) fail(replayErr);
  else {
    ok(
      `replay -> VICTORY за ${res.actions.length} действий (кратчайших: ${res.shortestSolutions}, кабель: ${finalReplay.cableLength} м${finalReplay.hardcoreMode ? `/${finalReplay.maxCableLength} м` : ''}, муфт: ${finalReplay.cableJacks.length}, ${undoInfo}) + undoGame OK`,
    );
  }

  const minJacks =
    expectation.requiresMinCableJacks ??
    (expectation.requiresCableJacks ? 2 : 0);
  if (minJacks > 0 && finalReplay.cableJacks.length < minJacks) {
    fail(
      `ожидалось не менее ${minJacks} муфт cableJacks, фактически ${finalReplay.cableJacks.length}`,
    );
  }

  if (expectation.requiresSingleConnectedFloor) {
    const edgeSet = new Set(decoded.edges);
    const keyOf = (x: number, y: number) => `${x},${y}`;
    const visited = new Set<string>();
    if (decoded.tiles.length > 0) {
      const q = [decoded.tiles[0]];
      visited.add(keyOf(q[0].x, q[0].y));
      while (q.length > 0) {
        const cur = q.pop()!;
        for (const nb of decoded.tiles) {
          const nk = keyOf(nb.x, nb.y);
          if (visited.has(nk)) continue;
          const ek =
            cur.x < nb.x || (cur.x === nb.x && cur.y <= nb.y)
              ? `${cur.x},${cur.y}-${nb.x},${nb.y}`
              : `${nb.x},${nb.y}-${cur.x},${cur.y}`;
          if (edgeSet.has(ek)) {
            visited.add(nk);
            q.push(nb);
          }
        }
      }
    }
    if (visited.size !== decoded.tiles.length) {
      fail(`ожидался единый связный пол, но связно ${visited.size}/${decoded.tiles.length}`);
    } else {
      ok(`единый связный пол без пропастей (${visited.size} плиток)`);
    }
  }

  const trace = collectStepTrace(decoded, res.actions);
  for (const required of expectation.requiredEvents ?? []) {
    if (!trace.events.includes(required)) {
      fail(`в решении отсутствует обязательное событие ${required}`);
    }
  }
  if (expectation.requiresSpoolDrop) {
    const toggleCount = res.actions.filter((a) => a.type === 'TOGGLE_SPOOL').length;
    if (toggleCount < 2) {
      fail('свободный сброс и подбор катушки не задействованы');
    } else if (
      expectation.requiresCableStepOver &&
      !trace.steppedOverOwnCableHandsFree
    ) {
      fail('перешагивание собственного кабеля налегке не задействовано');
    } else {
      ok(
        expectation.requiresCableStepOver
          ? 'свободный сброс катушки и проход налегке поверх кабеля задействованы'
          : 'свободный сброс и подбор катушки задействованы',
      );
    }
  }

  if (expectation.requiresMonsterTeleport) {
    if (trace.monsterTeleports < 1) {
      fail('в решении отсутствует обязательная телепортация монстра-бага');
    } else {
      ok(`телепортация бага задействована (${trace.monsterTeleports}×)`);
    }
  }
  if (expectation.requiresMinHunterSteps !== undefined) {
    if (trace.hunterSteps < expectation.requiresMinHunterSteps) {
      fail(
        `ожидалось не менее ${expectation.requiresMinHunterSteps} живых шагов погони HUNTER, фактически ${trace.hunterSteps}`,
      );
    } else {
      ok(`живая погоня HUNTER задействована (${trace.hunterSteps} шагов по следу chaseTrail)`);
    }
  }

  for (const ab of expectation.ablations ?? []) {
    const abLimit = ab.maxNodes ?? DEFAULT_SOLVE_LIMIT;
    const ablated = solveLevel(ab.patch(decoded), { maxNodes: abLimit });
    if (ablated.solvable) {
      fail(`абляция «${ab.name}»: уровень проходится в обход механики`);
    } else if (ablated.truncated && !ab.allowBoundedUnsolved) {
      fail(`абляция «${ab.name}»: превышен лимит узлов (${abLimit})`);
    } else {
      ok(
        `абляция «${ab.name}»: обход невозможен (solvable=false${ablated.truncated ? `, проверено ${ablated.explored} узлов` : ''})`,
      );
    }
  }

  for (const trap of expectation.softlockTraps ?? []) {
    let afterTrap = createGameStateFromLevel(decoded);
    for (const action of trap.actions) {
      afterTrap = applyStep(afterTrap, action);
    }
    if (afterTrap.status === 'DEFEAT') {
      ok(`ловушка «${trap.name}»: немедленный DEFEAT`);
      continue;
    }
    if (afterTrap.status === 'VICTORY') {
      fail(`ловушка «${trap.name}»: неожиданно привела к VICTORY`);
      continue;
    }
    // BFS из состояния после ошибки: подтверждаем реальный софтлок без отката Undo.
    const trapLimit = trap.maxNodes ?? 80_000;
    const queue: GameState[] = [afterTrap];
    const visited = new Set<string>([stateKey(afterTrap)]);
    let solvableFromTrap = false;
    let trapTruncated = false;
    for (let head = 0; head < queue.length; head += 1) {
      if (visited.size >= trapLimit) {
        trapTruncated = true;
        break;
      }
      const cur = queue[head];
      if (cur.status !== 'PLAYING') continue;
      for (const dir of ALL_DIRECTIONS) {
        const nx = movePlayer(cur, dir);
        if (nx === cur) continue;
        if (nx.status === 'VICTORY') {
          solvableFromTrap = true;
          break;
        }
        if (nx.status !== 'PLAYING') continue;
        const k = stateKey(nx);
        if (!visited.has(k)) {
          visited.add(k);
          queue.push(nx);
        }
      }
      if (solvableFromTrap) break;
      const sp = toggleSpool(cur);
      if (sp !== cur && sp.status === 'PLAYING') {
        const k = stateKey(sp);
        if (!visited.has(k)) {
          visited.add(k);
          queue.push(sp);
        }
      }
      if (cur.hasPortalGun) {
        for (const color of ['ORANGE', 'BLUE'] as const) {
          for (const target of getValidPortalTargets(cur, color)) {
            const np = placePortal(cur, color, target);
            if (np === cur || np.status !== 'PLAYING') continue;
            const k = stateKey(np);
            if (!visited.has(k)) {
              visited.add(k);
              queue.push(np);
            }
          }
        }
      }
    }
    if (solvableFromTrap) {
      fail(`ловушка «${trap.name}»: уровень остался разрешим после ошибки`);
    } else if (trapTruncated) {
      fail(`ловушка «${trap.name}»: превышен лимит узлов (${trapLimit})`);
    } else {
      ok(
        `ловушка «${trap.name}»: подтверждён софтлок без Undo (explored=${visited.size})`,
      );
    }
  }

  if (expectation.naiveRouteMustFail) {
    const naive = findNaiveGeometricRoute(decoded);
    if (!naive) {
      fail('геометрический маршрут не найден');
    } else {
      let st = createGameStateFromLevel(decoded);
      for (const a of naive) {
        const nx = applyStep(st, a);
        if (nx === st) break;
        st = nx;
      }
      if (st.status === 'VICTORY') {
        fail(`жадный маршрут «в лоб» (${naive.length} шагов) приводит к победе`);
      } else {
        ok(`жадный маршрут «в лоб» (${naive.length} шагов) блокируется (${st.status})`);
      }
    }
  }

  if (expectation.bareWithoutCratesMustFail) {
    const bare = solveLevel({ ...decoded, crates: [] }, { maxNodes: DEFAULT_SOLVE_LIMIT });
    if (!bare.solvable) {
      fail('без ящиков уровень неожиданно неразрешим');
    } else {
      let st = createGameStateFromLevel(decoded);
      for (const a of bare.actions) {
        const nx = applyStep(st, a);
        if (nx === st) break;
        st = nx;
      }
      if (st.status === 'VICTORY') {
        fail('кратчайший путь без учёта ящика побеждает и с ящиком');
      } else {
        ok(`прямой маршрут без обхода ящика (${bare.actions.length} шагов) блокируется (${st.status})`);
      }
    }
  }

  if (expectation.bareWithoutMonstersMustCutCable) {
    const bare = solveLevel({ ...decoded, monsters: [] }, { maxNodes: DEFAULT_SOLVE_LIMIT });
    if (!bare.solvable) {
      fail('без бага уровень неожиданно неразрешим');
    } else {
      let st = createGameStateFromLevel(decoded);
      for (const a of bare.actions) {
        const nx = applyStep(st, a);
        if (nx === st) break;
        st = nx;
      }
      if (st.status !== 'DEFEAT' || st.defeatReason !== 'CABLE_CUT') {
        fail(`ожидался DEFEAT/CABLE_CUT на прямом маршруте, получено ${st.status}/${st.defeatReason ?? '-'}`);
      } else {
        ok(`прямой маршрут без расчёта ходов (${bare.actions.length} шагов) ведёт к DEFEAT/CABLE_CUT`);
      }
    }
  }

  console.log(`   Игровая сетка: ${initState.width}×${initState.height} (плиток: ${initState.tiles.length}, explored=${res.explored})`);
  console.log(`   Ходы: ${formatActions(res.actions)}`);
  return okAll;
}

export function verifyRawCodecString(rawCode: string, label = 'CLI'): boolean {
  console.log(`\n=== Проверка кода (${label}) ===`);
  const decoded = decodeLevel(rawCode);
  const valid = validateLevelForPlay(decoded.data);
  if (!valid.valid) {
    console.log(`   ✗ validateLevelForPlay: ${valid.reason}`);
    return false;
  }
  const initState = createGameStateFromLevel(decoded.data);
  const res = solveLevel(decoded.data, { maxNodes: DEFAULT_SOLVE_LIMIT });
  if (!res.solvable) {
    console.log(`   ✗ Неразрешим (explored=${res.explored}, truncated=${res.truncated})`);
    return false;
  }
  const err = verifyReplayAndUndo(decoded.data, res.actions);
  if (err) {
    console.log(`   ✗ ${err}`);
    return false;
  }
  console.log(
    `   ✓ "${decoded.title ?? label}" (${initState.width}×${initState.height}): VICTORY за ${res.actions.length} действий (explored=${res.explored}, кратчайших=${res.shortestSolutions})`,
  );
  console.log(`   Ходы: ${formatActions(res.actions)}`);
  return true;
}

/**
 * Создаёт компактный прямоугольный уровень со сплошной сеткой мостиков для
 * детерминированных unit-проверок ядра (`turnEngine` / `rules` / `undoGame`).
 */
function buildRectTestLevel(
  width: number,
  height: number,
  overrides: Partial<LevelData> = {},
): LevelData {
  const tiles: GridPos[] = [];
  const edges: EdgeKey[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      tiles.push({ x, y });
      if (x + 1 < width) {
        edges.push(makeEdgeKey({ x, y }, { x: x + 1, y }));
      }
      if (y + 1 < height) {
        edges.push(makeEdgeKey({ x, y }, { x, y: y + 1 }));
      }
    }
  }

  return {
    width,
    height,
    tiles,
    edges,
    barriers: [],
    playerStart: { x: 0, y: 0 },
    exitPos: { x: width - 1, y: height - 1 },
    exitChannel: null,
    portalGunPos: null,
    crates: [],
    walls: [],
    monsters: [],
    repeaters: [],
    spoolStands: [],
    pressurePlates: [],
    maxCableLength: null,
    hardcoreMode: false,
    unlimitedUndos: true,
    maxUndos: DEFAULT_MAX_UNDOS,
    ...overrides,
  };
}

/**
 * Модульные проверки новых и критических инвариантов движка:
 *  - закрытие непарного портала при заходе игрока (с катушкой/без), ящика или бага;
 *  - сохранность поведения парных порталов (игрок + муфты, ящик, баг);
 *  - траектория багов (разворот на 180°, перекусывание наземного кабеля и муфт, перехват игрока);
 *  - полный детерминированный откат всех сценариев через `undoGame`.
 */
export function verifyEngineMechanicsAndUndo(): boolean {
  console.log('\n=== Модульная проверка ядра: непарные порталы, баги и Undo ===');
  let okAll = true;
  const check = (cond: boolean, label: string, detail?: string) => {
    if (cond) {
      console.log(`   ✓ ${label}`);
    } else {
      console.log(`   ✗ ${label}${detail ? ` (${detail})` : ''}`);
      okAll = false;
    }
  };

  // 1. Непарный портал (оранжевый и синий) + шаг игрока с катушкой (укладка кабеля) + Undo
  {
    const lvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
    });
    for (const color of ['ORANGE', 'BLUE'] as const) {
      let st = createGameStateFromLevel(lvl);
      st = placePortal(st, color, { x: 1, y: 0 });
      const placedKey = stateKey(st);
      const afterMove = movePlayer(st, 'DOWN_RIGHT');
      const undone = undoGame(afterMove);

      check(
        samePos(afterMove.playerPos, { x: 1, y: 0 }) &&
        afterMove.cableLength === 1 &&
        afterMove.cablePath.length === 1 &&
        afterMove.portals.orange === null &&
        afterMove.portals.blue === null &&
        stateKey(undone) === placedKey,
        `непарный ${color}-портал закрывается при шаге игрока с катушкой и откатывается через Undo`,
      );
    }
  }

  // 2. Непарный портал + шаг игрока без катушки (налегке) + Undo
  {
    const lvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      spoolStands: [{ x: 0, y: 0 }],
      exitPos: { x: 3, y: 1 },
    });
    let st = createGameStateFromLevel(lvl);
    st = toggleSpool(st);
    st = placePortal(st, 'BLUE', { x: 1, y: 0 });
    const placedKey = stateKey(st);
    const afterMove = movePlayer(st, 'DOWN_RIGHT');
    const undone = undoGame(afterMove);

    check(
      !afterMove.hasSpool &&
      samePos(afterMove.playerPos, { x: 1, y: 0 }) &&
      afterMove.cableLength === 0 &&
      afterMove.portals.orange === null &&
      afterMove.portals.blue === null &&
      stateKey(undone) === placedKey,
      'непарный портал закрывается при шаге игрока без катушки и откатывается через Undo',
    );
  }

  // 3. Непарный портал + толкание деревянного ящика на клетку портала + Undo
  {
    const lvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 2, y: 0 },
      portalGunPos: { x: 2, y: 0 },
      spoolStands: [{ x: 2, y: 0 }],
      crates: [{ id: 'c1', pos: { x: 1, y: 1 } }],
      exitPos: { x: 3, y: 2 },
    });
    let st = createGameStateFromLevel(lvl);
    st = toggleSpool(st);
    st = placePortal(st, 'ORANGE', { x: 2, y: 1 });
    st = movePlayer(st, 'UP_LEFT');
    st = movePlayer(st, 'UP_LEFT');
    st = movePlayer(st, 'DOWN_LEFT');
    const beforePushKey = stateKey(st);
    const afterPush = pushCrate(st, 'DOWN_RIGHT');
    const undone = undoGame(afterPush);

    check(
      afterPush.lastEvent === 'PUSHED_CRATE' &&
      samePos(afterPush.crates[0].pos, { x: 2, y: 1 }) &&
      afterPush.portals.orange === null &&
      afterPush.portals.blue === null &&
      stateKey(undone) === beforePushKey,
      'непарный портал закрывается при сдвиге ящика на его клетку и откатывается через Undo',
    );
  }

  // 4. Непарный портал + заход патрулирующего монстра-бага + Undo
  {
    const lvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 0, y: 1 },
      portalGunPos: { x: 0, y: 1 },
      monsters: [{ id: 'm1', pos: { x: 2, y: 2 }, dir: 'UP_RIGHT' }],
      exitPos: { x: 3, y: 2 },
    });
    let st = createGameStateFromLevel(lvl);
    st = placePortal(st, 'ORANGE', { x: 2, y: 1 });
    const beforeBugStepKey = stateKey(st);
    const afterStep = movePlayer(st, 'UP_RIGHT');
    const undone = undoGame(afterStep);

    check(
      afterStep.status === 'PLAYING' &&
      samePos(afterStep.monsters[0].pos, { x: 2, y: 1 }) &&
      afterStep.monsters[0].dir === 'UP_RIGHT' &&
      afterStep.portals.orange === null &&
      afterStep.portals.blue === null &&
      stateKey(undone) === beforeBugStepKey,
      'непарный портал закрывается при заходе монстра-бага и откатывается через Undo',
    );
  }

  // 5. Парные порталы (игрок с катушкой + муфты, ящик, монстр-баг) + Undo
  {
    // 5a. Игрок с катушкой: телепортация + 2 муфты + 2 м кабеля
    const playerLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
    });
    let st = createGameStateFromLevel(playerLvl);
    st = placePortal(st, 'ORANGE', { x: 1, y: 0 });
    st = placePortal(st, 'BLUE', { x: 3, y: 0 });
    const beforeJumpKey = stateKey(st);
    const afterJump = movePlayer(st, 'DOWN_RIGHT');
    const undoneJump = undoGame(afterJump);

    check(
      afterJump.lastEvent === 'TELEPORTED_PLAYER' &&
      samePos(afterJump.playerPos, { x: 3, y: 0 }) &&
      afterJump.cableLength === 2 &&
      afterJump.cableJacks.length === 2 &&
      afterJump.portals.orange === null &&
      afterJump.portals.blue === null &&
      stateKey(undoneJump) === beforeJumpKey,
      'парные порталы телепортируют игрока с катушкой (+1 м, муфты) и откатываются через Undo',
    );

    // 5b. Ящик через парные порталы
    const crateLvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 2, y: 0 },
      portalGunPos: { x: 2, y: 0 },
      spoolStands: [{ x: 2, y: 0 }],
      crates: [{ id: 'c1', pos: { x: 1, y: 1 } }],
      exitPos: { x: 3, y: 2 },
    });
    let cSt = createGameStateFromLevel(crateLvl);
    cSt = toggleSpool(cSt);
    cSt = placePortal(cSt, 'ORANGE', { x: 2, y: 1 });
    cSt = placePortal(cSt, 'BLUE', { x: 3, y: 0 });
    cSt = movePlayer(cSt, 'UP_LEFT');
    cSt = movePlayer(cSt, 'UP_LEFT');
    cSt = movePlayer(cSt, 'DOWN_LEFT');
    const beforeCrateJumpKey = stateKey(cSt);
    const afterCrateJump = pushCrate(cSt, 'DOWN_RIGHT');
    const undoneCrateJump = undoGame(afterCrateJump);

    check(
      afterCrateJump.lastEvent === 'TELEPORTED_CRATE' &&
      samePos(afterCrateJump.crates[0].pos, { x: 3, y: 0 }) &&
      afterCrateJump.portals.orange === null &&
      afterCrateJump.portals.blue === null &&
      stateKey(undoneCrateJump) === beforeCrateJumpKey,
      'парные порталы телепортируют ящик и откатываются через Undo',
    );

    // 5c. Монстр-баг через парные порталы
    const bugLvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 0, y: 1 },
      portalGunPos: { x: 0, y: 1 },
      monsters: [{ id: 'm1', pos: { x: 2, y: 2 }, dir: 'UP_RIGHT' }],
      exitPos: { x: 3, y: 2 },
    });
    let bSt = createGameStateFromLevel(bugLvl);
    bSt = placePortal(bSt, 'ORANGE', { x: 2, y: 1 });
    bSt = placePortal(bSt, 'BLUE', { x: 0, y: 0 });
    const beforeBugJumpKey = stateKey(bSt);
    const afterBugJump = movePlayer(bSt, 'DOWN_LEFT');
    const undoneBugJump = undoGame(afterBugJump);

    check(
      afterBugJump.status === 'PLAYING' &&
      samePos(afterBugJump.monsters[0].pos, { x: 0, y: 0 }) &&
      afterBugJump.portals.orange === null &&
      afterBugJump.portals.blue === null &&
      stateKey(undoneBugJump) === beforeBugJumpKey,
      'парные порталы телепортируют монстра-бага и откатываются через Undo',
    );
  }

  // 6. Траектория багов: разворот на 180°, перекусывание кабеля и муфт, MONSTER_CAUGHT + Undo
  {
    // 6a. Мгновенный разворот PATROL на 180° при встрече со стеной/границей без пропуска хода + Undo
    const bounceLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 0 },
      walls: [{ x: 2, y: 1 }],
      monsters: [{ id: 'm1', pos: { x: 1, y: 1 }, dir: 'DOWN_RIGHT' }],
    });
    const b0 = createGameStateFromLevel(bounceLvl);
    // Ход 1: m1@(1,1) упирается в стену (2,1) -> в тот же ход разворачивается и шагает на (0,1), а у края (-1,1) сразу разворачивается на DOWN_RIGHT
    const b1 = movePlayer(b0, 'DOWN_RIGHT');
    // Ход 2: m1@(0,1) шагает обратно на (1,1) и у стены (2,1) сразу разворачивается на UP_LEFT
    const b2 = movePlayer(b1, 'DOWN_RIGHT');
    // Доп. проверка на коридоре длиной 3: (0,1) -> (1,1) -> (2,1) [мгновенно UP_LEFT] -> (1,1)
    const corridorLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 0 },
      walls: [{ x: 3, y: 1 }],
      monsters: [{ id: 'm-cor', pos: { x: 0, y: 1 }, dir: 'DOWN_RIGHT' }],
    });
    const cCor0 = toggleSpool(createGameStateFromLevel(corridorLvl));
    const cCor1 = movePlayer(cCor0, 'DOWN_RIGHT'); // m-cor -> (1,1) DOWN_RIGHT
    const cCor2 = movePlayer(cCor1, 'DOWN_RIGHT'); // m-cor -> (2,1), стена на (3,1) -> сразу UP_LEFT!
    const cCor3 = movePlayer(cCor2, 'UP_LEFT'); // m-cor -> (1,1) UP_LEFT (без лишнего такта на месте!)
    check(
      b1.status === 'PLAYING' &&
      samePos(b1.monsters[0].pos, { x: 0, y: 1 }) &&
      b1.monsters[0].dir === 'DOWN_RIGHT' &&
      samePos(b2.monsters[0].pos, { x: 1, y: 1 }) &&
      b2.monsters[0].dir === 'UP_LEFT' &&
      stateKey(undoGame(undoGame(b2))) === stateKey(b0) &&
      samePos(cCor1.monsters[0].pos, { x: 1, y: 1 }) &&
      cCor1.monsters[0].dir === 'DOWN_RIGHT' &&
      samePos(cCor2.monsters[0].pos, { x: 2, y: 1 }) &&
      cCor2.monsters[0].dir === 'UP_LEFT' &&
      samePos(cCor3.monsters[0].pos, { x: 1, y: 1 }) &&
      cCor3.monsters[0].dir === 'UP_LEFT' &&
      stateKey(undoGame(undoGame(undoGame(cCor3)))) === stateKey(cCor0),
      'PATROL мгновенно разворачивается на 180° при упирании в преграду/границу без пропуска хода (Undo обратим)',
    );

    // 6b. Перекусывание наземного кабеля -> DEFEAT / CABLE_CUT -> Undo
    const cutLvl = buildRectTestLevel(3, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 0 },
      monsters: [{ id: 'm1', pos: { x: 0, y: 1 }, dir: 'UP_RIGHT' }],
    });
    const c0 = createGameStateFromLevel(cutLvl);
    const c1 = movePlayer(c0, 'DOWN_RIGHT');
    const cUndone = undoGame(c1);
    check(
      c1.status === 'DEFEAT' &&
      c1.defeatReason === 'CABLE_CUT' &&
      cUndone.status === 'PLAYING' &&
      cUndone.defeatReason === null &&
      stateKey(cUndone) === stateKey(c0),
      'баг перекусывает наземный кабель (DEFEAT/CABLE_CUT) с чистым возвратом через Undo',
    );

    // 6c. Перехват игрока -> DEFEAT / MONSTER_CAUGHT -> Undo
    const catchLvl = buildRectTestLevel(3, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 0 },
      monsters: [{ id: 'm1', pos: { x: 1, y: 1 }, dir: 'UP_RIGHT' }],
    });
    const m0 = createGameStateFromLevel(catchLvl);
    const m1 = movePlayer(m0, 'DOWN_RIGHT');
    const mUndone = undoGame(m1);
    check(
      m1.status === 'DEFEAT' &&
      m1.defeatReason === 'MONSTER_CAUGHT' &&
      mUndone.status === 'PLAYING' &&
      mUndone.defeatReason === null &&
      stateKey(mUndone) === stateKey(m0),
      'перехват игрока багом (DEFEAT/MONSTER_CAUGHT) чисто откатывается через Undo',
    );

    // 6d. Перекусывание кабельной муфты (cableJacks) багом -> DEFEAT / CABLE_CUT -> Undo
    const jackCutLvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      exitPos: { x: 3, y: 2 },
      monsters: [{ id: 'm1', pos: { x: 1, y: 2 }, dir: 'UP_RIGHT' }],
    });
    let jSt = createGameStateFromLevel(jackCutLvl);
    jSt = placePortal(jSt, 'ORANGE', { x: 1, y: 0 });
    jSt = placePortal(jSt, 'BLUE', { x: 2, y: 0 });
    jSt = movePlayer(jSt, 'DOWN_RIGHT'); // игрок прыгает на (2,0), муфты на (1,0) и (2,0), баг идёт на (1,1)
    const beforeJackCutKey = stateKey(jSt);
    const afterJackCut = movePlayer(jSt, 'DOWN_RIGHT'); // баг наступает на муфту (1,0)
    const undoneJackCut = undoGame(afterJackCut);
    check(
      jSt.status === 'PLAYING' &&
      afterJackCut.status === 'DEFEAT' &&
      afterJackCut.defeatReason === 'CABLE_CUT' &&
      undoneJackCut.status === 'PLAYING' &&
      undoneJackCut.defeatReason === null &&
      stateKey(undoneJackCut) === beforeJackCutKey,
      'баг перекусывает кабельную муфту (cableJacks -> DEFEAT/CABLE_CUT) с чистым Undo',
    );
  }

  // 7. Свободный сброс катушки без стойки, перешагивание кабеля налегке, совместимость со старыми кодами (ss) + Undo
  {
    const freeDropLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
      spoolStands: [],
    });
    const st0 = createGameStateFromLevel(freeDropLvl);
    const st1 = movePlayer(st0, 'DOWN_RIGHT'); // Ход 1: (0,0) -> (1,0), кабель 1 м
    const dropped = toggleSpool(st1); // побочное действие Хода 1
    const walkedOverCable = movePlayer(dropped, 'UP_LEFT'); // Ход 2: (1,0) -> (0,0) поверх кабеля налегке
    const returned = movePlayer(walkedOverCable, 'DOWN_RIGHT'); // Ход 3: обратно на (1,0)
    const picked = toggleSpool(returned); // побочное действие Хода 3
    // Turn-anchored Undo:
    // 1-я отмена: Ход 3 + подбор катушки -> конец Хода 2 (walkedOverCable)
    // 2-я отмена: Ход 2 -> конец Хода 1 (dropped)
    // 3-я отмена: Ход 1 + сброс катушки -> старт (st0)
    const u1 = undoGame(picked);
    const u2 = undoGame(u1);
    const u3 = undoGame(u2);

    check(
      !dropped.hasSpool &&
      samePos(dropped.spoolPos, { x: 1, y: 0 }) &&
      samePos(walkedOverCable.playerPos, { x: 0, y: 0 }) &&
      walkedOverCable.cableLength === 1 &&
      picked.hasSpool &&
      picked.spoolPos === null &&
      picked.history.length === 3 &&
      stateKey(u1) === stateKey(walkedOverCable) &&
      stateKey(u2) === stateKey(dropped) &&
      stateKey(u3) === stateKey(st0),
      'катушка свободно сбрасывается и подбирается на обычной плитке без стойки (turn-anchored Undo обратим)',
    );

    // Старый код с полем `ss` (устаревшие стойки) декодируется безопасно и не блокирует ящик и порталы
    const legacyCode = encodeLevel(
      buildRectTestLevel(4, 2, {
        playerStart: { x: 0, y: 0 },
        exitPos: { x: 3, y: 1 },
        portalGunPos: { x: 0, y: 1 },
        crates: [{ id: 'leg-c1', pos: { x: 1, y: 0 } }],
        spoolStands: [
          { x: 2, y: 0 },
          { x: 2, y: 1 },
        ],
      }),
      'Legacy',
    );
    const legacyDecoded = decodeLevel(legacyCode);
    const legStart = createGameStateFromLevel(legacyDecoded.data);
    // Ящик свободно задвигается на клетку устаревшей стойки (2,0)
    const legPushed = pushCrate(legStart, 'DOWN_RIGHT');
    // Портал свободно ставится на клетку устаревшей стойки (2,1)
    const legPickedGun = movePlayer(legStart, 'DOWN_LEFT');
    const legPortal = placePortal(legPickedGun, 'ORANGE', { x: 2, y: 1 });
    check(
      legacyDecoded.data.spoolStands.length === 2 &&
      samePos(legPushed.crates[0].pos, { x: 2, y: 0 }) &&
      samePos(legPortal.portals.orange, { x: 2, y: 1 }),
      'устаревшие коды со стойками (`ss`) декодируются без падений и не блокируют ящики и порталы',
    );
  }

  // 8. Проход ящика сквозь клетку с репитером (без ложной активации) + запрет на кабель и катушку + Undo
  {
    const crateRepLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
      crates: [{ id: 'c1', pos: { x: 1, y: 0 } }],
      repeaters: [{ x: 2, y: 0 }],
    });
    const r0 = createGameStateFromLevel(crateRepLvl);
    // Шаг 1: толкаем ящик с (1,0) на репитер (2,0) — репитер остаётся НЕ подключён
    const r1 = pushCrate(r0, 'DOWN_RIGHT');
    // Шаг 2: толкаем ящик дальше с репитера (2,0) на (3,0), игрок с катушкой встаёт на (2,0) — репитер подключается
    const r2 = pushCrate(r1, 'DOWN_RIGHT');
    const rUndone1 = undoGame(r2);
    const rUndone0 = undoGame(rUndone1);

    check(
      r1.lastEvent === 'PUSHED_CRATE' &&
      samePos(r1.crates[0].pos, { x: 2, y: 0 }) &&
      !r1.repeaters[0].isConnected &&
      r2.lastEvent === 'PUSHED_CRATE' &&
      samePos(r2.crates[0].pos, { x: 3, y: 0 }) &&
      samePos(r2.playerPos, { x: 2, y: 0 }) &&
      r2.repeaters[0].isConnected &&
      !rUndone1.repeaters[0].isConnected &&
      samePos(rUndone1.crates[0].pos, { x: 2, y: 0 }) &&
      stateKey(rUndone0) === stateKey(r0),
      'ящик проходит сквозь репитер без ложного подключения; игрок с катушкой запитывает его; Undo обратим',
    );

    // Запрет толкать ящик на проложенный кабель и на сброшенную катушку сохраняется
    const blockCrateLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 3, y: 0 },
      exitPos: { x: 3, y: 1 },
      crates: [{ id: 'c1', pos: { x: 1, y: 0 } }],
    });
    let bSt = createGameStateFromLevel(blockCrateLvl);
    bSt = movePlayer(bSt, 'UP_LEFT'); // (3,0) -> (2,0), кабель на (3,0)-(2,0)
    bSt = toggleSpool(bSt); // сбрасываем катушку на (2,0)
    bSt = movePlayer(bSt, 'DOWN_LEFT'); // (2,1)
    bSt = movePlayer(bSt, 'UP_LEFT'); // (1,1)
    bSt = movePlayer(bSt, 'UP_LEFT'); // (0,1)
    bSt = movePlayer(bSt, 'UP_RIGHT'); // (0,0) — слева от ящика (1,0), справа от ящика (2,0) с кабелем и катушкой
    const blockedPush = pushCrate(bSt, 'DOWN_RIGHT');
    check(
      blockedPush === bSt && samePos(blockedPush.crates[0].pos, { x: 1, y: 0 }),
      'инвариант сохранён: ящик нельзя толкнуть на кабель или сброшенную катушку',
    );

    // Кодек сохраняет стартовый ящик поверх репитера без потери репитера
    const startOverlapLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
      crates: [{ id: 'c1', pos: { x: 2, y: 0 } }],
      repeaters: [{ x: 2, y: 0 }],
    });
    const overlapDecoded = decodeLevel(encodeLevel(startOverlapLvl, 'Overlap'));
    check(
      overlapDecoded.data.crates.length === 1 &&
      overlapDecoded.data.repeaters.length === 1 &&
      samePos(overlapDecoded.data.crates[0].pos, { x: 2, y: 0 }) &&
      samePos(overlapDecoded.data.repeaters[0], { x: 2, y: 0 }),
      'encodeLevel -> decodeLevel сохраняет ящик поверх репитера без потерь',
    );
  }

  // 9. Сетка до 20×20: MAX_GRID_SIZE, ресайз, авторасширение, обрезка и круговой кодек
  {
    const base = createBlankLevel(19, 19);
    const expanded = applyEditorTileTapWithShift(base, 'TILE', { x: 18, y: 18 });
    const capped = applyEditorTileTapWithShift(expanded.level, 'TILE', { x: 19, y: 19 });
    const resized20 = resizeLevelGrid(createBlankLevel(6, 6), 25, 25);

    const sparse20 = buildRectTestLevel(20, 20, {
      tiles: [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
        { x: 3, y: 3 },
      ],
      edges: [
        makeEdgeKey({ x: 2, y: 2 }, { x: 3, y: 2 }),
        makeEdgeKey({ x: 3, y: 2 }, { x: 3, y: 3 }),
      ],
      playerStart: { x: 2, y: 2 },
      exitPos: { x: 3, y: 3 },
    });
    const croppedSparse = cropLevelToUsedBounds(sparse20);

    const dense20 = buildRectTestLevel(20, 20, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 19, y: 19 },
      repeaters: [
        { x: 5, y: 5 },
        { x: 14, y: 14 },
      ],
      crates: [{ id: 'c20', pos: { x: 10, y: 10 } }],
    });
    const denseDecoded = decodeLevel(encodeLevel(dense20, 'Dense 20x20'));

    check(
      MAX_GRID_SIZE === 20 &&
      expanded.level.width === 20 &&
      expanded.level.height === 20 &&
      capped.level.width === 20 &&
      capped.level.height === 20 &&
      resized20.width === 20 &&
      resized20.height === 20 &&
      croppedSparse.width === 2 &&
      croppedSparse.height === 2 &&
      denseDecoded.data.width === 20 &&
      denseDecoded.data.height === 20 &&
      denseDecoded.data.tiles.length === 400 &&
      denseDecoded.data.edges.length === 760,
      'сетка 20×20: авторасширение, зажим MAX_GRID_SIZE=20, обрезка границ и кодек 400 плиток / 760 рёбер OK',
    );
  }

  // 19) Общая нормализация и безопасная обрезка с запасом +1 (computeSafeMinGridBounds, normalizeLevelWithExpansionMargin, resizeLevelGridSafe)
  {
    const offsetLevel = createBlankLevel(10, 10);
    const sample: LevelData = {
      ...offsetLevel,
      tiles: [
        { x: 3, y: 2 },
        { x: 4, y: 2 },
        { x: 5, y: 2 },
        { x: 5, y: 3 },
        { x: 6, y: 3 },
      ],
      edges: [
        makeEdgeKey({ x: 3, y: 2 }, { x: 4, y: 2 }),
        makeEdgeKey({ x: 4, y: 2 }, { x: 5, y: 2 }),
        makeEdgeKey({ x: 5, y: 2 }, { x: 5, y: 3 }),
        makeEdgeKey({ x: 5, y: 3 }, { x: 6, y: 3 }),
      ],
      barriers: [
        { key: makeEdgeKey({ x: 5, y: 2 }, { x: 5, y: 3 }), channel: 'A' },
      ],
      playerStart: { x: 3, y: 2 },
      exitPos: { x: 6, y: 3 },
      pressurePlates: [{ pos: { x: 4, y: 2 }, channel: 'A' }],
      repeaters: [{ x: 5, y: 2 }],
    };

    // Занято 4×2 (x: 3..6, y: 2..3), сверху/слева есть отступ -> safeMin = 4+1+1=6, 2+1+1=4
    const safeMin = computeSafeMinGridBounds(sample);
    const normalized = normalizeLevelWithExpansionMargin(sample);
    const normalizedAgain = normalizeLevelWithExpansionMargin(normalized);
    const normBounds = computeUsedLevelBounds(normalized);
    const safeShrunk = resizeLevelGridSafe(sample, 4, 4, { allowCrop: false });
    const safeShrunkBounds = computeUsedLevelBounds(safeShrunk);
    const forceCropped = resizeLevelGridSafe(sample, 4, 4, { allowCrop: true });
    const roundtrip = decodeLevel(encodeLevel(normalized));

    check(
      safeMin.minCols === 6 &&
      safeMin.minRows === 4 &&
      normalized.width === 6 &&
      normalized.height === 4 &&
      normBounds !== null &&
      normBounds.minX === 1 &&
      normBounds.maxX === 4 &&
      normBounds.minY === 1 &&
      normBounds.maxY === 2 &&
      normalizedAgain.width === normalized.width &&
      normalizedAgain.height === normalized.height &&
      samePos(normalized.playerStart, { x: 1, y: 1 }) &&
      samePos(normalized.exitPos, { x: 4, y: 2 }) &&
      normalized.barriers.length === 1 &&
      normalized.barriers[0].key === makeEdgeKey({ x: 3, y: 1 }, { x: 3, y: 2 }) &&
      safeShrunk.width === 6 &&
      safeShrunk.height === 4 &&
      safeShrunkBounds !== null &&
      safeShrunkBounds.maxX <= safeShrunk.width - 2 &&
      safeShrunkBounds.maxY <= safeShrunk.height - 2 &&
      forceCropped.width === 4 &&
      forceCropped.height === 4 &&
      roundtrip.data.width === 6 &&
      roundtrip.data.height === 4 &&
      roundtrip.data.tiles.length === 5,
      'общая нормализация и безопасная обрезка (+1 на всех краях, сдвиг координат, идемпотентность и кодек OK)',
    );
  }

  // 20) Пошаговый ресайз с центрированием (6 -> 7 -> 8 -> 9 -> 10 -> 9 -> 8 -> 7 -> 6) и allowCrop
  {
    const base6 = createBlankLevel(6, 6);
    const build4x4Tiles: GridPos[] = [];
    for (let y = 1; y <= 4; y += 1) {
      for (let x = 1; x <= 4; x += 1) {
        build4x4Tiles.push({ x, y });
      }
    }
    let cur: LevelData = {
      ...base6,
      tiles: build4x4Tiles,
      edges: [
        makeEdgeKey({ x: 1, y: 1 }, { x: 2, y: 1 }),
        makeEdgeKey({ x: 4, y: 3 }, { x: 4, y: 4 }),
      ],
      barriers: [
        { key: makeEdgeKey({ x: 1, y: 1 }, { x: 2, y: 1 }), channel: 'B' },
      ],
      playerStart: { x: 1, y: 1 },
      exitPos: { x: 4, y: 4 },
    };

    const getMargins = (lvl: LevelData) => {
      const b = computeUsedLevelBounds(lvl);
      if (!b) return null;
      return {
        left: b.minX,
        right: lvl.width - 1 - b.maxX,
        top: b.minY,
        bottom: lvl.height - 1 - b.maxY,
        cols: b.cols,
        rows: b.rows,
      };
    };

    let expandOk = true;
    for (const nextSize of [7, 8, 9, 10]) {
      cur = resizeLevelGridSafe(cur, nextSize, nextSize, { allowCrop: false });
      const m = getMargins(cur);
      if (
        !m ||
        cur.width !== nextSize ||
        cur.height !== nextSize ||
        m.cols !== 4 ||
        m.rows !== 4 ||
        Math.abs(m.left - m.right) > 1 ||
        Math.abs(m.top - m.bottom) > 1
      ) {
        expandOk = false;
      }
      if ((nextSize === 8 || nextSize === 10) && m) {
        if (m.left !== m.right || m.top !== m.bottom) {
          expandOk = false;
        }
      }
    }

    let shrinkSafeOk = true;
    for (const nextSize of [9, 8, 7, 6]) {
      cur = resizeLevelGridSafe(cur, nextSize, nextSize, { allowCrop: false });
      const m = getMargins(cur);
      if (
        !m ||
        cur.width !== nextSize ||
        cur.height !== nextSize ||
        m.cols !== 4 ||
        m.rows !== 4 ||
        m.left < 1 ||
        m.right < 1 ||
        m.top < 1 ||
        m.bottom < 1 ||
        Math.abs(m.left - m.right) > 1 ||
        Math.abs(m.top - m.bottom) > 1
      ) {
        shrinkSafeOk = false;
      }
    }

    // Попытка сжать ниже безопасного минимума (6 -> 5 -> 4) при allowCrop: false должна остановиться на 6×6
    const blockedAt5 = resizeLevelGridSafe(cur, 5, 5, { allowCrop: false });
    const blockedAt4 = resizeLevelGridSafe(cur, 4, 4, { allowCrop: false });
    const blockedMargins = getMargins(blockedAt4);
    const stopOk =
      blockedAt5.width === 6 &&
      blockedAt5.height === 6 &&
      blockedAt4.width === 6 &&
      blockedAt4.height === 6 &&
      blockedMargins !== null &&
      blockedMargins.left === 1 &&
      blockedMargins.right === 1 &&
      blockedMargins.top === 1 &&
      blockedMargins.bottom === 1;

    // При allowCrop: true допускается обрезка вплоть до 4×4 с пересчётом координат и барьеров
    const cropped5 = resizeLevelGridSafe(cur, 5, 5, { allowCrop: true });
    const cropped4 = resizeLevelGridSafe(cropped5, 4, 4, { allowCrop: true });
    const cropped4Margins = getMargins(cropped4);
    const cropOk =
      cropped5.width === 5 &&
      cropped5.height === 5 &&
      cropped4.width === 4 &&
      cropped4.height === 4 &&
      cropped4.tiles.length === 16 &&
      cropped4Margins !== null &&
      cropped4Margins.left === 0 &&
      cropped4Margins.right === 0 &&
      cropped4Margins.top === 0 &&
      cropped4Margins.bottom === 0 &&
      samePos(cropped4.playerStart, { x: 0, y: 0 }) &&
      samePos(cropped4.exitPos, { x: 3, y: 3 }) &&
      cropped4.barriers.length === 1 &&
      cropped4.barriers[0].key === makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 });

    // Проверка фактического отсечения при allowCrop: true для постройки 5×5 -> 4×4
    const wide5Tiles: GridPos[] = [];
    for (let y = 1; y <= 5; y += 1) {
      for (let x = 1; x <= 5; x += 1) {
        wide5Tiles.push({ x, y });
      }
    }
    const wide7: LevelData = {
      ...createBlankLevel(7, 7),
      tiles: wide5Tiles,
      playerStart: { x: 1, y: 1 },
      exitPos: { x: 4, y: 4 },
    };
    const cutTo4 = resizeLevelGridSafe(wide7, 4, 4, { allowCrop: true });
    const cutTo4Bounds = computeUsedLevelBounds(cutTo4);
    const hardCropOk =
      cutTo4.width === 4 &&
      cutTo4.height === 4 &&
      cutTo4.tiles.length === 16 &&
      cutTo4Bounds !== null &&
      cutTo4Bounds.minX === 0 &&
      cutTo4Bounds.maxX === 3 &&
      cutTo4Bounds.minY === 0 &&
      cutTo4Bounds.maxY === 3 &&
      samePos(cutTo4.playerStart, { x: 0, y: 0 }) &&
      samePos(cutTo4.exitPos, { x: 3, y: 3 });

    check(
      expandOk && shrinkSafeOk && stopOk && cropOk && hardCropOk,
      'пошаговый ресайз 6→7→8→9→10→9→8→7→6: центрирование (|Δ|≤1, равенство на 8 и 10), буфер ≥1 на всех краях и allowCrop OK',
    );
  }

  // 21. Запрет толкать и ставить ящик на неподобранную Tunnel Gun (в PLAY и EDIT)
  {
    const gunTiles: GridPos[] = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ];
    const gunLevel: LevelData = {
      width: 4,
      height: 1,
      tiles: gunTiles,
      edges: [
        makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }),
        makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
        makeEdgeKey({ x: 2, y: 0 }, { x: 3, y: 0 }),
      ],
      barriers: [],
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 0 },
      exitChannel: null,
      portalGunPos: { x: 2, y: 0 },
      crates: [{ id: 'c-gun', pos: { x: 1, y: 0 } }],
      walls: [],
      monsters: [],
      repeaters: [],
      spoolStands: [],
      pressurePlates: [],
      maxCableLength: null,
      hardcoreMode: false,
      unlimitedUndos: true,
      maxUndos: DEFAULT_MAX_UNDOS,
    };

    const g0 = createGameStateFromLevel(gunLevel);
    const pushOntoGun = pushCrate(g0, 'DOWN_RIGHT');
    const blockedInPlay =
      pushOntoGun === g0 &&
      samePos(pushOntoGun.crates[0].pos, { x: 1, y: 0 }) &&
      samePos(pushOntoGun.portalGunPos, { x: 2, y: 0 });

    const editTryCrate = applyEditorTileTap(gunLevel, 'CRATE', { x: 2, y: 0 });
    const blockedInEdit =
      editTryCrate === gunLevel &&
      samePos(editTryCrate.portalGunPos, { x: 2, y: 0 }) &&
      editTryCrate.crates.length === 1;

    check(
      blockedInPlay && blockedInEdit,
      'запрет ящика на клетке с неподобранной Tunnel Gun работает и в PLAY, и в EDIT',
    );
  }

  // 22. Разблокировка по одной кнопке из нескольких одного канала (логика ИЛИ)
  {
    const orTiles: GridPos[] = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ];
    const orLevel: LevelData = {
      width: 3,
      height: 2,
      tiles: orTiles,
      edges: [
        makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }),
        makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
        makeEdgeKey({ x: 0, y: 0 }, { x: 0, y: 1 }),
        makeEdgeKey({ x: 0, y: 1 }, { x: 1, y: 1 }),
        makeEdgeKey({ x: 1, y: 0 }, { x: 1, y: 1 }),
      ],
      barriers: [
        { key: makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }), channel: 'A' },
      ],
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 0 },
      exitChannel: 'A',
      portalGunPos: null,
      crates: [{ id: 'c-or', pos: { x: 0, y: 1 } }],
      walls: [],
      monsters: [],
      repeaters: [],
      spoolStands: [],
      pressurePlates: [
        { pos: { x: 0, y: 1 }, channel: 'A' },
        { pos: { x: 1, y: 1 }, channel: 'A' },
      ],
      maxCableLength: null,
      hardcoreMode: false,
      unlimitedUndos: true,
      maxUndos: DEFAULT_MAX_UNDOS,
    };

    const s0 = createGameStateFromLevel(orLevel);
    const activeWithOneOfTwo = isChannelActive(
      'A',
      s0.pressurePlates,
      s0.playerPos,
      s0.crates,
      s0.monsters,
    );
    const s1 = movePlayer(s0, 'DOWN_RIGHT'); // (1,0)
    const s2 = movePlayer(s1, 'DOWN_RIGHT'); // (2,0) через барьер A на выход с exitChannel='A'
    check(
      activeWithOneOfTwo &&
      s2.status === 'VICTORY' &&
      samePos(s2.playerPos, { x: 2, y: 0 }),
      'логика ИЛИ для кнопок: 1 нажатая из 2 кнопок канала A открывает барьер A и выход EXIT',
    );
  }

  // 23. Баг-охотник (HUNTER): однонаправленная слежка, активация без мгновенного шага, след по кольцу и после телепорта, кодек, редактор и Undo
  {
    const hTiles: GridPos[] = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
      { x: 4, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 4, y: 1 },
    ];
    const hEdges: EdgeKey[] = [
      makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }),
      makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
      makeEdgeKey({ x: 2, y: 0 }, { x: 3, y: 0 }),
      makeEdgeKey({ x: 3, y: 0 }, { x: 4, y: 0 }),
      makeEdgeKey({ x: 0, y: 1 }, { x: 1, y: 1 }),
      makeEdgeKey({ x: 1, y: 1 }, { x: 2, y: 1 }),
      makeEdgeKey({ x: 2, y: 1 }, { x: 3, y: 1 }),
      makeEdgeKey({ x: 3, y: 1 }, { x: 4, y: 1 }),
      makeEdgeKey({ x: 0, y: 0 }, { x: 0, y: 1 }),
      makeEdgeKey({ x: 4, y: 0 }, { x: 4, y: 1 }),
    ];
    const hunterLevel: LevelData = {
      width: 5,
      height: 2,
      tiles: hTiles,
      edges: hEdges,
      barriers: [],
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 0, y: 1 },
      exitChannel: null,
      portalGunPos: null,
      crates: [],
      walls: [],
      monsters: [
        { id: 'h1', pos: { x: 4, y: 0 }, dir: 'UP_LEFT', kind: 'HUNTER' },
      ],
      repeaters: [],
      spoolStands: [],
      pressurePlates: [],
      maxCableLength: null,
      hardcoreMode: false,
      unlimitedUndos: true,
      maxUndos: DEFAULT_MAX_UNDOS,
    };

    // Кодек сохраняет и тип HUNTER, и заданное направление dir
    const encodedHunter = encodeLevel(hunterLevel, 'Hunter Test');
    const decodedHunter = decodeLevel(encodedHunter).data;
    const codecOk =
      decodedHunter.monsters.length === 1 &&
      getMonsterKind(decodedHunter.monsters[0]) === 'HUNTER' &&
      decodedHunter.monsters[0].dir === 'UP_LEFT';

    // Редактор: 1-й тап ставит HUNTER, 2-й тап поворачивает dir на 90°, удаление — через removeEntitiesAt (долгий тап)
    const editPlaced = applyEditorTileTap(createBlankLevel(4, 4), 'HUNTER', {
      x: 1,
      y: 1,
    });
    const editRotated = applyEditorTileTap(editPlaced, 'HUNTER', { x: 1, y: 1 });
    const editRemoved = removeEntitiesAt(editRotated, { x: 1, y: 1 });
    const editorOk =
      editPlaced.monsters.length === 1 &&
      getMonsterKind(editPlaced.monsters[0]) === 'HUNTER' &&
      editPlaced.monsters[0].dir === 'DOWN_LEFT' &&
      editRotated.monsters.length === 1 &&
      editRotated.monsters[0].dir === 'UP_LEFT' &&
      editRemoved.monsters.length === 0;

    // Однонаправленная слежка: игрок сбоку/сзади в пределах 1..2 клеток НЕ активирует охотника
    const sideWatchLvl = buildRectTestLevel(3, 3, {
      playerStart: { x: 0, y: 1 },
      exitPos: { x: 2, y: 2 },
      // Охотник на (1,1) смотрит вверх-вправо (UP_RIGHT -> (1,0)), игрок подходит слева (0,1) и снизу (1,2)
      monsters: [{ id: 'h-side', pos: { x: 1, y: 1 }, dir: 'UP_RIGHT', kind: 'HUNTER' }],
    });
    const sw0 = createGameStateFromLevel(sideWatchLvl);
    const sw1 = movePlayer(sw0, 'DOWN_LEFT'); // (0,2)
    const sw2 = movePlayer(sw1, 'DOWN_RIGHT'); // (1,2) — прямо за спиной у охотника!
    const singleDirOk =
      !sw0.monsters[0].isAlerted &&
      !sw1.monsters[0].isAlerted &&
      !sw2.monsters[0].isAlerted &&
      samePos(sw2.monsters[0].pos, { x: 1, y: 1 });

    // Старт на расстоянии 4 клеток: охотник спокоен
    const hs0 = createGameStateFromLevel(hunterLevel);
    const calmAt4 = !hs0.monsters[0].isAlerted && samePos(hs0.monsters[0].pos, { x: 4, y: 0 });
    // Ход 1: игрок на (1,0), дистанция 3 — охотник спокоен
    const hs1 = movePlayer(hs0, 'DOWN_RIGHT');
    const calmAt3 = !hs1.monsters[0].isAlerted && samePos(hs1.monsters[0].pos, { x: 4, y: 0 });
    // Ход 2: игрок на (2,0), дистанция 2 строго по dir=UP_LEFT — ТОЛЬКО активация, без шага в этот же ход!
    const hs2 = movePlayer(hs1, 'DOWN_RIGHT');
    const alertedWithoutStep =
      hs2.status === 'PLAYING' &&
      Boolean(hs2.monsters[0].isAlerted) &&
      samePos(hs2.monsters[0].pos, { x: 4, y: 0 }) &&
      (hs2.monsters[0].chaseTrail?.length ?? 0) === 2;
    // Проверяем красную трассу сразу после активации: (4,0) -> (3,0) -> (2,0)
    const chasePath = getVisibleHunterTrail(
      hs2.monsters[0].pos,
      hs2.monsters[0].chaseTrail,
      0,
      {
        width: hs2.width,
        height: hs2.height,
        tiles: hs2.tiles,
        edges: hs2.edges,
        barriers: hs2.barriers,
        walls: hs2.walls,
        pressurePlates: hs2.pressurePlates,
        playerPos: hs2.playerPos,
        crates: hs2.crates,
        monsters: hs2.monsters,
        cablePath: hs2.cablePath,
        spoolPos: hs2.spoolPos,
        portalGunPos: hs2.portalGunPos,
        blockedExitPos: hs2.exitPos,
      },
    );
    const pathOk =
      chasePath.length === 3 &&
      samePos(chasePath[0], { x: 4, y: 0 }) &&
      samePos(chasePath[1], { x: 3, y: 0 }) &&
      samePos(chasePath[2], { x: 2, y: 0 });

    // Ход 3: теперь охотник делает первый шаг преследования на (3,0); если игрок сам шагает на (3,0) -> MONSTER_CAUGHT
    const hsCaught = movePlayer(hs2, 'DOWN_RIGHT');
    const caughtOk =
      hsCaught.status === 'DEFEAT' &&
      hsCaught.defeatReason === 'MONSTER_CAUGHT';
    const undoToCalm = undoGame(undoGame(hsCaught));
    const undoOk =
      stateKey(undoToCalm) === stateKey(hs1) && !undoToCalm.monsters[0].isAlerted;

    // Преследование по кольцу (обход 3×2 без непредсказуемого разворота в обратную сторону)
    const ringLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 3, y: 0 },
      exitPos: { x: 3, y: 1 },
      repeaters: [{ x: 0, y: 1 }],
      monsters: [{ id: 'h-ring', pos: { x: 0, y: 0 }, dir: 'DOWN_RIGHT', kind: 'HUNTER' }],
    });
    // Сбрасываем катушку на (3,0) вне кольца 3×2, заходим в (2,0) — охотник на (0,0) активируется без мгновенного шага!
    let rs = toggleSpool(createGameStateFromLevel(ringLvl));
    rs = movePlayer(rs, 'UP_LEFT'); // игрок (2,0) -> активация охотника на (0,0) с trail=[(1,0),(2,0)]
    const rAlert = Boolean(rs.monsters[0].isAlerted) && samePos(rs.monsters[0].pos, { x: 0, y: 0 });
    rs = movePlayer(rs, 'DOWN_LEFT'); // игрок (2,1), охотник (1,0), trail=[(2,0),(2,1)]
    const rStep1 = samePos(rs.monsters[0].pos, { x: 1, y: 0 });
    rs = movePlayer(rs, 'UP_LEFT'); // игрок (1,1), охотник (2,0), trail=[(2,1),(1,1)]
    const rStep2 = samePos(rs.monsters[0].pos, { x: 2, y: 0 });
    rs = movePlayer(rs, 'UP_LEFT'); // игрок (0,1) — кратчайший BFS назад через (1,0) не должен разворачивать охотника: он идёт на (2,1)!
    const rStep3 = samePos(rs.monsters[0].pos, { x: 2, y: 1 });
    rs = movePlayer(rs, 'UP_RIGHT'); // игрок (0,0), охотник продолжает по следу на (1,1)!
    const rStep4 = samePos(rs.monsters[0].pos, { x: 1, y: 1 });
    const ringFollowOk = rAlert && rStep1 && rStep2 && rStep3 && rStep4;

    // Преследование после телепортации игрока: охотник НЕ разворачивается к точке выхода портала,
    // а доходит до клетки входа игрока в портал и успокаивается.
    const tpPlayerLvl = buildRectTestLevel(5, 2, {
      playerStart: { x: 2, y: 1 },
      portalGunPos: { x: 2, y: 1 },
      exitPos: { x: 4, y: 1 },
      repeaters: [{ x: 4, y: 0 }],
      monsters: [{ id: 'h-tp-p', pos: { x: 0, y: 0 }, dir: 'DOWN_RIGHT', kind: 'HUNTER' }],
    });
    // Катушку оставляем на (2,1) в стороне от коридора y=0; сначала стреляем BLUE на (0,1) по прямой из (2,1),
    // затем выходим на (2,0) -> охотник активируется на (0,0), ставим ORANGE на (3,0) и прыгаем в портал
    let tpp = toggleSpool(createGameStateFromLevel(tpPlayerLvl));
    tpp = placePortal(tpp, 'BLUE', { x: 0, y: 1 }); // прямо под охотником!
    tpp = movePlayer(tpp, 'UP_RIGHT'); // игрок на (2,0), охотник на (0,0) активирован, trail=[(1,0),(2,0)]
    tpp = placePortal(tpp, 'ORANGE', { x: 3, y: 0 });
    // Игрок шагает (2,0)->(3,0) и телепортируется на (0,1). Охотник должен пойти по следу на (1,0), а НЕ вниз на (0,1)!
    const tpp1 = movePlayer(tpp, 'DOWN_RIGHT');
    const tpp2 = movePlayer(tpp1, 'DOWN_RIGHT'); // игрок (1,1), охотник (2,0)
    const tpp3 = movePlayer(tpp2, 'UP_LEFT'); // игрок (0,1), охотник доходит до (3,0) и успокаивается
    const playerTeleportTrailOk =
      Boolean(tpp.monsters[0].isAlerted) &&
      samePos(tpp.monsters[0].pos, { x: 0, y: 0 }) &&
      tpp1.status === 'PLAYING' &&
      samePos(tpp1.playerPos, { x: 0, y: 1 }) &&
      samePos(tpp1.monsters[0].pos, { x: 1, y: 0 }) &&
      Boolean(tpp1.monsters[0].isAlerted) &&
      samePos(tpp2.monsters[0].pos, { x: 2, y: 0 }) &&
      samePos(tpp3.monsters[0].pos, { x: 3, y: 0 }) &&
      !tpp3.monsters[0].isAlerted &&
      stateKey(undoGame(undoGame(undoGame(tpp3)))) === stateKey(tpp);

    // Прямая проверка луча обнаружения findHunterDetectionPath (видит строго по dir, не видит сбоку)
    const directDetectOk =
      findHunterDetectionPath(
        hs2.monsters[0].pos,
        hs2.monsters[0].dir,
        hs2.playerPos,
        0,
        {
          width: hs2.width,
          height: hs2.height,
          tiles: hs2.tiles,
          edges: hs2.edges,
          barriers: hs2.barriers,
          walls: hs2.walls,
          pressurePlates: hs2.pressurePlates,
          playerPos: hs2.playerPos,
          crates: hs2.crates,
          monsters: hs2.monsters,
          cablePath: hs2.cablePath,
          spoolPos: hs2.spoolPos,
        },
      ) !== null &&
      findHunterDetectionPath(
        sw2.monsters[0].pos,
        sw2.monsters[0].dir,
        sw2.playerPos,
        0,
        {
          width: sw2.width,
          height: sw2.height,
          tiles: sw2.tiles,
          edges: sw2.edges,
          barriers: sw2.barriers,
          walls: sw2.walls,
          pressurePlates: sw2.pressurePlates,
          playerPos: sw2.playerPos,
          crates: sw2.crates,
          monsters: sw2.monsters,
          cablePath: sw2.cablePath,
          spoolPos: sw2.spoolPos,
        },
      ) === null;

    // Блокировка охотника ящиком в коридоре 1×4 (игрок 0,0, ящик 1,0, пусто 2,0, охотник 3,0)
    const blockLevel: LevelData = {
      width: 4,
      height: 1,
      tiles: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 },
      ],
      edges: [
        makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }),
        makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
        makeEdgeKey({ x: 2, y: 0 }, { x: 3, y: 0 }),
      ],
      barriers: [],
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 0 },
      exitChannel: null,
      portalGunPos: null,
      crates: [{ id: 'c-blk', pos: { x: 1, y: 0 } }],
      walls: [],
      monsters: [{ id: 'h-blk', pos: { x: 3, y: 0 }, dir: 'UP_LEFT', kind: 'HUNTER' }],
      repeaters: [{ x: 2, y: 0 }],
      spoolStands: [],
      pressurePlates: [],
      maxCableLength: null,
      hardcoreMode: false,
      unlimitedUndos: true,
      maxUndos: DEFAULT_MAX_UNDOS,
    };
    const b0 = createGameStateFromLevel(blockLevel);
    const b1 = pushCrate(b0, 'DOWN_RIGHT'); // толкает ящик на (2,0), игрок на (1,0) — ящик перекрывает охотника
    const blockedByCrateOk =
      b1.status === 'PLAYING' &&
      !b1.monsters[0].isAlerted &&
      samePos(b1.monsters[0].pos, { x: 3, y: 0 });

    // Обрыв открытого кабеля охотником (CABLE_CUT) со следующего хода после активации + Undo
    const portalHunterLevel: LevelData = {
      width: 5,
      height: 2,
      tiles: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 },
        { x: 4, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
        { x: 4, y: 1 },
      ],
      edges: [
        makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }),
        makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
        makeEdgeKey({ x: 2, y: 0 }, { x: 3, y: 0 }),
        makeEdgeKey({ x: 3, y: 0 }, { x: 4, y: 0 }),
        makeEdgeKey({ x: 0, y: 0 }, { x: 0, y: 1 }),
        makeEdgeKey({ x: 0, y: 1 }, { x: 1, y: 1 }),
        makeEdgeKey({ x: 1, y: 0 }, { x: 1, y: 1 }),
        makeEdgeKey({ x: 4, y: 0 }, { x: 4, y: 1 }),
      ],
      barriers: [],
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 4, y: 1 },
      exitChannel: null,
      portalGunPos: { x: 1, y: 0 },
      crates: [],
      walls: [],
      monsters: [{ id: 'h-pt', pos: { x: 3, y: 0 }, dir: 'UP_LEFT', kind: 'HUNTER' }],
      repeaters: [],
      spoolStands: [],
      pressurePlates: [],
      maxCableLength: null,
      hardcoreMode: false,
      unlimitedUndos: true,
      maxUndos: DEFAULT_MAX_UNDOS,
    };
    // Ход 1: игрок (0,0)->(1,0) подбирает Tunnel Gun -> охотник активируется на (3,0), но ещё не шагает
    const ph1 = movePlayer(createGameStateFromLevel(portalHunterLevel), 'DOWN_RIGHT');
    // Ход 2: игрок (1,0)->(1,1) -> охотник шагает (3,0)->(2,0)
    const ph2 = movePlayer(ph1, 'DOWN_LEFT');
    // Ход 3: игрок (1,1)->(0,1) -> охотник шагает (2,0)->(1,0) где открытый кабель -> CABLE_CUT!
    const phCut = movePlayer(ph2, 'UP_LEFT');
    const hunterCutsCableOk =
      Boolean(ph1.monsters[0].isAlerted) &&
      samePos(ph1.monsters[0].pos, { x: 3, y: 0 }) &&
      ph2.status === 'PLAYING' &&
      samePos(ph2.monsters[0].pos, { x: 2, y: 0 }) &&
      phCut.status === 'DEFEAT' &&
      phCut.defeatReason === 'CABLE_CUT' &&
      samePos(phCut.monsters[0].pos, { x: 1, y: 0 });
    const phCutUndo = undoGame(phCut);
    const hunterCutUndoOk = stateKey(phCutUndo) === stateKey(ph2);

    // Телепортация охотника через парные порталы в изолированный карман (0,1) -> успокаивается + Undo
    const phPortalLevel2: LevelData = {
      width: 5,
      height: 2,
      tiles: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 1 },
        { x: 0, y: 1 },
      ],
      edges: [
        makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }),
        makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
        makeEdgeKey({ x: 2, y: 0 }, { x: 3, y: 0 }),
        makeEdgeKey({ x: 3, y: 0 }, { x: 4, y: 0 }),
      ],
      barriers: [],
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 4, y: 0 },
      exitChannel: null,
      portalGunPos: { x: 0, y: 0 },
      crates: [],
      walls: [],
      monsters: [{ id: 'h-tp', pos: { x: 3, y: 0 }, dir: 'UP_LEFT', kind: 'HUNTER' }],
      repeaters: [],
      spoolStands: [],
      pressurePlates: [],
      maxCableLength: null,
      hardcoreMode: false,
      unlimitedUndos: true,
      maxUndos: DEFAULT_MAX_UNDOS,
    };
    let tp2 = toggleSpool(createGameStateFromLevel(phPortalLevel2));
    tp2 = placePortal(tp2, 'ORANGE', { x: 2, y: 0 });
    tp2 = placePortal(tp2, 'BLUE', { x: 0, y: 1 });
    // Ход 1: игрок (0,0)->(1,0) — охотник активируется на (3,0), но ещё не шагает
    const tp2Alert = movePlayer(tp2, 'DOWN_RIGHT');
    // Ход 2: игрок (1,0)->(0,0) — охотник шагает на ORANGE (2,0) и телепортируется в изолированный (0,1), успокаивается!
    const tp2After = movePlayer(tp2Alert, 'UP_LEFT');
    const hunterTeleportOk =
      Boolean(tp2Alert.monsters[0].isAlerted) &&
      samePos(tp2Alert.monsters[0].pos, { x: 3, y: 0 }) &&
      tp2After.status === 'PLAYING' &&
      samePos(tp2After.monsters[0].pos, { x: 0, y: 1 }) &&
      !tp2After.monsters[0].isAlerted &&
      tp2After.portals.orange === null &&
      tp2After.portals.blue === null &&
      stateKey(undoGame(tp2After)) === stateKey(tp2Alert);

    check(
      codecOk &&
      editorOk &&
      singleDirOk &&
      calmAt4 &&
      calmAt3 &&
      alertedWithoutStep &&
      pathOk &&
      caughtOk &&
      undoOk &&
      ringFollowOk &&
      playerTeleportTrailOk &&
      directDetectOk &&
      blockedByCrateOk &&
      hunterCutsCableOk &&
      hunterCutUndoOk &&
      hunterTeleportOk,
      'баг-охотник (HUNTER): однонаправленная слежка, активация без мгновенного шага, следование по следу (кольцо/телепорт), кодек, поворот в редакторе и Undo OK',
    );
  }

  // 24. Обычный патрульный баг при блокировке на старте и при запирании барьером: первый шаг после освобождения — на следующий ход (+ Undo)
  {
    // 24a: старт на клетке (0,0) с закрытым барьером A впереди (к (1,0)) и краем поля сзади
    const startBlockedLevel: LevelData = {
      width: 3,
      height: 2,
      tiles: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
        { x: 2, y: 1 },
      ],
      edges: [
        makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }),
        makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
        makeEdgeKey({ x: 0, y: 1 }, { x: 1, y: 1 }),
        makeEdgeKey({ x: 1, y: 1 }, { x: 2, y: 1 }),
      ],
      barriers: [
        { key: makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }), channel: 'A' },
      ],
      playerStart: { x: 0, y: 1 },
      exitPos: { x: 2, y: 1 },
      exitChannel: null,
      portalGunPos: null,
      crates: [{ id: 'c-hold', pos: { x: 1, y: 1 } }],
      walls: [],
      monsters: [{ id: 'p-start', pos: { x: 0, y: 0 }, dir: 'DOWN_RIGHT' }],
      repeaters: [],
      spoolStands: [],
      pressurePlates: [{ pos: { x: 2, y: 1 }, channel: 'A' }],
      maxCableLength: null,
      hardcoreMode: false,
      unlimitedUndos: true,
      maxUndos: DEFAULT_MAX_UNDOS,
    };
    const pStartLvl2: LevelData = {
      ...startBlockedLevel,
      crates: [],
      pressurePlates: [
        { pos: { x: 1, y: 1 }, channel: 'A' },
        { pos: { x: 2, y: 1 }, channel: 'A' },
      ],
      exitPos: { x: 2, y: 0 },
      repeaters: [{ x: 0, y: 1 }],
    };
    const p0 = createGameStateFromLevel(pStartLvl2);
    // На старте баг заблокирован (isStalled: true) и держит исходное направление DOWN_RIGHT
    const p0Ok = p0.monsters[0].isStalled === true && p0.monsters[0].dir === 'DOWN_RIGHT';
    // Ход 1: игрок наступает на кнопку A (1,1) -> барьер открывается -> баг НЕ шагает в этот ход (только снимает isStalled)!
    const p1 = movePlayer(p0, 'DOWN_RIGHT');
    const p1Ok =
      samePos(p1.monsters[0].pos, { x: 0, y: 0 }) &&
      p1.monsters[0].dir === 'DOWN_RIGHT' &&
      !p1.monsters[0].isStalled;
    // Ход 2: игрок шагает на (2,1) (тоже кнопка A, барьер остаётся открыт) -> баг делает первый шаг на (1,0) и перед выехавшим EXIT (2,0) сразу разворачивается на UP_LEFT!
    const p2 = movePlayer(p1, 'DOWN_RIGHT');
    const p2Ok =
      samePos(p2.monsters[0].pos, { x: 1, y: 0 }) &&
      p2.monsters[0].dir === 'UP_LEFT' &&
      !p2.monsters[0].isStalled;
    const pUndo = undoGame(undoGame(p2));
    const pUndoOk = stateKey(pUndo) === stateKey(p0) && pUndo.monsters[0].isStalled === true;

    // 24b: подвижный баг заходит в тупик и запирается закрытым барьером — после открытия прохода стартует со следующего хода
    const trapLevel: LevelData = {
      width: 3,
      height: 3,
      tiles: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
        { x: 2, y: 1 },
        { x: 0, y: 2 },
        { x: 1, y: 2 },
      ],
      edges: [
        makeEdgeKey({ x: 0, y: 0 }, { x: 1, y: 0 }),
        makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }),
        makeEdgeKey({ x: 0, y: 1 }, { x: 1, y: 1 }),
        makeEdgeKey({ x: 1, y: 1 }, { x: 2, y: 1 }),
        makeEdgeKey({ x: 0, y: 1 }, { x: 0, y: 2 }),
        makeEdgeKey({ x: 1, y: 1 }, { x: 1, y: 2 }),
        makeEdgeKey({ x: 0, y: 2 }, { x: 1, y: 2 }),
      ],
      barriers: [
        { key: makeEdgeKey({ x: 1, y: 0 }, { x: 2, y: 0 }), channel: 'A' },
      ],
      playerStart: { x: 0, y: 1 },
      exitPos: { x: 2, y: 1 },
      exitChannel: null,
      portalGunPos: null,
      crates: [],
      walls: [],
      monsters: [{ id: 'p-trap', pos: { x: 1, y: 0 }, dir: 'DOWN_RIGHT' }],
      repeaters: [],
      spoolStands: [],
      pressurePlates: [
        { pos: { x: 1, y: 1 }, channel: 'A' },
        { pos: { x: 1, y: 2 }, channel: 'A' },
      ],
      maxCableLength: null,
      hardcoreMode: false,
      unlimitedUndos: true,
      maxUndos: DEFAULT_MAX_UNDOS,
    };
    const tm0 = toggleSpool(createGameStateFromLevel(trapLevel));
    const tm1 = movePlayer(tm0, 'DOWN_RIGHT'); // игрок (1,1), баг зашёл в (2,0) и у края (3,0) сразу развернулся на UP_LEFT
    const tm2 = movePlayer(tm1, 'UP_LEFT'); // игрок (0,1), барьер закрыт -> баг остался на (2,0) UP_LEFT и замер (isStalled=true)
    const tm3 = movePlayer(tm2, 'DOWN_LEFT'); // игрок (0,2), барьер всё ещё закрыт -> баг НЕ крутится, остаётся UP_LEFT и isStalled=true
    const tm4 = movePlayer(tm3, 'UP_RIGHT'); // игрок (0,1), барьер закрыт -> всё ещё UP_LEFT
    const tm5 = movePlayer(tm4, 'DOWN_RIGHT'); // игрок (1,1), барьер ОТКРЫТ -> баг остаётся на (2,0) и снимает isStalled!
    const tm6 = movePlayer(tm5, 'DOWN_LEFT'); // игрок (1,2) (кнопка A), барьер открыт -> баг делает первый шаг на (1,0)!
    const tmUndo = undoGame(undoGame(tm6));

    const trapOk =
      samePos(tm1.monsters[0].pos, { x: 2, y: 0 }) &&
      tm1.monsters[0].dir === 'UP_LEFT' &&
      !tm1.monsters[0].isStalled &&
      samePos(tm2.monsters[0].pos, { x: 2, y: 0 }) &&
      tm2.monsters[0].dir === 'UP_LEFT' &&
      tm2.monsters[0].isStalled === true &&
      tm3.monsters[0].dir === 'UP_LEFT' &&
      tm3.monsters[0].isStalled === true &&
      tm4.monsters[0].dir === 'UP_LEFT' &&
      tm4.monsters[0].isStalled === true &&
      samePos(tm5.monsters[0].pos, { x: 2, y: 0 }) &&
      tm5.monsters[0].dir === 'UP_LEFT' &&
      !tm5.monsters[0].isStalled &&
      samePos(tm6.monsters[0].pos, { x: 1, y: 0 }) &&
      tm6.monsters[0].dir === 'UP_LEFT' &&
      !tm6.monsters[0].isStalled &&
      stateKey(tmUndo) === stateKey(tm4) &&
      tmUndo.monsters[0].isStalled === true;

    check(
      p0Ok && p1Ok && p2Ok && pUndoOk && trapOk,
      'обычный баг: без кружения в тупике, старт после освобождения строго со следующего хода (+ Undo OK)',
    );
  }

  // 25. Сервер EXIT: разблокированный как препятствие (без кабеля/ящики/баги) и заблокированный без прокладки кабеля
  {
    // 25a. Разблокированный сервер EXIT
    const unlockedExitLvl = buildRectTestLevel(4, 4, {
      playerStart: { x: 0, y: 1 },
      exitPos: { x: 2, y: 2 },
      crates: [{ id: 'c-ex', pos: { x: 1, y: 2 } }],
      monsters: [
        // m-ex на (2,1) смотрит вниз в разблокированный EXIT (2,2), сзади свободна (2,0) -> упирается и разворачивается на UP_RIGHT
        { id: 'm-ex', pos: { x: 2, y: 1 }, dir: 'DOWN_LEFT' },
        { id: 'h-ex', pos: { x: 3, y: 2 }, dir: 'UP_LEFT', kind: 'HUNTER' },
      ],
    });
    const u0 = toggleSpool(createGameStateFromLevel(unlockedExitLvl));
    // Игрок без катушки спускается к (0,2) и пытается толкнуть ящик (1,2) на разблокированный EXIT (2,2) -> запрещено!
    // Баг m-ex упирается в выехавший EXIT (2,2) -> мгновенно отскакивает на (2,0) (и у верхнего края разворачивается на DOWN_LEFT)!
    const u1 = movePlayer(u0, 'DOWN_LEFT');
    const pushOntoUnlocked = pushCrate(u1, 'DOWN_RIGHT');
    // Игрок без катушки пытается зайти на разблокированный EXIT (1,0) -> запрещено!
    const uWalkLvl = buildRectTestLevel(3, 1, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 1, y: 0 },
    });
    const uwNoSpool = toggleSpool(createGameStateFromLevel(uWalkLvl));
    const walkOntoUnlockedNoSpool = movePlayer(uwNoSpool, 'DOWN_RIGHT');
    // С катушкой подключение к разблокированному EXIT ведёт к VICTORY
    const uwWin = movePlayer(createGameStateFromLevel(uWalkLvl), 'DOWN_RIGHT');

    const unlockedOk =
      samePos(u1.monsters[0].pos, { x: 2, y: 0 }) &&
      u1.monsters[0].dir === 'DOWN_LEFT' &&
      !u1.monsters[1].isAlerted &&
      pushOntoUnlocked === u1 &&
      samePos(u1.crates[0].pos, { x: 1, y: 2 }) &&
      walkOntoUnlockedNoSpool === uwNoSpool &&
      uwWin.status === 'VICTORY';

    // 25b. Заблокированный сервер EXIT: кабель проложить нельзя, но без катушки, ящиком и багом зайти можно
    const lockedExitLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 1, y: 0 },
      repeaters: [{ x: 3, y: 1 }],
      crates: [{ id: 'c-lk', pos: { x: 2, y: 0 } }],
    });
    const l0 = createGameStateFromLevel(lockedExitLvl);
    // С катушкой шаг на заблокированный EXIT (1,0) запрещён!
    const cableOntoLocked = movePlayer(l0, 'DOWN_RIGHT');
    // Без катушки шаг на заблокированный EXIT (1,0) разрешён
    const lNoSpool = toggleSpool(l0);
    const walkOntoLockedNoSpool = movePlayer(lNoSpool, 'DOWN_RIGHT');
    // Ящик и баг могут зайти на заблокированный EXIT
    const hideExitLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 0 },
      repeaters: [{ x: 3, y: 1 }],
      crates: [{ id: 'c-hide', pos: { x: 1, y: 0 } }],
    });
    const h0 = createGameStateFromLevel(hideExitLvl);
    const hPush = pushCrate(h0, 'DOWN_RIGHT'); // ящик задвинут на заблокированный EXIT (2,0)
    const bugOnLockedLvl = buildRectTestLevel(3, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 0 },
      repeaters: [{ x: 0, y: 1 }],
      monsters: [{ id: 'm-walk', pos: { x: 2, y: 1 }, dir: 'UP_RIGHT' }],
    });
    const bl1 = movePlayer(createGameStateFromLevel(bugOnLockedLvl), 'DOWN_RIGHT'); // баг зашёл на заблокированный EXIT (2,0)

    const lockedOk =
      cableOntoLocked === l0 &&
      walkOntoLockedNoSpool.status === 'PLAYING' &&
      samePos(walkOntoLockedNoSpool.playerPos, { x: 1, y: 0 }) &&
      walkOntoLockedNoSpool.cablePath.length === 0 &&
      samePos(hPush.crates[0].pos, { x: 2, y: 0 }) &&
      samePos(bl1.monsters[0].pos, { x: 2, y: 0 });

    check(
      unlockedOk && lockedOk,
      'сервер EXIT: разблокированный блокирует вход без кабеля/ящики/багов; заблокированный запрещает кабель, но пускает налегке, ящики и багов OK',
    );
  }

  // 26. Запрет прохода обычных монстров и охотников через неподобранную Tunnel Gun (и освобождение после подбора)
  {
    const gunBlockMonstersLvl = buildRectTestLevel(5, 3, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 4, y: 2 },
      repeaters: [{ x: 0, y: 2 }],
      portalGunPos: { x: 2, y: 0 },
      monsters: [
        // m-gun на (2,1) смотрит вверх в неподобранную пушку (2,0), сзади свободна (2,2) -> разворачивается на DOWN_LEFT
        { id: 'm-gun', pos: { x: 2, y: 1 }, dir: 'UP_RIGHT' },
        { id: 'h-gun', pos: { x: 3, y: 0 }, dir: 'UP_LEFT', kind: 'HUNTER' },
      ],
    });
    const g0 = createGameStateFromLevel(gunBlockMonstersLvl);
    // Ход 1: игрок (0,0)->(1,0). Между игроком и охотником (3,0) лежит неподобранная пушка на (2,0):
    // - обычный баг (2,1) не может шагнуть на (2,0) -> мгновенно отскакивает на (2,2) и у нижнего края разворачивается на UP_RIGHT;
    // - охотник (3,0) не видит сквозь пушку и не активируется!
    const g1 = movePlayer(g0, 'DOWN_RIGHT');
    const blockedByGunOk =
      g1.status === 'PLAYING' &&
      samePos(g1.monsters[0].pos, { x: 2, y: 2 }) &&
      g1.monsters[0].dir === 'UP_RIGHT' &&
      !g1.monsters[1].isAlerted &&
      samePos(g1.monsters[1].pos, { x: 3, y: 0 });

    // Ход 2: игрок (1,0)->(2,0) подбирает Tunnel Gun на соседней клетке (dist=1) ->
    // клетка освобождена, охотник (3,0) запускает единую атаку ALERT -> ATTACK (DEFEAT)!
    const g2 = movePlayer(g1, 'DOWN_RIGHT');
    // Проверяем, что после подбора пушки на дистанции 2 охотник активируется и свободно шагает через освободившуюся клетку (1,0)
    const gFreeLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
      portalGunPos: { x: 1, y: 0 },
      monsters: [{ id: 'h-free', pos: { x: 3, y: 0 }, dir: 'UP_LEFT', kind: 'HUNTER' }],
    });
    const gf0 = toggleSpool(createGameStateFromLevel(gFreeLvl));
    const gf1 = movePlayer(gf0, 'DOWN_RIGHT'); // подобрал пушку на (1,0) (dist=2 от 3,0) -> охотник (3,0) активируется
    const gf2 = movePlayer(gf1, 'DOWN_LEFT'); // игрок (1,1) -> охотник шагает (3,0)->(2,0)
    const gf3 = movePlayer(gf2, 'UP_LEFT'); // игрок (0,1) -> охотник свободно шагает на освободившуюся (1,0)!
    const freedAfterPickupOk =
      g2.hasPortalGun &&
      g2.portalGunPos === null &&
      g2.status === 'DEFEAT' &&
      g2.threatAttackSource !== null &&
      Boolean(g2.monsters[1].isAlerted) &&
      samePos(g2.monsters[1].pos, { x: 3, y: 0 }) &&
      gf1.status === 'PLAYING' &&
      gf1.hasPortalGun &&
      Boolean(gf1.monsters[0].isAlerted) &&
      samePos(gf1.monsters[0].pos, { x: 3, y: 0 }) &&
      samePos(gf2.monsters[0].pos, { x: 2, y: 0 }) &&
      samePos(gf3.monsters[0].pos, { x: 1, y: 0 }) &&
      stateKey(undoGame(undoGame(undoGame(gf3)))) === stateKey(gf0);

    check(
      blockedByGunOk && freedAfterPickupOk,
      'неподобранная Tunnel Gun блокирует обычных монстров и охотников; после подбора клетка освобождается (+ Undo OK)',
    );
  }

  // 27. Ящик поверх EXIT в EDIT + кодек, а также сдвиг ящика с клетки активированного EXIT в PLAY в обоих порядках
  {
    // 27a. В EDIT постановка ящика на EXIT (и EXIT под ящик) не удаляет второй объект; кодек сохраняет оба
    let ed = createBlankLevel(4, 4);
    ed = applyEditorTileTap(ed, 'PLAYER', { x: 0, y: 1 });
    ed = applyEditorTileTap(ed, 'EXIT', { x: 2, y: 1 });
    const withCrateOnExit = applyEditorTileTap(ed, 'CRATE', { x: 2, y: 1 });
    const afterRemoveCrate = applyEditorTileTap(withCrateOnExit, 'CRATE', { x: 2, y: 1 });

    let edRev = createBlankLevel(4, 4);
    edRev = applyEditorTileTap(edRev, 'PLAYER', { x: 0, y: 1 });
    edRev = applyEditorTileTap(edRev, 'CRATE', { x: 2, y: 1 });
    const withExitUnderCrate = applyEditorTileTap(edRev, 'EXIT', { x: 2, y: 1 });
    const afterRemoveExit = applyEditorTileTap(withExitUnderCrate, 'EXIT', { x: 2, y: 1 });

    const roundtripCrateOnExit = decodeLevel(
      encodeLevel(withCrateOnExit, 'CrateOnExit'),
    ).data;

    const editAndCodecOk =
      samePos(withCrateOnExit.exitPos, { x: 2, y: 1 }) &&
      withCrateOnExit.crates.length === 1 &&
      samePos(withCrateOnExit.crates[0].pos, { x: 2, y: 1 }) &&
      samePos(afterRemoveCrate.exitPos, { x: 2, y: 1 }) &&
      afterRemoveCrate.crates.length === 0 &&
      samePos(withExitUnderCrate.exitPos, { x: 2, y: 1 }) &&
      withExitUnderCrate.crates.length === 1 &&
      afterRemoveExit.exitPos === null &&
      afterRemoveExit.crates.length === 1 &&
      samePos(roundtripCrateOnExit.exitPos, { x: 2, y: 1 }) &&
      roundtripCrateOnExit.crates.length === 1 &&
      samePos(roundtripCrateOnExit.crates[0].pos, { x: 2, y: 1 });

    // 27b. Сценарий A: сначала активирован репитер, затем игрок сдвигает ящик с EXIT ->
    //      игрок ОСТАЁТСЯ на своей клетке перед сервером, а сервер СРАЗУ выезжает в тот же ход и блокирует баг/вход/ящик!
    const orderACleanLvl = buildRectTestLevel(4, 4, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 1 },
      repeaters: [{ x: 1, y: 0 }],
      crates: [{ id: 'c-on-ex2', pos: { x: 2, y: 1 } }],
      // Баг стартует на (2,3) с dir=UP_RIGHT:
      // ход 1 -> (2,2) UP_RIGHT; ход 2 -> упирается в ящик на (2,1) и разворачивается;
      // лучше поставим на (2,2) с dir=UP_RIGHT на отдельном шаге, или на (2,3) с dir=DOWN_LEFT:
      // ход 1 (1,0): баг (2,3) разворачивается в UP_RIGHT; ход 2 (1,1): баг -> (2,2) UP_RIGHT;
      // ход 3 (сдвиг ящика с EXIT (2,1) на (3,1)): сервер СРАЗУ выехал на (2,1) -> баг на (2,2) упирается в выехавший сервер и разворачивается в DOWN_LEFT в тот же ход!
      monsters: [{ id: 'm-blk-after', pos: { x: 2, y: 3 }, dir: 'DOWN_LEFT' }],
    });
    let ac = createGameStateFromLevel(orderACleanLvl);
    ac = movePlayer(ac, 'DOWN_RIGHT'); // ход 1: игрок (1,0) подключает репитер; баг (2,3) -> UP_RIGHT
    const emergedWhileCovered = isExitServerEmerged(
      ac.exitPos,
      ac.repeaters,
      ac.exitChannel,
      ac.pressurePlates,
      ac.playerPos,
      ac.crates,
      ac.monsters,
    );
    ac = toggleSpool(ac);
    ac = movePlayer(ac, 'DOWN_LEFT'); // ход 2: игрок (1,1); баг -> (2,2) UP_RIGHT
    const acBeforePushKey = stateKey(ac);
    // Ход 3: игрок (1,1) толкает ящик с активированного EXIT (2,1) на (3,1):
    // - игрок остаётся на (1,1);
    // - сервер СРАЗУ выехал на (2,1) (isExitServerEmerged === true);
    // - баг на (2,2) с dir=UP_RIGHT в эту же фазу 3 упирается в выехавший сервер и разворачивается на DOWN_LEFT!
    const acAfterPush = pushCrate(ac, 'DOWN_RIGHT');
    const reenterBlockedNoSpool = movePlayer(acAfterPush, 'DOWN_RIGHT');
    const pushedOffActivatedExitOk =
      acAfterPush.status === 'PLAYING' &&
      acAfterPush.lastEvent === 'PUSHED_CRATE' &&
      samePos(acAfterPush.playerPos, { x: 1, y: 1 }) &&
      samePos(acAfterPush.crates[0].pos, { x: 3, y: 1 }) &&
      isExitServerEmerged(
        acAfterPush.exitPos,
        acAfterPush.repeaters,
        acAfterPush.exitChannel,
        acAfterPush.pressurePlates,
        acAfterPush.playerPos,
        acAfterPush.crates,
        acAfterPush.monsters,
      ) &&
      samePos(acAfterPush.monsters[0].pos, { x: 2, y: 2 }) &&
      acAfterPush.monsters[0].dir === 'DOWN_LEFT' &&
      reenterBlockedNoSpool === acAfterPush &&
      stateKey(undoGame(acAfterPush)) === acBeforePushKey;

    // 27c. Сценарий B: сдвиг ящика с EXIT прямо на кнопку канала EXIT (без катушки и с катушкой) ->
    //      игрок остаётся перед сервером, сервер СРАЗУ выезжает; подключение с катушкой — отдельным ходом!
    const orderBLvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 1, y: 1 },
      exitPos: { x: 2, y: 1 },
      exitChannel: 'A',
      pressurePlates: [{ pos: { x: 3, y: 1 }, channel: 'A' }],
      crates: [{ id: 'c-to-plate', pos: { x: 2, y: 1 } }],
    });
    // Без катушки: сдвиг ящика с EXIT (2,1) на кнопку A (3,1) -> игрок остаётся на (1,1), сервер сразу выехал на (2,1) и блокирует вход без катушки!
    const bNoSpool0 = toggleSpool(createGameStateFromLevel(orderBLvl));
    const bNoSpool1 = pushCrate(bNoSpool0, 'DOWN_RIGHT');
    const bBlockedReenter = movePlayer(bNoSpool1, 'DOWN_RIGHT');
    // С катушкой: ход 1 — сдвиг ящика на кнопку A (3,1), игрок остаётся на (1,1), кабель 0 м, сервер выехал; ход 2 — подключение к EXIT -> VICTORY!
    const bSpool0 = createGameStateFromLevel(orderBLvl);
    const bSpoolPush = pushCrate(bSpool0, 'DOWN_RIGHT');
    const bSpoolWin = movePlayer(bSpoolPush, 'DOWN_RIGHT');

    const orderBOk =
      samePos(bNoSpool1.crates[0].pos, { x: 3, y: 1 }) &&
      samePos(bNoSpool1.playerPos, { x: 1, y: 1 }) &&
      isExitServerEmerged(
        bNoSpool1.exitPos,
        bNoSpool1.repeaters,
        bNoSpool1.exitChannel,
        bNoSpool1.pressurePlates,
        bNoSpool1.playerPos,
        bNoSpool1.crates,
        bNoSpool1.monsters,
      ) &&
      bBlockedReenter === bNoSpool1 &&
      bSpoolPush.status === 'PLAYING' &&
      samePos(bSpoolPush.playerPos, { x: 1, y: 1 }) &&
      samePos(bSpoolPush.crates[0].pos, { x: 3, y: 1 }) &&
      bSpoolPush.cableLength === 0 &&
      isExitServerEmerged(
        bSpoolPush.exitPos,
        bSpoolPush.repeaters,
        bSpoolPush.exitChannel,
        bSpoolPush.pressurePlates,
        bSpoolPush.playerPos,
        bSpoolPush.crates,
        bSpoolPush.monsters,
      ) &&
      bSpoolWin.status === 'VICTORY' &&
      bSpoolWin.cableLength === 1 &&
      stateKey(undoGame(undoGame(bSpoolWin))) === stateKey(bSpool0);

    // 27d. Сдвиг ящика с уже активированного EXIT с катушкой в руках:
    //      ход 1 — сдвиг ящика (игрок остаётся перед сервером, кабель не тратится, сервер выехал);
    //      ход 2 — отдельный шаг к серверу для подключения кабеля -> VICTORY (+ Undo)
    const pushWithSpoolActivatedLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 1, y: 0 },
      exitPos: { x: 2, y: 0 },
      crates: [{ id: 'c-act', pos: { x: 2, y: 0 } }],
    });
    const act0 = createGameStateFromLevel(pushWithSpoolActivatedLvl);
    const actPush = pushCrate(act0, 'DOWN_RIGHT');
    const actWin = movePlayer(actPush, 'DOWN_RIGHT');
    const pushWithSpoolOk =
      actPush.status === 'PLAYING' &&
      actPush.lastEvent === 'PUSHED_CRATE' &&
      samePos(actPush.playerPos, { x: 1, y: 0 }) &&
      samePos(actPush.crates[0].pos, { x: 3, y: 0 }) &&
      actPush.cableLength === 0 &&
      isExitServerEmerged(
        actPush.exitPos,
        actPush.repeaters,
        actPush.exitChannel,
        actPush.pressurePlates,
        actPush.playerPos,
        actPush.crates,
        actPush.monsters,
      ) &&
      actWin.status === 'VICTORY' &&
      actWin.cableLength === 1 &&
      samePos(actWin.playerPos, { x: 2, y: 0 }) &&
      stateKey(undoGame(undoGame(actWin))) === stateKey(act0);

    // 27e. Заблокированный EXIT: при сдвиге ящика налегке игрок по-прежнему заходит на заблокированный EXIT,
    //      а сервер выезжает после ухода игрока и активации репитера
    const lockedPushLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 1, y: 0 },
      exitPos: { x: 2, y: 0 },
      repeaters: [{ x: 0, y: 0 }],
      crates: [{ id: 'c-lk2', pos: { x: 2, y: 0 } }],
    });
    const lk0 = toggleSpool(createGameStateFromLevel(lockedPushLvl));
    const lkPush = pushCrate(lk0, 'DOWN_RIGHT'); // заблокированный EXIT -> игрок заходит на (2,0), ящик на (3,0)
    const lockedStillWalksInOk =
      lkPush.status === 'PLAYING' &&
      samePos(lkPush.playerPos, { x: 2, y: 0 }) &&
      samePos(lkPush.crates[0].pos, { x: 3, y: 0 }) &&
      stateKey(undoGame(lkPush)) === stateKey(lk0);

    check(
      editAndCodecOk &&
      !emergedWhileCovered &&
      pushedOffActivatedExitOk &&
      orderBOk &&
      pushWithSpoolOk &&
      lockedStillWalksInOk,
      'ящик поверх EXIT в EDIT/кодеке: сдвиг с активированного EXIT оставляет игрока перед сервером и сразу поднимает сервер (+ Undo OK)',
    );
  }

  // 28. Лимит отмен ходов (unlimitedUndos / maxUndos): движок, кодек v2, редактор, 0 отмен и сброс при RESTART
  {
    const limitedLvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 2 },
      monsters: [{ id: 'm-undo', pos: { x: 1, y: 1 }, dir: 'UP_RIGHT' }],
      unlimitedUndos: false,
      maxUndos: 2,
    });
    const decodedLimited = decodeLevel(encodeLevel(limitedLvl, 'LimitedUndo')).data;
    const codecRoundtripOk =
      decodedLimited.unlimitedUndos === false && decodedLimited.maxUndos === 2;

    // Устаревший код v:1 без новой схемы отклоняется без легаси-заглушек
    let rejectsV1 = false;
    try {
      const v1Payload = JSON.stringify({
        v: 1,
        w: 4,
        h: 2,
        t: [
          [0, 0],
          [1, 0],
        ],
        e: ['0,0-1,0'],
        p: [0, 0],
        x: [1, 0],
      });
      decodeLevel(`CABLIVERY:${encodeUtf8ToBase64(v1Payload)}`);
    } catch {
      rejectsV1 = true;
    }

    // Редактор: переключение unlimitedUndos и изменение maxUndos
    const ed0 = createBlankLevel(4, 4);
    const ed1 = setLevelUnlimitedUndos(ed0, false);
    const ed2 = setLevelMaxUndos(ed1, 0);
    const editorUndoOk =
      ed0.unlimitedUndos === true &&
      ed1.unlimitedUndos === false &&
      ed1.maxUndos === DEFAULT_MAX_UNDOS &&
      ed2.maxUndos === 0 &&
      validateLevelForPlay({
        ...limitedLvl,
        unlimitedUndos: false,
        maxUndos: -1,
      }).reasonCode === 'INVALID_MAX_UNDOS';

    // Раунд с maxUndos=2: 1-й ход ведёт в DEFEAT (MONSTER_CAUGHT), откат #1 возвращает в игру,
    // делаем сброс катушки на безопасной колонке x=0 до первого движения + 2 хода вперёд (undosUsed не сбрасывается!),
    // откат #2 исчерпывает лимит, попытка #3 на move-якоре блокируется, а RESTART сбрасывает undosUsed в 0.
    const u0 = createGameStateFromLevel(decodedLimited);
    const uDefeat = movePlayer(u0, 'DOWN_RIGHT'); // игрок (0,0)->(1,0), баг с (1,1) шагает на (1,0) -> MONSTER_CAUGHT
    const uAfter1 = undoGame(uDefeat); // откат #1 (осталось 1)
    const uDrop = toggleSpool(uAfter1); // сбрасываем катушку на (0,0) при turn=0 — undosUsed остаётся 1!
    const uStep1 = movePlayer(uDrop, 'DOWN_LEFT'); // Ход 1: (0,0)->(0,1)
    const uStep2 = movePlayer(uStep1, 'DOWN_LEFT'); // Ход 2: (0,1)->(0,2)
    const uAfter2 = undoGame(uStep2); // откат #2 (осталось 0, turnCount=1)
    const uBlocked3 = undoGame(uAfter2); // откат #3 (move-якорь) запрещён, несмотря на непустую history
    const uRestarted = createGameStateFromLevel(decodedLimited);

    const limitedRoundOk =
      getRemainingUndos(u0) === 2 &&
      !canUndoGame(u0) &&
      uDefeat.status === 'DEFEAT' &&
      canUndoGame(uDefeat) &&
      uAfter1.status === 'PLAYING' &&
      uAfter1.undosUsed === 1 &&
      getRemainingUndos(uAfter1) === 1 &&
      uStep2.undosUsed === 1 &&
      uAfter2.undosUsed === 2 &&
      getRemainingUndos(uAfter2) === 0 &&
      isUndoLimitExhausted(uAfter2) &&
      uAfter2.history.length > 0 &&
      !canUndoGame(uAfter2) &&
      uBlocked3 === uAfter2 &&
      uRestarted.undosUsed === 0 &&
      getRemainingUndos(uRestarted) === 2;

    // Лимит 0 отмен запрещает откат движения MOVE, а сброс катушки до первого движения не активирует Undo
    const zeroUndoLvl = buildRectTestLevel(3, 1, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 0 },
      unlimitedUndos: false,
      maxUndos: 0,
    });
    const z0 = createGameStateFromLevel(zeroUndoLvl);
    const zDrop = toggleSpool(z0);
    const z1 = movePlayer(z0, 'DOWN_RIGHT');
    const zeroUndoOk =
      zDrop.history.length === 0 &&
      !canUndoGame(zDrop) &&
      undoGame(zDrop) === zDrop &&
      zDrop.undosUsed === 0 &&
      getRemainingUndos(z1) === 0 &&
      isUndoLimitExhausted(z1) &&
      !canUndoGame(z1) &&
      undoGame(z1) === z1;

    check(
      codecRoundtripOk &&
      rejectsV1 &&
      editorUndoOk &&
      limitedRoundOk &&
      zeroUndoOk,
      'лимит отмен ходов (unlimitedUndos / maxUndos): кодек v2, отклонение v1, редактор, монотонный undosUsed, лимит 0 и сброс на RESTART OK',
    );
  }

  // 29. Часовой (SENTRY): не ходит, единая реакция ALERT -> ATTACK на контролируемой соседней клетке,
  //     кодек v2 ('S'), поворот в редакторе, защита от атаки через стену/сбоку/сзади и откат Undo
  {
    const sentryLvl = buildRectTestLevel(4, 3, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 3, y: 2 },
      monsters: [{ id: 's1', pos: { x: 2, y: 1 }, dir: 'UP_LEFT', kind: 'SENTRY' }],
    });

    // Кодек v2 + санитизация сохраняют kind === 'SENTRY'
    const sCode = encodeLevel(sentryLvl, 'Sentry Test');
    const sDec = decodeLevel(sCode).data;
    const sentryCodecOk =
      sDec.monsters.length === 1 &&
      getMonsterKind(sDec.monsters[0]) === 'SENTRY' &&
      sDec.monsters[0].dir === 'UP_LEFT';

    // Редактор: постановка SENTRY и поворот на 90° по повторному тапу
    let edSentry = createBlankLevel(4, 4);
    edSentry = applyEditorTileTap(edSentry, 'SENTRY', { x: 2, y: 2 });
    const placedSentryOk =
      edSentry.monsters.length === 1 &&
      getMonsterKind(edSentry.monsters[0]) === 'SENTRY' &&
      edSentry.monsters[0].dir === 'DOWN_LEFT';
    edSentry = applyEditorTileTap(edSentry, 'SENTRY', { x: 2, y: 2 });
    const rotatedSentryOk =
      edSentry.monsters.length === 1 &&
      getMonsterKind(edSentry.monsters[0]) === 'SENTRY' &&
      edSentry.monsters[0].dir === 'UP_LEFT';

    // Шаг вне зоны контроля (1,0) — часовой стоит на месте и не активируется
    const ss0 = createGameStateFromLevel(sentryLvl);
    const ssSafe = movePlayer(ss0, 'DOWN_RIGHT'); // -> (1,0)
    const sentryStationaryOk =
      ssSafe.status === 'PLAYING' &&
      ssSafe.threatAttackSource === null &&
      samePos(ssSafe.monsters[0].pos, { x: 2, y: 1 }) &&
      !ssSafe.monsters[0].isAlerted;

    // Заход на контролируемую соседнюю клетку (1,1) перед фронтом UP_LEFT -> ALERT -> ATTACK (DEFEAT)
    const ssAlertHit = movePlayer(ssSafe, 'DOWN_LEFT'); // -> (1,1)
    const sentryAttackOk =
      ssAlertHit.status === 'DEFEAT' &&
      ssAlertHit.defeatReason === 'MONSTER_CAUGHT' &&
      Boolean(ssAlertHit.monsters[0].isAlerted) &&
      ssAlertHit.threatAttackSource !== null &&
      ssAlertHit.threatAttackSource.monsterKind === 'SENTRY' &&
      samePos(ssAlertHit.threatAttackSource.from, { x: 2, y: 1 }) &&
      samePos(ssAlertHit.threatAttackSource.target, { x: 1, y: 1 });

    // Откат Undo чисто сбрасывает DEFEAT и threatAttackSource
    const ssUndo = undoGame(ssAlertHit);
    const sentryUndoOk =
      ssUndo.status === 'PLAYING' &&
      ssUndo.threatAttackSource === null &&
      !ssUndo.monsters[0].isAlerted &&
      stateKey(ssUndo) === stateKey(ssSafe);

    // Сбоку (2,0) -> (2,1) уничтожает часового, игрок занимает (2,1), Undo возвращает часового
    const ssAbove = movePlayer(ssSafe, 'DOWN_RIGHT'); // -> (2,0) (сбоку от UP_LEFT)
    const ssElim = movePlayer(ssAbove, 'DOWN_LEFT'); // -> (2,1) уничтожение часового сбоку
    const sentrySideElimOk =
      ssElim.status === 'PLAYING' &&
      ssElim.lastEvent === 'ENEMY_ELIMINATED' &&
      ssElim.monsters.length === 0 &&
      samePos(ssElim.playerPos, { x: 2, y: 1 }) &&
      ssElim.lastEliminatedMonster !== null &&
      ssElim.lastEliminatedMonster.kind === 'SENTRY' &&
      samePos(ssElim.lastEliminatedMonster.pos, { x: 2, y: 1 });
    const ssElimUndo = undoGame(ssElim);
    const sentryElimUndoOk =
      ssElimUndo.monsters.length === 1 &&
      getMonsterKind(ssElimUndo.monsters[0]) === 'SENTRY' &&
      ssElimUndo.lastEliminatedMonster === null &&
      stateKey(ssElimUndo) === stateKey(ssAbove);

    check(
      sentryCodecOk &&
      placedSentryOk &&
      rotatedSentryOk &&
      sentryStationaryOk &&
      sentryAttackOk &&
      sentryUndoOk &&
      sentrySideElimOk &&
      sentryElimUndoOk,
      'часовой (SENTRY): неподвижность, единая атака ALERT -> ATTACK на соседней клетке, уничтожение сбоку/сзади, кодек v2, редактор и Undo OK',
    );
  }

  // 30. Единая реакция ALERT -> ATTACK у HUNTER на контролируемой соседней клетке (dist=1 -> DEFEAT)
  //     против обычной активации на дистанции 2 (dist=2 -> PLAYING + погоня со следующего хода)
  //     и уничтожение HUNTER сбоку/сзади (+ Undo OK)
  {
    const hunterAdjLvl = buildRectTestLevel(5, 3, {
      playerStart: { x: 2, y: 0 },
      exitPos: { x: 4, y: 2 },
      monsters: [{ id: 'h-adj', pos: { x: 3, y: 1 }, dir: 'UP_LEFT', kind: 'HUNTER' }],
    });
    const ha0 = createGameStateFromLevel(hunterAdjLvl);
    // Шаг (2,0) -> (2,1): контролируемая соседняя клетка (dist=1) перед HUNTER(3,1) UP_LEFT ->
    // мгновенная единая реакция ALERT -> ATTACK (DEFEAT), а НЕ «разрыв 0 и преследование»!
    const haHit = movePlayer(ha0, 'DOWN_LEFT');
    const hunterAdjacentAttackOk =
      haHit.status === 'DEFEAT' &&
      haHit.defeatReason === 'MONSTER_CAUGHT' &&
      Boolean(haHit.monsters[0].isAlerted) &&
      haHit.threatAttackSource !== null &&
      haHit.threatAttackSource.monsterKind === 'HUNTER' &&
      samePos(haHit.threatAttackSource.from, { x: 3, y: 1 }) &&
      samePos(haHit.threatAttackSource.target, { x: 2, y: 1 });
    const haUndo = undoGame(haHit);
    const hunterAdjacentUndoOk =
      haUndo.status === 'PLAYING' &&
      haUndo.threatAttackSource === null &&
      !haUndo.monsters[0].isAlerted &&
      stateKey(haUndo) === stateKey(ha0);

    // Шаг на дистанцию 2: (2,0) -> (1,0) -> (1,1) — активация без мгновенного DEFEAT!
    const haDist2Prep = movePlayer(ha0, 'UP_LEFT'); // (1,0)
    const haDist2Alert = movePlayer(haDist2Prep, 'DOWN_LEFT'); // (1,1) dist=2 от (3,1)
    const hunterDist2CalmChaseOk =
      haDist2Alert.status === 'PLAYING' &&
      haDist2Alert.threatAttackSource === null &&
      Boolean(haDist2Alert.monsters[0].isAlerted) &&
      samePos(haDist2Alert.monsters[0].pos, { x: 3, y: 1 });

    // Уничтожение HUNTER сзади/сбоку: (2,0) -> (3,0) -> (3,1) (сбоку от UP_LEFT)
    const haFlank = movePlayer(ha0, 'DOWN_RIGHT'); // (3,0)
    const haKilled = movePlayer(haFlank, 'DOWN_LEFT'); // (3,1)
    const hunterFlankElimOk =
      haKilled.status === 'PLAYING' &&
      haKilled.lastEvent === 'ENEMY_ELIMINATED' &&
      haKilled.monsters.length === 0 &&
      samePos(haKilled.playerPos, { x: 3, y: 1 }) &&
      haKilled.lastEliminatedMonster !== null &&
      haKilled.lastEliminatedMonster.kind === 'HUNTER';
    const haKilledUndo = undoGame(haKilled);
    const hunterFlankUndoOk =
      haKilledUndo.monsters.length === 1 &&
      getMonsterKind(haKilledUndo.monsters[0]) === 'HUNTER' &&
      haKilledUndo.lastEliminatedMonster === null &&
      stateKey(haKilledUndo) === stateKey(haFlank);

    check(
      hunterAdjacentAttackOk &&
      hunterAdjacentUndoOk &&
      hunterDist2CalmChaseOk &&
      hunterFlankElimOk &&
      hunterFlankUndoOk,
      'охотник (HUNTER): единая атака ALERT -> ATTACK на dist=1, активация без шага на dist=2, уничтожение сбоку/сзади и Undo OK',
    );
  }

  // 31) Последовательная прогрессия кампании (в стиле GO): доступ строго к пройденным + текущему,
  //     ровно одна следующая закрытая блюр-карточка в списке и защита от обхода через currentLevelId.
  {
    const emptyCompleted = new Set<string>();
    const s0 = getCampaignUnlockSummary(CAMPAIGN_LEVELS, emptyCompleted);
    const vis0 = getVisibleCampaignStages(CAMPAIGN_LEVELS, emptyCompleted);
    const freshOk =
      s0.frontierIndex === 0 &&
      s0.frontierStage?.id === 'campaign-01' &&
      s0.nextLockedStage?.id === 'campaign-02' &&
      isCampaignStageUnlocked(CAMPAIGN_LEVELS, 'campaign-01', emptyCompleted) &&
      !isCampaignStageUnlocked(CAMPAIGN_LEVELS, 'campaign-02', emptyCompleted) &&
      !isCampaignStageUnlocked(CAMPAIGN_LEVELS, 'campaign-10', emptyCompleted) &&
      vis0.length === 2 &&
      vis0[0].stage.id === 'campaign-01' &&
      vis0[0].access === 'CURRENT' &&
      vis0[1].stage.id === 'campaign-02' &&
      vis0[1].access === 'LOCKED_NEXT' &&
      resolveTargetCampaignStage(CAMPAIGN_LEVELS, {
        completedLevelIds: [],
        currentLevelId: 'campaign-10',
      })?.id === 'campaign-01';

    const midCompleted = new Set<string>([
      'campaign-01',
      'campaign-02',
      'campaign-03',
    ]);
    const visMid = getVisibleCampaignStages(CAMPAIGN_LEVELS, midCompleted);
    const lockedCountMid = visMid.filter(
      (v) => v.access === 'LOCKED_NEXT',
    ).length;
    const midOk =
      isCampaignStageUnlocked(CAMPAIGN_LEVELS, 'campaign-01', midCompleted) &&
      isCampaignStageUnlocked(CAMPAIGN_LEVELS, 'campaign-04', midCompleted) &&
      !isCampaignStageUnlocked(CAMPAIGN_LEVELS, 'campaign-05', midCompleted) &&
      getCampaignStageAccess(CAMPAIGN_LEVELS, 'campaign-05', midCompleted) ===
      'LOCKED_NEXT' &&
      getCampaignStageAccess(CAMPAIGN_LEVELS, 'campaign-06', midCompleted) ===
      'LOCKED' &&
      visMid.length === 5 &&
      lockedCountMid === 1 &&
      visMid[4].stage.id === 'campaign-05' &&
      visMid[4].access === 'LOCKED_NEXT';

    const lastOneLeft = new Set<string>(
      CAMPAIGN_LEVELS.slice(0, -1).map((s) => s.id),
    );
    const visLast = getVisibleCampaignStages(CAMPAIGN_LEVELS, lastOneLeft);
    const allCompleted = new Set<string>(CAMPAIGN_LEVELS.map((s) => s.id));
    const visAll = getVisibleCampaignStages(CAMPAIGN_LEVELS, allCompleted);
    const tailOk =
      visLast.length === CAMPAIGN_LEVELS.length &&
      visLast[visLast.length - 1].access === 'CURRENT' &&
      visLast.every((v) => v.access !== 'LOCKED_NEXT') &&
      visAll.length === CAMPAIGN_LEVELS.length &&
      visAll.every((v) => v.access === 'COMPLETED') &&
      resolveTargetCampaignStage(CAMPAIGN_LEVELS, {
        completedLevelIds: Array.from(allCompleted),
        currentLevelId: 'campaign-05',
        replayInProgress: true,
      })?.id === 'campaign-05';

    check(
      freshOk && midOk && tailOk,
      'прогрессия кампании (GO): последовательная разблокировка, ровно одна блюр-карточка следующего этапа и защита от обхода OK',
    );
  }

  // 32) Turn-anchored Undo: выкладка катушки до первого MOVE не активирует Undo,
  //     3-ходовой каскадный откат, списание 1 заряда maxUndos за ход, целостность состояния
  //     и единая локализованная тройка «Патруль / Охотник / Сторож» (Patrol / Hunter / Sentry).
  {
    // 32a. До первого движения (turnCount === 0) выкладка/подбор катушки и порталы не создают шагов в history
    //      и оставляют кнопку Undo неактивной без списания maxUndos.
    const preMoveLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
      unlimitedUndos: false,
      maxUndos: 3,
    });
    const pm0 = createGameStateFromLevel(preMoveLvl);
    const pmDrop = toggleSpool(pm0);
    const pmPickBack = toggleSpool(pmDrop);
    const pmO1 = placePortal(pmDrop, 'ORANGE', { x: 1, y: 0 });
    const pmO2 = placePortal(pmO1, 'ORANGE', { x: 2, y: 0 }); // перенос портала
    const pmB1 = placePortal(pmO2, 'BLUE', { x: 3, y: 0 });
    const preMoveOk =
      pmDrop.history.length === 0 &&
      !canUndoGame(pmDrop) &&
      undoGame(pmDrop) === pmDrop &&
      pmDrop.undosUsed === 0 &&
      getRemainingUndos(pmDrop) === 3 &&
      pmPickBack.history.length === 0 &&
      !canUndoGame(pmPickBack) &&
      pmO1.history.length === 0 &&
      pmO2.history.length === 0 &&
      pmB1.history.length === 0 &&
      !canUndoGame(pmB1) &&
      undoGame(pmB1) === pmB1 &&
      pmB1.undosUsed === 0 &&
      getRemainingUndos(pmB1) === 3;

    // 32b. Канонический 3-ходовой сценарий:
    //   Старт S0 -> Ход 1 (MOVE 1 + сброс катушки + перестановка оранжевого портала -> E1)
    //            -> Ход 2 (MOVE 2 + синий портал -> E2)
    //            -> Ход 3 (MOVE 3 с телепортом через парные порталы -> M3)
    //   1-я отмена: M3 -> E2 (конец Хода 2, оба портала на месте, undosUsed=1)
    //   2-я отмена: E2 -> E1 (снят синий портал Хода 2 + откат MOVE 2 -> конец Хода 1, undosUsed=2)
    //   3-я отмена: E1 -> S0 (снят оранжевый портал, катушка в руках + откат MOVE 1 -> старт, undosUsed=3)
    const threeTurnLvl = buildRectTestLevel(5, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 1, y: 0 },
      exitPos: { x: 4, y: 1 },
      unlimitedUndos: false,
      maxUndos: 3,
    });
    const s0 = createGameStateFromLevel(threeTurnLvl);
    // Ход 1: шаг на (1,0) подбирает Tunnel Gun и кладёт 1 м кабеля, затем сброс катушки и оранжевый портал
    const m1 = movePlayer(s0, 'DOWN_RIGHT');
    const e1Drop = toggleSpool(m1);
    const e1PortalA = placePortal(e1Drop, 'ORANGE', { x: 2, y: 0 });
    const e1 = placePortal(e1PortalA, 'ORANGE', { x: 3, y: 0 }); // перенос портала внутри Хода 1
    // Ход 2: шаг на (2,0) налегке, затем синий портал на (2,1)
    const m2 = movePlayer(e1, 'DOWN_RIGHT');
    const e2 = placePortal(m2, 'BLUE', { x: 2, y: 1 });
    // Ход 3: шаг на (3,0) -> телепорт в (2,1) с закрытием пары порталов
    const m3 = movePlayer(e2, 'DOWN_RIGHT');

    const undo1 = undoGame(m3); // -> конец Хода 2 (e2)
    const undo2 = undoGame(undo1); // -> конец Хода 1 (e1)
    const undo3 = undoGame(undo2); // -> старт (s0)

    const threeTurnOk =
      e1.history.length === 1 &&
      e2.history.length === 2 &&
      m3.history.length === 3 &&
      m3.lastEvent === 'TELEPORTED_PLAYER' &&
      samePos(m3.playerPos, { x: 2, y: 1 }) &&
      m3.portals.orange === null &&
      m3.portals.blue === null &&
      // 1-я отмена: Ход 3 -> конец Хода 2
      stateKey(undo1) === stateKey(e2) &&
      undo1.turnCount === 2 &&
      undo1.undosUsed === 1 &&
      getRemainingUndos(undo1) === 2 &&
      samePos(undo1.portals.orange, { x: 3, y: 0 }) &&
      samePos(undo1.portals.blue, { x: 2, y: 1 }) &&
      // 2-я отмена: действия Хода 2 + MOVE 2 -> конец Хода 1
      stateKey(undo2) === stateKey(e1) &&
      undo2.turnCount === 1 &&
      undo2.undosUsed === 2 &&
      getRemainingUndos(undo2) === 1 &&
      samePos(undo2.portals.orange, { x: 3, y: 0 }) &&
      undo2.portals.blue === null &&
      !undo2.hasSpool &&
      samePos(undo2.spoolPos, { x: 1, y: 0 }) &&
      // 3-я отмена: действия Хода 1 + MOVE 1 -> старт
      stateKey(undo3) === stateKey(s0) &&
      undo3.turnCount === 0 &&
      undo3.history.length === 0 &&
      undo3.undosUsed === 3 &&
      getRemainingUndos(undo3) === 0 &&
      undo3.hasSpool &&
      undo3.spoolPos === null &&
      undo3.portals.orange === null &&
      undo3.portals.blue === null &&
      undo3.cablePath.length === 0 &&
      undo3.cableJacks.length === 0 &&
      !undo3.hasPortalGun &&
      !canUndoGame(undo3);

    // 32c. Целостность при кабельных муфтах (cableJacks), устранении SENTRY и атаке ALERT->ATTACK
    const threatAndJacksLvl = buildRectTestLevel(5, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      exitPos: { x: 4, y: 1 },
      monsters: [
        { id: 'ta-sentry', pos: { x: 1, y: 0 }, dir: 'DOWN_LEFT', kind: 'SENTRY' },
        { id: 'ta-hunter', pos: { x: 2, y: 1 }, dir: 'UP_RIGHT', kind: 'HUNTER' },
      ],
      unlimitedUndos: false,
      maxUndos: 3,
    });
    const tj0 = createGameStateFromLevel(threatAndJacksLvl);
    // Ход 1: заходим сбоку на SENTRY@(1,0) -> устранение + lastEliminatedMonster, затем сброс катушки
    const tjElim = movePlayer(tj0, 'DOWN_RIGHT');
    const tjElimDrop = toggleSpool(tjElim);
    // Ход 2: шаг на (2,0) прямо перед фронтом HUNTER@(3,0) (dist=1) -> ALERT->ATTACK (DEFEAT)
    const tjAttack = movePlayer(tjElimDrop, 'DOWN_RIGHT');
    const tjUndoAttack = undoGame(tjAttack);
    const tjUndoElim = undoGame(tjUndoAttack);

    // Параллельно проверим откат cableJacks (прыжок с катушкой через портал)
    const jacksLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 0, y: 0 },
      portalGunPos: { x: 0, y: 0 },
      exitPos: { x: 3, y: 1 },
      unlimitedUndos: false,
      maxUndos: 3,
    });
    const jk0 = createGameStateFromLevel(jacksLvl);
    const jkO = placePortal(jk0, 'ORANGE', { x: 0, y: 1 });
    const jkB = placePortal(jkO, 'BLUE', { x: 3, y: 0 });
    const jkJump = movePlayer(jkB, 'DOWN_LEFT'); // телепорт с катушкой -> 2 муфты
    const jkUndoJump = undoGame(jkJump); // откат прыжка (1 заряд) -> jkB (муфт нет, порталы на месте, history пуст)

    const integrityOk =
      tjElim.lastEvent === 'ENEMY_ELIMINATED' &&
      tjElim.lastEliminatedMonster !== null &&
      tjElim.monsters.length === 1 &&
      tjAttack.status === 'DEFEAT' &&
      tjAttack.threatAttackSource !== null &&
      tjUndoAttack.status === 'PLAYING' &&
      tjUndoAttack.threatAttackSource === null &&
      tjUndoAttack.lastEliminatedMonster === null &&
      tjUndoAttack.undosUsed === 1 &&
      stateKey(tjUndoAttack) === stateKey(tjElimDrop) &&
      tjUndoElim.monsters.length === 2 &&
      tjUndoElim.hasSpool &&
      tjUndoElim.lastEliminatedMonster === null &&
      tjUndoElim.undosUsed === 2 &&
      stateKey(tjUndoElim) === stateKey(tj0) &&
      jkJump.cableJacks.length === 2 &&
      jkUndoJump.cableJacks.length === 0 &&
      samePos(jkUndoJump.portals.orange, { x: 0, y: 1 }) &&
      samePos(jkUndoJump.portals.blue, { x: 3, y: 0 }) &&
      jkUndoJump.undosUsed === 1 &&
      jkUndoJump.history.length === 0 &&
      !canUndoGame(jkUndoJump);

    // 32d. Единый нейминг тройки врагов в RU/EN (Патруль / Охотник / Сторож — Patrol / Hunter / Sentry)
    const namingOk =
      TRANSLATIONS.ru.tools.MONSTER.label === 'Патруль' &&
      TRANSLATIONS.ru.tools.HUNTER.label === 'Охотник' &&
      TRANSLATIONS.ru.tools.SENTRY.label === 'Сторож' &&
      TRANSLATIONS.en.tools.MONSTER.label === 'Patrol' &&
      TRANSLATIONS.en.tools.HUNTER.label === 'Hunter' &&
      TRANSLATIONS.en.tools.SENTRY.label === 'Sentry' &&
      !/монстр/i.test(TRANSLATIONS.ru.playDeck.defeatMonsterCaught) &&
      !/monster/i.test(TRANSLATIONS.en.playDeck.defeatMonsterCaught);

    check(
      preMoveOk && threeTurnOk && integrityOk && namingOk,
      'turn-anchored Undo (без шага до первого MOVE), maxUndos, целостность состояния и нейминг «Патруль / Охотник / Сторож» OK',
    );
  }

  // 33) Сброшенная катушка не работает как «щит невидимости» от HUNTER/SENTRY/PATROL:
  //     в погоне HUNTER продолжает преследование через/на клетку катушки и вызывает CABLE_CUT,
  //     спокойный HUNTER/SENTRY видит игрока на катушке и сквозь неё, PATROL режет катушку,
  //     запрет толкать ящик на катушку без кабеля сохранён, а Undo чисто откатывает все ветки.
  {
    // 33a. Погоня до клетки со сброшенной катушкой (1,0):
    //      игрок сбрасывает катушку на (1,0), уходит на (2,0) -> активирует HUNTER@(4,0) UP_LEFT,
    //      возвращается на катушку (1,0) и уходит на (0,0) -> HUNTER на (2,0) НЕ останавливается и НЕ теряет след,
    //      а на следующем шаге наезжает на катушку (1,0) -> DEFEAT / CABLE_CUT (+ чистый Undo).
    const chaseSpoolLvl = buildRectTestLevel(5, 2, {
      playerStart: { x: 1, y: 0 },
      exitPos: { x: 4, y: 1 },
      monsters: [{ id: 'h-sp', pos: { x: 4, y: 0 }, dir: 'UP_LEFT', kind: 'HUNTER' }],
    });
    const cs0 = toggleSpool(createGameStateFromLevel(chaseSpoolLvl)); // катушка на (1,0), cablePath=[]
    const cs1 = movePlayer(cs0, 'DOWN_RIGHT'); // игрок (2,0), HUNTER@(4,0) активируется (trail=[(3,0),(2,0)])
    const cs2 = movePlayer(cs1, 'UP_LEFT'); // игрок вернулся на катушку (1,0), HUNTER@(3,0), trail=[(2,0),(1,0)]
    const cs2VisibleTrail = getVisibleHunterTrail(
      cs2.monsters[0].pos,
      cs2.monsters[0].chaseTrail,
      0,
      {
        width: cs2.width,
        height: cs2.height,
        tiles: cs2.tiles,
        edges: cs2.edges,
        barriers: cs2.barriers,
        walls: cs2.walls,
        pressurePlates: cs2.pressurePlates,
        playerPos: cs2.playerPos,
        crates: cs2.crates,
        monsters: cs2.monsters,
        cablePath: cs2.cablePath,
        spoolPos: cs2.spoolPos,
        portalGunPos: cs2.portalGunPos,
        blockedExitPos: cs2.exitPos,
      },
    );
    const cs3 = movePlayer(cs2, 'UP_LEFT'); // игрок (0,0), HUNTER@(2,0) — НЕ замирает перед катушкой (1,0)!
    const cs4Cut = movePlayer(cs3, 'DOWN_LEFT'); // игрок (0,1), HUNTER@(2,0)->(1,0) на катушку -> CABLE_CUT!
    const cs4Undo = undoGame(cs4Cut);
    const chaseSpoolCutOk =
      samePos(cs2.spoolPos, { x: 1, y: 0 }) &&
      cs2VisibleTrail.length === 3 &&
      samePos(cs2VisibleTrail[2], { x: 1, y: 0 }) &&
      cs3.status === 'PLAYING' &&
      samePos(cs3.monsters[0].pos, { x: 2, y: 0 }) &&
      Boolean(cs3.monsters[0].isAlerted) &&
      (cs3.monsters[0].chaseTrail?.length ?? 0) === 2 &&
      samePos(cs3.monsters[0].chaseTrail?.[0] ?? null, { x: 1, y: 0 }) &&
      cs4Cut.status === 'DEFEAT' &&
      cs4Cut.defeatReason === 'CABLE_CUT' &&
      samePos(cs4Cut.monsters[0].pos, { x: 1, y: 0 }) &&
      cs4Undo.status === 'PLAYING' &&
      cs4Undo.defeatReason === null &&
      stateKey(cs4Undo) === stateKey(cs3);

    // 33b. Ветка «забрать катушку на (1,0) в погоне и уйти вбок на (1,1)»:
    //      HUNTER на (3,0) продолжает погоню, на следующий ход шагает на (2,0), затем на (1,0) и рвёт проложенный кабель -> CABLE_CUT!
    const cs2Pick = toggleSpool(cs2);
    const cs3Side = movePlayer(cs2Pick, 'DOWN_LEFT'); // игрок (1,0)->(1,1) с кабелем, HUNTER@(3,0)->(2,0)
    const cs4SideCut = movePlayer(cs3Side, 'UP_LEFT'); // игрок (0,1), HUNTER@(2,0)->(1,0) -> CABLE_CUT!
    const cs4SideUndo = undoGame(cs4SideCut);
    const chasePickupSideCutOk =
      cs2Pick.hasSpool &&
      cs2Pick.spoolPos === null &&
      cs3Side.status === 'PLAYING' &&
      Boolean(cs3Side.monsters[0].isAlerted) &&
      samePos(cs3Side.monsters[0].pos, { x: 2, y: 0 }) &&
      cs4SideCut.status === 'DEFEAT' &&
      cs4SideCut.defeatReason === 'CABLE_CUT' &&
      samePos(cs4SideCut.monsters[0].pos, { x: 1, y: 0 }) &&
      stateKey(cs4SideUndo) === stateKey(cs3Side);

    // 33c. Спокойный HUNTER и SENTRY видят игрока в упор на клетке с катушкой (dist=1 -> ALERT -> ATTACK)
    //      и сквозь клетку с катушкой (dist=2 -> активация и наезд на катушку -> CABLE_CUT).
    // Сетка 5×3, барьер A закрывает луч (2,0)-(3,0) на старте (кнопка A на (0,2)):
    // 1) Игрок кладёт катушку на (2,0) (пока барьер (2,0)-(3,0) закрыт -> HUNTER@(3,0) не видит).
    // 2) Игрок сдвигает ящик на кнопку A (0,2) -> барьер открыт постоянно.
    // 3) Ветка 1 (dist=2 сквозь катушку): шаг на (1,0) активирует HUNTER@(3,0), следующий шаг даёт CABLE_CUT на (2,0).
    // 4) Ветка 2 (dist=1 прямо на катушку): шаг на (2,0) вызывает мгновенную атаку ALERT -> ATTACK (DEFEAT).
    const gateSpoolLvl = buildRectTestLevel(5, 3, {
      playerStart: { x: 2, y: 0 },
      exitPos: { x: 4, y: 2 },
      barriers: [{ key: makeEdgeKey({ x: 2, y: 0 }, { x: 3, y: 0 }), channel: 'A' }],
      pressurePlates: [{ pos: { x: 0, y: 2 }, channel: 'A' }],
      crates: [{ id: 'c-open-a', pos: { x: 1, y: 2 } }],
      monsters: [{ id: 'h-gate', pos: { x: 3, y: 0 }, dir: 'UP_LEFT', kind: 'HUNTER' }],
    });
    let gs = toggleSpool(createGameStateFromLevel(gateSpoolLvl)); // катушка на (2,0), барьер закрыт
    gs = movePlayer(gs, 'DOWN_LEFT'); // (2,1)
    gs = movePlayer(gs, 'DOWN_LEFT'); // (2,2)
    gs = pushCrate(gs, 'UP_LEFT'); // толкает ящик (1,2)->(0,2) на кнопку A -> барьер (2,0)-(3,0) открыт!
    gs = movePlayer(gs, 'UP_RIGHT'); // (1,1)
    // Ветка 1 (dist=2 сквозь катушку на (2,0)): шаг (1,1)->(1,0) -> HUNTER@(3,0) активируется сквозь катушку (2,0)!
    const gsDist2 = movePlayer(gs, 'UP_RIGHT'); // (1,0)
    const gsDist2Cut = movePlayer(gsDist2, 'DOWN_LEFT'); // (1,1) -> HUNTER@(3,0)->(2,0) на катушку -> CABLE_CUT!
    const gsDist2Undo = undoGame(gsDist2Cut);
    // Ветка 2 (dist=1 прямо на катушку на (2,0)): (1,1)->(2,1)->(2,0) -> ALERT -> ATTACK (DEFEAT)!
    const gsPreAdj = movePlayer(gs, 'DOWN_RIGHT'); // (2,1)
    const gsOnSpoolAdj = movePlayer(gsPreAdj, 'UP_RIGHT'); // (2,0) прямо на катушке перед HUNTER@(3,0)!
    const gsOnSpoolUndo = undoGame(gsOnSpoolAdj);

    const hunterSightThroughAndOnSpoolOk =
      gsDist2.status === 'PLAYING' &&
      Boolean(gsDist2.monsters[0].isAlerted) &&
      samePos(gsDist2.monsters[0].pos, { x: 3, y: 0 }) &&
      (gsDist2.monsters[0].chaseTrail?.length ?? 0) === 2 &&
      samePos(gsDist2.monsters[0].chaseTrail?.[0] ?? null, { x: 2, y: 0 }) &&
      gsDist2Cut.status === 'DEFEAT' &&
      gsDist2Cut.defeatReason === 'CABLE_CUT' &&
      samePos(gsDist2Cut.monsters[0].pos, { x: 2, y: 0 }) &&
      stateKey(gsDist2Undo) === stateKey(gsDist2) &&
      gsOnSpoolAdj.status === 'DEFEAT' &&
      gsOnSpoolAdj.defeatReason === 'MONSTER_CAUGHT' &&
      gsOnSpoolAdj.threatAttackSource !== null &&
      gsOnSpoolAdj.threatAttackSource.monsterKind === 'HUNTER' &&
      samePos(gsOnSpoolAdj.threatAttackSource.target, { x: 2, y: 0 }) &&
      stateKey(gsOnSpoolUndo) === stateKey(gsPreAdj);

    // 33d. PATROL наезжает на сброшенную катушку (даже при cablePath = []) -> CABLE_CUT (+ Undo)
    //      и запрет толкать ящик на клетку с одной лишь сброшенной катушкой сохранён.
    const patrolSpoolLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 1, y: 0 },
      exitPos: { x: 3, y: 1 },
      monsters: [{ id: 'p-sp', pos: { x: 3, y: 0 }, dir: 'UP_LEFT' }],
    });
    const ps0 = toggleSpool(createGameStateFromLevel(patrolSpoolLvl)); // катушка на (1,0), cablePath=[]
    const ps1 = movePlayer(ps0, 'DOWN_LEFT'); // игрок (1,1), PATROL (3,0)->(2,0)
    const ps2Cut = movePlayer(ps1, 'UP_LEFT'); // игрок (0,1), PATROL (2,0)->(1,0) -> CABLE_CUT!
    const ps2Undo = undoGame(ps2Cut);
    const patrolCutsSpoolOk =
      ps1.status === 'PLAYING' &&
      samePos(ps1.monsters[0].pos, { x: 2, y: 0 }) &&
      ps2Cut.status === 'DEFEAT' &&
      ps2Cut.defeatReason === 'CABLE_CUT' &&
      samePos(ps2Cut.monsters[0].pos, { x: 1, y: 0 }) &&
      stateKey(ps2Undo) === stateKey(ps1);

    // Запрет толкать ящик на клетку со сброшенной катушкой при пустом cablePath
    const crateSpoolOnlyLvl = buildRectTestLevel(4, 2, {
      playerStart: { x: 2, y: 0 },
      exitPos: { x: 3, y: 1 },
      crates: [{ id: 'c-sp', pos: { x: 1, y: 0 } }],
    });
    let csp = toggleSpool(createGameStateFromLevel(crateSpoolOnlyLvl)); // катушка на (2,0), cablePath=[]
    csp = movePlayer(csp, 'DOWN_LEFT'); // (2,1)
    csp = movePlayer(csp, 'UP_LEFT'); // (1,1)
    csp = movePlayer(csp, 'UP_LEFT'); // (0,1)
    csp = movePlayer(csp, 'UP_RIGHT'); // (0,0) — слева от ящика (1,0), справа катушка на (2,0) без кабеля
    const cratePushOntoSpoolBlocked = pushCrate(csp, 'DOWN_RIGHT');
    const crateBlockedOnSpoolOnlyOk =
      csp.cablePath.length === 0 &&
      samePos(csp.spoolPos, { x: 2, y: 0 }) &&
      cratePushOntoSpoolBlocked === csp &&
      samePos(cratePushOntoSpoolBlocked.crates[0].pos, { x: 1, y: 0 });

    // Проверка SENTRY: игрок на катушке (2,0) перед SENTRY@(3,0) UP_LEFT -> ALERT -> ATTACK
    const sentryGateLvl: LevelData = {
      ...gateSpoolLvl,
      monsters: [{ id: 's-gate', pos: { x: 3, y: 0 }, dir: 'UP_LEFT', kind: 'SENTRY' }],
    };
    let sgs = toggleSpool(createGameStateFromLevel(sentryGateLvl));
    sgs = movePlayer(sgs, 'DOWN_LEFT'); // (2,1)
    sgs = movePlayer(sgs, 'DOWN_LEFT'); // (2,2)
    sgs = pushCrate(sgs, 'UP_LEFT'); // ящик -> (0,2), барьер открыт
    sgs = movePlayer(sgs, 'UP_RIGHT'); // (1,1)
    sgs = movePlayer(sgs, 'DOWN_RIGHT'); // (2,1)
    const sgsHit = movePlayer(sgs, 'UP_RIGHT'); // (2,0) прямо на катушке перед SENTRY@(3,0)!
    const sentryOnSpoolOk =
      sgsHit.status === 'DEFEAT' &&
      sgsHit.defeatReason === 'MONSTER_CAUGHT' &&
      sgsHit.threatAttackSource !== null &&
      sgsHit.threatAttackSource.monsterKind === 'SENTRY' &&
      stateKey(undoGame(sgsHit)) === stateKey(sgs);

    check(
      chaseSpoolCutOk &&
      chasePickupSideCutOk &&
      hunterSightThroughAndOnSpoolOk &&
      patrolCutsSpoolOk &&
      crateBlockedOnSpoolOnlyOk &&
      sentryOnSpoolOk,
      'сброшенная катушка не скрывает игрока от HUNTER/SENTRY и не блокирует погоню/PATROL (CABLE_CUT, ALERT->ATTACK, запрет ящика и Undo OK)',
    );
  }

  // 34) Новый порядок переключения мостика в редакторе `EDIT`:
  //     BRIDGE -> NONE (пропасть на 1-й тап) -> BARRIER A -> BARRIER B -> BARRIER C -> BRIDGE,
  //     инвариант `barriers ⊆ edges`, кодек `v: 2` и валидация.
  {
    const a: GridPos = { x: 0, y: 0 };
    const b: GridPos = { x: 1, y: 0 };
    const e0 = buildRectTestLevel(3, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 2, y: 1 },
    });
    const e1 = applyEditorEdgeToggle(e0, a, b); // BRIDGE -> NONE (1-й тап ставит пропасть)
    const e2 = applyEditorEdgeToggle(e1, a, b); // NONE -> BARRIER A
    const e3 = applyEditorEdgeToggle(e2, a, b); // BARRIER A -> BARRIER B
    const e4 = applyEditorEdgeToggle(e3, a, b); // BARRIER B -> BARRIER C
    const e5 = applyEditorEdgeToggle(e4, a, b); // BARRIER C -> BRIDGE
    const keyAB = makeEdgeKey(a, b);
    const decodedE2 = decodeLevel(encodeLevel(e2, 'edge-a')).data;

    const edgeOrderOk =
      getEdgeState(e0.edges, e0.barriers, a, b).kind === 'BRIDGE' &&
      getEdgeState(e1.edges, e1.barriers, a, b).kind === 'NONE' &&
      !e1.edges.includes(keyAB) &&
      getEdgeState(e2.edges, e2.barriers, a, b).kind === 'BARRIER' &&
      (getEdgeState(e2.edges, e2.barriers, a, b) as { kind: 'BARRIER'; channel: string }).channel === 'A' &&
      e2.edges.includes(keyAB) &&
      (getEdgeState(e3.edges, e3.barriers, a, b) as { kind: 'BARRIER'; channel: string }).channel === 'B' &&
      (getEdgeState(e4.edges, e4.barriers, a, b) as { kind: 'BARRIER'; channel: string }).channel === 'C' &&
      getEdgeState(e5.edges, e5.barriers, a, b).kind === 'BRIDGE' &&
      e5.barriers.length === 0 &&
      validateLevelForPlay(e1).valid &&
      validateLevelForPlay(decodedE2).valid &&
      getEdgeState(decodedE2.edges, decodedE2.barriers, a, b).kind === 'BARRIER';

    check(
      edgeOrderOk,
      'очередь переключения мостика в EDIT: BRIDGE -> NONE (1-й тап) -> A -> B -> C -> BRIDGE, инвариант barriers⊆edges и кодек OK',
    );
  }

  // 35) Ящики: двустороннее движение (PUSH вперёд + PULL назад по стрелке),
  //     согласование с `cablePath`, `spoolPos`, кнопками и полная обратимость `Undo`.
  {
    const cratePullLvl = buildRectTestLevel(5, 2, {
      playerStart: { x: 1, y: 0 },
      exitPos: { x: 4, y: 1 },
      crates: [{ id: 'c-pull', pos: { x: 2, y: 0 } }],
      pressurePlates: [{ pos: { x: 1, y: 0 }, channel: 'A' }],
    });
    const cp0 = createGameStateFromLevel(cratePullLvl);
    // Обычный свайп/ход (`movePlayer`) больше не толкает ящики; толчок выполняется только явно (`pushCrate`)
    const swipeIntoCrateBlocked = movePlayer(cp0, 'DOWN_RIGHT');
    const explicitPushForward = pushCrate(cp0, 'DOWN_RIGHT');
    const explicitPushUndo = undoGame(explicitPushForward);
    // С катушкой в руках тянуть ящик назад нельзя (шаг назад проложил бы кабель под ящик)
    const pullWithSpoolBlocked = pullCrate(cp0, 'UP_LEFT');
    const optsWithSpool = getAvailableCrateMoves(cp0);
    // Сброс катушки прямо на (1,0): на клетку со сброшенной катушкой ящик ставить тоже нельзя
    const cpDropOnCell = toggleSpool(cp0);
    const pullOntoSpoolBlocked = pullCrate(cpDropOnCell, 'UP_LEFT');

    // Прокладываем 1 м вниз (1,0)->(1,1), бросаем катушку на (1,1), идём на чистую (2,1)->(3,1)->(3,0)
    // и тянем ящик (2,0) назад вправо на (3,0), отходя на (4,0), затем откатываем Undo!
    let cp = movePlayer(cp0, 'DOWN_LEFT'); // (1,1), cable (1,0)-(1,1)
    cp = toggleSpool(cp); // катушка на (1,1)
    cp = movePlayer(cp, 'DOWN_RIGHT'); // (2,1)
    cp = movePlayer(cp, 'DOWN_RIGHT'); // (3,1)
    cp = movePlayer(cp, 'UP_RIGHT'); // (3,0) — чистая клетка справа от ящика (2,0), за спиной свободная (4,0)
    const optsClean = getAvailableCrateMoves(cp);
    const cpPulled = pullCrate(cp, 'DOWN_RIGHT'); // игрок (3,0)->(4,0), ящик (2,0)->(3,0)
    const cpUndoPull = undoGame(cpPulled);

    // А на клетку (1,0) с уже проложенным кабелем тянуть ящик (2,0) назад (игрок (1,0)->(0,0)) запрещено!
    let cpCable = movePlayer(cp0, 'DOWN_LEFT'); // (1,1), cable on (1,0)-(1,1)
    cpCable = toggleSpool(cpCable);
    cpCable = movePlayer(cpCable, 'UP_RIGHT'); // (1,0) поверх своего кабеля, слева свободная (0,0), справа ящик (2,0)
    const pullOntoCableBlocked = pullCrate(cpCable, 'UP_LEFT');

    const cratePushPullOk =
      swipeIntoCrateBlocked === cp0 &&
      explicitPushForward !== cp0 &&
      explicitPushForward.lastEvent === 'PUSHED_CRATE' &&
      samePos(explicitPushForward.crates[0].pos, { x: 3, y: 0 }) &&
      samePos(explicitPushForward.playerPos, { x: 2, y: 0 }) &&
      stateKey(explicitPushUndo) === stateKey(cp0) &&
      pullWithSpoolBlocked === cp0 &&
      optsWithSpool.length === 1 &&
      optsWithSpool[0].kind === 'PUSH' &&
      samePos(optsWithSpool[0].arrowPos, { x: 3, y: 0 }) &&
      pullOntoSpoolBlocked === cpDropOnCell &&
      pullOntoCableBlocked === cpCable &&
      // На (1,0) лежит кабель, поэтому PUSH влево на (1,0) заблокирован, а PULL вправо на (4,0) доступен
      !optsClean.some((o) => o.kind === 'PUSH' && samePos(o.arrowPos, { x: 1, y: 0 })) &&
      optsClean.some((o) => o.kind === 'PULL' && samePos(o.arrowPos, { x: 4, y: 0 })) &&
      cpPulled !== cp &&
      cpPulled.lastEvent === 'PULLED_CRATE' &&
      samePos(cpPulled.playerPos, { x: 4, y: 0 }) &&
      samePos(cpPulled.crates[0].pos, { x: 3, y: 0 }) &&
      stateKey(cpUndoPull) === stateKey(cp);

    check(
      cratePushPullOk,
      'ящики: движение вперёд и назад по стрелкам, запрет на cablePath/spoolPos/с катушкой и чистый Undo OK',
    );
  }

  // 36) Одноразовый радиопульт взлома монстров (`HACK_REMOTE`):
  //     работает только после подбора, по радиоканалу сквозь стены/пропасти, строго на 1 монстра,
  //     кодируется в `CABLIVERY:...` v2 (`hr`), работает в редакторе и откатывается через `Undo`.
  {
    const hackLvl = buildRectTestLevel(5, 3, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 4, y: 2 },
      hackRemotePos: { x: 1, y: 0 },
      walls: [
        { x: 2, y: 0 },
        { x: 2, y: 1 },
        { x: 2, y: 2 },
      ],
      monsters: [
        { id: 'hm-1', pos: { x: 4, y: 0 }, dir: 'UP_LEFT' },
        { id: 'hm-2', pos: { x: 4, y: 1 }, dir: 'UP_LEFT', kind: 'SENTRY' },
      ],
    });
    const decodedHack = decodeLevel(encodeLevel(hackLvl, 'hack-test')).data;
    const h0 = createGameStateFromLevel(decodedHack);
    // До подбора взлом недоступен
    const hackBeforePickup = useHackRemote(h0, { x: 4, y: 0 });
    const h1 = movePlayer(h0, 'DOWN_RIGHT'); // подбор радиопульта на (1,0)
    const radioTargets = getValidHackTargets(h1);
    const firstTargetPos = radioTargets[0]?.pos ?? { x: 4, y: 0 };
    const h2 = useHackRemote(h1, firstTargetPos); // взлом сквозь сплошную стену x=2!
    // Второй выстрел невозможен — пульт строго одноразовый
    const secondTargetPos = h2.monsters[0]?.pos ?? { x: 4, y: 1 };
    const h3SecondBlocked = useHackRemote(h2, secondTargetPos);
    // Undo откатывает ход подбора+взлома, полностью возвращая обоих монстров и пульт на пол
    const hUndo = undoGame(h2);

    // Проверка редактора: отказ без плитки, постановка на плитку и снятие HACK_REMOTE
    const ed0 = createBlankLevel(5, 5);
    const edNoTileHr = applyEditorTileTap(ed0, 'HACK_REMOTE', { x: 2, y: 2 });
    const edTiled = applyEditorTileTap(ed0, 'TILE', { x: 2, y: 2 });
    const edWithHr = applyEditorTileTap(edTiled, 'HACK_REMOTE', { x: 2, y: 2 });
    const edRemovedHr = applyEditorTileTap(edWithHr, 'HACK_REMOTE', { x: 2, y: 2 });

    const hackRemoteOk =
      samePos(decodedHack.hackRemotePos ?? null, { x: 1, y: 0 }) &&
      !h0.hasHackRemote &&
      getValidHackTargets(h0).length === 0 &&
      hackBeforePickup === h0 &&
      h1.hasHackRemote &&
      h1.hackRemotePos === null &&
      h1.lastEvent === 'HACK_REMOTE_PICKED' &&
      radioTargets.length === 2 &&
      !h2.hasHackRemote &&
      h2.monsters.length === 1 &&
      h2.lastEvent === 'MONSTER_HACKED' &&
      h2.lastEliminatedMonster !== null &&
      h3SecondBlocked === h2 &&
      hUndo.monsters.length === 2 &&
      !hUndo.hasHackRemote &&
      samePos(hUndo.hackRemotePos, { x: 1, y: 0 }) &&
      stateKey(hUndo) === stateKey(h0) &&
      edNoTileHr === ed0 &&
      samePos(edWithHr.hackRemotePos ?? null, { x: 2, y: 2 }) &&
      edRemovedHr.hackRemotePos === null;

    check(
      hackRemoteOk,
      'одноразовый радиопульт взлома (подбор, радиоканал сквозь стены, 1 цель, кодек v2, редактор и Undo) OK',
    );
  }

  // 37) Бонус невидимости на 2 хода («ниндзя», `INVISIBILITY`):
  //     подбор, двушаговая активация (`NONE -> ARMED -> ACTIVE`, `invisibilityTurnsLeft = 2`),
  //     проход мимо SENTRY/PATROL с кабелем без MONSTER_CAUGHT/CABLE_CUT, сохранение `ACTIVE`
  //     после 1-го хода и сброс после 2-го хода, кодек v2 (`inv`), редактор и Undo.
  {
    const ninjaLvl = buildRectTestLevel(5, 2, {
      playerStart: { x: 0, y: 0 },
      exitPos: { x: 4, y: 0 },
      invisibilityPos: { x: 1, y: 0 },
      monsters: [
        { id: 'nj-sentry', pos: { x: 2, y: 1 }, dir: 'UP_RIGHT', kind: 'SENTRY' },
        { id: 'nj-patrol', pos: { x: 3, y: 1 }, dir: 'UP_RIGHT' },
      ],
    });
    const decodedNinja = decodeLevel(encodeLevel(ninjaLvl, 'ninja-test')).data;
    const n0 = createGameStateFromLevel(decodedNinja);
    // До подбора активация не работает
    const nPreAct = stepInvisibilityActivation(n0);
    // Ход 1: подбор бонуса на (1,0)
    const n1 = movePlayer(n0, 'DOWN_RIGHT');
    // 1-й тап -> ARMED (чёрный контур вокруг игрока), 2-й тап -> ACTIVE (режим ниндзя на 2 хода)
    const nArmed = stepInvisibilityActivation(n1);
    const nActive = stepInvisibilityActivation(nArmed);
    // Ход 2 в режиме ниндзя (1-й ход действия): шаг на (2,0) прямо под прицелом SENTRY@(2,1) с кабелем ->
    // без MONSTER_CAUGHT и без CABLE_CUT, режим ACTIVE остаётся активным на второй ход!
    const nPassed = movePlayer(nActive, 'DOWN_RIGHT');
    // Ход 3 (2-й ход действия): проскакиваем на (3,0) мимо монстра -> режим сбрасывается после 2-го хода!
    const nPassed2 = movePlayer(nPassed, 'DOWN_RIGHT');
    const nUndo2 = undoGame(nPassed2);
    const nUndo1 = undoGame(nPassed);

    // Если без активации шагнуть на (2,0) — SENTRY@(2,1) немедленно атакует (DEFEAT)
    const nNoNinjaDefeat = movePlayer(n1, 'DOWN_RIGHT');

    // Проверка редактора: отказ без плитки, постановка на плитку и снятие INVISIBILITY
    const ed0 = createBlankLevel(5, 5);
    const edNoTileInv = applyEditorTileTap(ed0, 'INVISIBILITY', { x: 3, y: 3 });
    const edTiled = applyEditorTileTap(ed0, 'TILE', { x: 3, y: 3 });
    const edWithInv = applyEditorTileTap(edTiled, 'INVISIBILITY', { x: 3, y: 3 });
    const edRemovedInv = applyEditorTileTap(edWithInv, 'INVISIBILITY', { x: 3, y: 3 });

    const ninjaOk =
      samePos(decodedNinja.invisibilityPos ?? null, { x: 1, y: 0 }) &&
      !n0.hasInvisibility &&
      n0.invisibilityTurnsLeft === 0 &&
      nPreAct === n0 &&
      n1.hasInvisibility &&
      n1.invisibilityPos === null &&
      n1.invisibilityState === 'NONE' &&
      n1.invisibilityTurnsLeft === 0 &&
      n1.lastEvent === 'INVISIBILITY_PICKED' &&
      nArmed.invisibilityState === 'ARMED' &&
      nArmed.lastEvent === 'INVISIBILITY_ARMED' &&
      nActive.invisibilityState === 'ACTIVE' &&
      nActive.invisibilityTurnsLeft === 2 &&
      nActive.lastEvent === 'INVISIBILITY_ACTIVATED' &&
      nPassed.status === 'PLAYING' &&
      samePos(nPassed.playerPos, { x: 2, y: 0 }) &&
      !nPassed.hasInvisibility &&
      nPassed.invisibilityState === 'ACTIVE' &&
      nPassed.invisibilityTurnsLeft === 1 &&
      nPassed2.status === 'PLAYING' &&
      samePos(nPassed2.playerPos, { x: 3, y: 0 }) &&
      !nPassed2.hasInvisibility &&
      nPassed2.invisibilityState === 'NONE' &&
      nPassed2.invisibilityTurnsLeft === 0 &&
      nNoNinjaDefeat.status === 'DEFEAT' &&
      nNoNinjaDefeat.defeatReason === 'MONSTER_CAUGHT' &&
      !nUndo2.hasInvisibility &&
      nUndo2.invisibilityState === 'ACTIVE' &&
      nUndo2.invisibilityTurnsLeft === 1 &&
      stateKey(nUndo2) === stateKey(nPassed) &&
      nUndo1.hasInvisibility &&
      nUndo1.invisibilityState === 'ACTIVE' &&
      nUndo1.invisibilityTurnsLeft === 2 &&
      stateKey(nUndo1) === stateKey(nActive) &&
      edNoTileInv === ed0 &&
      samePos(edWithInv.invisibilityPos ?? null, { x: 3, y: 3 }) &&
      edRemovedInv.invisibilityPos === null;

    check(
      ninjaOk,
      'бонус невидимости на 2 хода «ниндзя» (подбор, ARMED->ACTIVE, проход мимо врагов без CABLE_CUT, сброс после 2-го хода, кодек v2 и Undo) OK',
    );
  }

  return okAll;
}

/**
 * Замеряет реальный объём данных уровней 20×20 (длина кода `CABLIVERY:...`, размер UTF-8 JSON
 * и оценка веса строки в PostgreSQL / Supabase `public.community_levels`) для пустой/разреженной,
 * средней и плотной застройки до и после `cropLevelToUsedBounds`.
 */
export function runGrid20StorageBenchmark(): void {
  const sampleUuid = '550e8400-e29b-41d4-a716-446655440000';
  const buildFromTileSet = (
    tileCoords: [number, number][],
    overrides: Partial<LevelData> = {},
  ): LevelData => {
    const set = new Set(tileCoords.map(([x, y]) => `${x},${y}`));
    const tiles: GridPos[] = tileCoords.map(([x, y]) => ({ x, y }));
    const edges: EdgeKey[] = [];
    for (const [x, y] of tileCoords) {
      if (set.has(`${x + 1},${y}`)) {
        edges.push(makeEdgeKey({ x, y }, { x: x + 1, y }));
      }
      if (set.has(`${x},${y + 1}`)) {
        edges.push(makeEdgeKey({ x, y }, { x, y: y + 1 }));
      }
    }
    return {
      width: 20,
      height: 20,
      tiles,
      edges,
      barriers: [],
      playerStart: tiles[0] ?? null,
      exitPos: tiles[tiles.length - 1] ?? null,
      exitChannel: null,
      portalGunPos: null,
      crates: [],
      walls: [],
      monsters: [],
      repeaters: [],
      spoolStands: [],
      pressurePlates: [],
      maxCableLength: null,
      hardcoreMode: false,
      unlimitedUndos: true,
      maxUndos: DEFAULT_MAX_UNDOS,
      ...overrides,
    };
  };

  // 1. Пустая/минимальная на холсте 20×20 (4 плитки в углу, с пустым полем вокруг)
  const minimalRaw = buildFromTileSet(
    [
      [8, 8],
      [9, 8],
      [8, 9],
      [9, 9],
    ],
    { playerStart: { x: 8, y: 8 }, exitPos: { x: 9, y: 9 } },
  );

  // 2. Разреженная 20×20 (периметр + коридор по диагонали = ~56 плиток на полный габарит 20×20)
  const sparseCoords: [number, number][] = [];
  for (let i = 0; i < 20; i += 1) sparseCoords.push([i, 0]);
  for (let j = 1; j < 20; j += 1) sparseCoords.push([19, j]);
  for (let i = 1; i < 19; i += 2) sparseCoords.push([i, i]);
  const sparseRaw = buildFromTileSet(sparseCoords, {
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 19, y: 19 },
    repeaters: [
      { x: 10, y: 0 },
      { x: 19, y: 10 },
    ],
    crates: [{ id: 's1', pos: { x: 5, y: 0 } }],
    portalGunPos: { x: 1, y: 0 },
    monsters: [{ id: 'sm1', pos: { x: 19, y: 5 }, dir: 'DOWN_LEFT' }],
  });

  // 3. Средняя 20×20 (сетка комнат и коридоров ~180 плиток)
  const mediumSet = new Set<string>();
  const mediumCoords: [number, number][] = [];
  const addMed = (x: number, y: number) => {
    const k = `${x},${y}`;
    if (!mediumSet.has(k)) {
      mediumSet.add(k);
      mediumCoords.push([x, y]);
    }
  };
  for (let y = 0; y < 20; y += 1) {
    for (let x = 0; x < 20; x += 1) {
      if (y % 4 === 0 || x % 5 === 0 || (x < 6 && y < 6) || (x > 13 && y > 13)) {
        addMed(x, y);
      }
    }
  }
  const mediumRaw = buildFromTileSet(mediumCoords, {
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 19, y: 19 },
    exitChannel: 'A',
    portalGunPos: { x: 2, y: 0 },
    barriers: [
      { key: makeEdgeKey({ x: 5, y: 0 }, { x: 6, y: 0 }), channel: 'A' },
      { key: makeEdgeKey({ x: 10, y: 4 }, { x: 11, y: 4 }), channel: 'B' },
      { key: makeEdgeKey({ x: 15, y: 12 }, { x: 16, y: 12 }), channel: 'C' },
      { key: makeEdgeKey({ x: 18, y: 19 }, { x: 19, y: 19 }), channel: 'A' },
    ],
    walls: [
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
      { x: 16, y: 16 },
      { x: 17, y: 16 },
      { x: 16, y: 17 },
    ],
    crates: [
      { id: 'mc1', pos: { x: 1, y: 4 } },
      { id: 'mc2', pos: { x: 5, y: 8 } },
      { id: 'mc3', pos: { x: 10, y: 12 } },
      { id: 'mc4', pos: { x: 15, y: 16 } },
    ],
    repeaters: [
      { x: 5, y: 0 },
      { x: 0, y: 12 },
      { x: 15, y: 4 },
      { x: 15, y: 19 },
    ],
    pressurePlates: [
      { pos: { x: 4, y: 4 }, channel: 'A' },
      { pos: { x: 10, y: 8 }, channel: 'B' },
      { pos: { x: 15, y: 8 }, channel: 'C' },
      { pos: { x: 18, y: 15 }, channel: 'A' },
    ],
    monsters: [
      { id: 'mm1', pos: { x: 10, y: 0 }, dir: 'DOWN_RIGHT' },
      { id: 'mm2', pos: { x: 5, y: 16 }, dir: 'UP_RIGHT' },
      { id: 'mm3', pos: { x: 19, y: 8 }, dir: 'DOWN_LEFT' },
    ],
    maxCableLength: 64,
    hardcoreMode: true,
  });

  // 4. Плотная 20×20 (все 400 плиток, все 760 рёбер, насыщена стенами/барьерами/объектами)
  const denseWalls: GridPos[] = [];
  for (let i = 2; i < 18; i += 2) {
    denseWalls.push({ x: i, y: 3 }, { x: i, y: 9 }, { x: i, y: 15 });
  }
  const denseRaw = buildRectTestLevel(20, 20, {
    playerStart: { x: 0, y: 0 },
    exitPos: { x: 19, y: 19 },
    exitChannel: 'C',
    portalGunPos: { x: 1, y: 0 },
    walls: denseWalls,
    barriers: [
      { key: makeEdgeKey({ x: 4, y: 0 }, { x: 5, y: 0 }), channel: 'A' },
      { key: makeEdgeKey({ x: 9, y: 0 }, { x: 10, y: 0 }), channel: 'B' },
      { key: makeEdgeKey({ x: 14, y: 0 }, { x: 15, y: 0 }), channel: 'C' },
      { key: makeEdgeKey({ x: 4, y: 6 }, { x: 5, y: 6 }), channel: 'A' },
      { key: makeEdgeKey({ x: 9, y: 6 }, { x: 10, y: 6 }), channel: 'B' },
      { key: makeEdgeKey({ x: 14, y: 6 }, { x: 15, y: 6 }), channel: 'C' },
      { key: makeEdgeKey({ x: 4, y: 12 }, { x: 5, y: 12 }), channel: 'A' },
      { key: makeEdgeKey({ x: 9, y: 12 }, { x: 10, y: 12 }), channel: 'B' },
      { key: makeEdgeKey({ x: 14, y: 12 }, { x: 15, y: 12 }), channel: 'C' },
      { key: makeEdgeKey({ x: 18, y: 19 }, { x: 19, y: 19 }), channel: 'C' },
    ],
    crates: Array.from({ length: 10 }, (_, i) => ({
      id: `dc${i}`,
      pos: { x: 1 + i, y: 5 },
    })),
    repeaters: Array.from({ length: 10 }, (_, i) => ({
      x: 1 + i,
      y: 11,
    })),
    pressurePlates: [
      { pos: { x: 1, y: 1 }, channel: 'A' },
      { pos: { x: 5, y: 1 }, channel: 'A' },
      { pos: { x: 9, y: 1 }, channel: 'B' },
      { pos: { x: 13, y: 1 }, channel: 'B' },
      { pos: { x: 1, y: 17 }, channel: 'C' },
      { pos: { x: 5, y: 17 }, channel: 'C' },
      { pos: { x: 9, y: 17 }, channel: 'A' },
      { pos: { x: 13, y: 17 }, channel: 'B' },
    ],
    monsters: [
      { id: 'dm1', pos: { x: 3, y: 7 }, dir: 'DOWN_RIGHT' },
      { id: 'dm2', pos: { x: 7, y: 7 }, dir: 'UP_LEFT' },
      { id: 'dm3', pos: { x: 11, y: 7 }, dir: 'DOWN_RIGHT' },
      { id: 'dm4', pos: { x: 3, y: 13 }, dir: 'UP_RIGHT' },
      { id: 'dm5', pos: { x: 11, y: 13 }, dir: 'DOWN_LEFT' },
      { id: 'dm6', pos: { x: 17, y: 17 }, dir: 'UP_LEFT' },
    ],
    maxCableLength: 180,
    hardcoreMode: true,
  });

  const cases: { readonly name: string; readonly level: LevelData }[] = [
    { name: 'Пустая/минимальная 20×20 (4 плитки)', level: minimalRaw },
    { name: 'Разреженная 20×20 (~48 плиток)', level: sparseRaw },
    { name: 'Средняя 20×20 (~179 плиток)', level: mediumRaw },
    { name: 'Плотная 20×20 (400 плиток, 760 рёбер)', level: denseRaw },
  ];

  const utf8ByteLength = (str: string): number => {
    let bytes = 0;
    for (let i = 0; i < str.length; i += 1) {
      const code = str.charCodeAt(i);
      if (code <= 0x7f) bytes += 1;
      else if (code <= 0x7ff) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff) {
        bytes += 4;
        i += 1;
      } else bytes += 3;
    }
    return bytes;
  };

  console.log('\n=== Замер объёма уровней 20×20 (CABLIVERY:... / БД / AsyncStorage) ===');
  for (const c of cases) {
    const rawCode = encodeLevel(c.level, sampleUuid);
    const cropped = cropLevelToUsedBounds(c.level);
    const croppedCode = encodeLevel(cropped, sampleUuid);
    const rawJsonBytes = utf8ByteLength(
      decodeBase64ToUtf8(rawCode.slice('CABLIVERY:'.length)),
    );
    const croppedJsonBytes = utf8ByteLength(
      decodeBase64ToUtf8(croppedCode.slice('CABLIVERY:'.length)),
    );
    const rawLevelJsonBytes = utf8ByteLength(JSON.stringify(c.level));
    // Оценка строки в PostgreSQL (tuple header 24B + id 16B + title 37B + ints/timestamps ~32B + level_code)
    const pgRowEstimateBytes = 109 + utf8ByteLength(croppedCode);

    console.log(
      [
        `• ${c.name}`,
        `  tiles=${c.level.tiles.length}, edges=${c.level.edges.length}, cropped=${cropped.width}×${cropped.height}`,
        `  до обрезки:  CABLIVERY=${rawCode.length} симв. (compact JSON=${rawJsonBytes} Б, raw LevelData JSON=${rawLevelJsonBytes} Б)`,
        `  после обр.:  CABLIVERY=${croppedCode.length} симв. (compact JSON=${croppedJsonBytes} Б, оценка строки Postgres≈${pgRowEstimateBytes} Б / ${(pgRowEstimateBytes / 1024).toFixed(2)} КБ)`,
      ].join('\n'),
    );
  }
}

function main(): void {
  const arg = process.argv[2];
  let allPassed = true;

  if (arg === '--benchmark-20x20') {
    runGrid20StorageBenchmark();
    return;
  }

  if (arg && arg !== '--existing-campaign' && arg.includes('CABLIVERY:')) {
    allPassed = verifyRawCodecString(arg);
  } else {
    if (!verifyEngineMechanicsAndUndo()) {
      allPassed = false;
    }
    if (CAMPAIGN_LEVELS.length !== EXPECTED_CAMPAIGN_COUNT) {
      console.log(
        `✗ В CAMPAIGN_LEVELS ${CAMPAIGN_LEVELS.length} этапов, ожидалось ${EXPECTED_CAMPAIGN_COUNT}`,
      );
      allPassed = false;
    }
    CAMPAIGN_LEVELS.forEach((stage, index) => {
      if (!verifyCampaignStage(stage, index)) {
        allPassed = false;
      }
    });
  }

  console.log(
    allPassed
      ? `\nИтог: ВСЕ ${CAMPAIGN_LEVELS.length} ЭТАПОВ КАМПАНИИ И МОДУЛЬНЫЕ ПРОВЕРКИ ЯДРА ПРОЙДЕНЫ ✓`
      : '\nИтог: ЕСТЬ ОШИБКИ ✗',
  );
  if (!allPassed) process.exitCode = 1;
}

main();
