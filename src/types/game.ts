/**
 * Доменные типы Cablivery.
 *
 * Модуль не зависит от React и UI-компонентов и задаёт единый контракт между:
 * - чистым игровым ядром (`src/core/*`),
 * - локальным хранилищем и сериализацией (`src/storage/*`, `src/core/levelCodec.ts`),
 * - изометрическим рендерером и экраном студии (`src/components/*`, `src/screens/*`).
 */

/** Режим работы студии: конструктор уровня (`EDIT`) или прохождение (`PLAY`). */
export type StudioMode = 'EDIT' | 'PLAY';

/** Источник текущей загруженной сессии уровня. */
export type LevelSource = 'local' | 'community' | 'campaign';

/** Статус фонового автосохранения черновика в локальную библиотеку. */
export type SaveIndicatorState = 'IDLE' | 'SAVING' | 'SAVED';

/** Поддерживаемые языки локализации интерфейса. */
export type AppLanguage = 'ru' | 'en';

/** Тема оформления внешней оболочки приложения (доска `IsoBoard` всегда остаётся светлой). */
export type ThemeMode = 'light' | 'dark';

/** Канонические идентификаторы этапов сюжетной кампании Cablivery (ключи словаря локализации). */
export type CampaignStageId =
  | 'campaign-01'
  | 'campaign-02'
  | 'campaign-03'
  | 'campaign-04'
  | 'campaign-05'
  | 'campaign-06'
  | 'campaign-07'
  | 'campaign-08'
  | 'campaign-09'
  | 'campaign-10'
  | 'campaign-11'
  | 'campaign-12'
  | 'campaign-13'
  | 'campaign-14'
  | 'campaign-15'
  | 'campaign-16'
  | 'campaign-17'
  | 'campaign-18'
  | 'campaign-19'
  | 'campaign-20'
  | 'campaign-21'
  | 'campaign-22'
  | 'campaign-23'
  | 'campaign-24'
  | 'campaign-25'
  | 'campaign-26'
  | 'campaign-27'
  | 'campaign-28'
  | 'campaign-29'
  | 'campaign-30'
  | 'campaign-31'
  | 'campaign-32'
  | 'campaign-33'
  | 'campaign-34'
  | 'campaign-35';

/**
 * Четыре ортогональных направления на изометрической сетке.
 * Названия соответствуют экранным диагоналям, вдоль которых идут оси сетки:
 * - `UP_LEFT`    -> (-1,  0)
 * - `UP_RIGHT`   -> ( 0, -1)
 * - `DOWN_RIGHT` -> (+1,  0)
 * - `DOWN_LEFT`  -> ( 0, +1)
 */
export type GridDirection = 'UP_LEFT' | 'UP_RIGHT' | 'DOWN_RIGHT' | 'DOWN_LEFT';

/** Целочисленные координаты клетки на сетке уровня (`0 <= x < width`, `0 <= y < height`). */
export interface GridPos {
  readonly x: number;
  readonly y: number;
}

/** Размеры прямоугольной сетки в клетках (`cols × rows`). */
export interface GridDimensions {
  readonly cols: number;
  readonly rows: number;
}

/**
 * Канонический строковый ключ ребра между двумя соседними клетками вида `"x1,y1-x2,y2"`,
 * где первая точка лексикографически меньше либо равна второй (`makeEdgeKey`).
 */
export type EdgeKey = string;

/** Идентификатор сигнального канала для связи нажимных кнопок с барьерами и выходом EXIT. */
export type SignalChannel = 'A' | 'B' | 'C';

/** Состояние перехода между двумя соседними плитками пола. */
export type EdgeState =
  | { readonly kind: 'NONE' }
  | { readonly kind: 'BRIDGE' }
  | { readonly kind: 'BARRIER'; readonly channel: SignalChannel };

/** Управляемое заграждение (шлагбаум) на мостике между двумя соседними плитками. */
export interface BarrierEdge {
  readonly key: EdgeKey;
  readonly channel: SignalChannel;
}

/** Нажимная плита (кнопка), активирующая указанный сигнальный канал при удержании весом. */
export interface PressurePlate {
  readonly pos: GridPos;
  readonly channel: SignalChannel;
}

/** Стадия активации бонуса невидимости на 1 ход («ниндзя»): не выбран / чёрный контур / режим ниндзя. */
export type InvisibilityState = 'NONE' | 'ARMED' | 'ACTIVE';

/** Подвижный деревянный ящик (Sokoban-механика: толкается игроком, удерживает кнопки, телепортируется). */
export interface CrateEntity {
  readonly id: string;
  readonly pos: GridPos;
}

/** Тип поведения монстра-бага: патрульный (`PATROL`), охотник (`HUNTER`) или стационарный часовой (`SENTRY`). */
export type MonsterKind = 'PATROL' | 'HUNTER' | 'SENTRY';

/** Подмножество врагов с единой фронтальной атакой `ALERT → ATTACK` и устранением сбоку/сзади. */
export type TacticalThreatKind = Exclude<MonsterKind, 'PATROL'>;

/**
 * Монстр-баг:
 * - `PATROL` ходит по прямой, разворачивается от преград, замирает без кружения при запирании
 *   и после снятия блокировки делает первый шаг на следующий ход;
 * - `HUNTER` неподвижно следит в одном направлении `dir` на 1–2 клетки: на дистанции 1 сразу
 *   запускает единую реакцию `ALERT → ATTACK` (`DEFEAT`), на дистанции 2 активируется и со
 *   следующего хода преследует игрока по следу `chaseTrail`; при подходе сбоку/сзади уничтожается;
 * - `SENTRY` (часовой) не ходит по полю, контролирует соседнюю клетку в направлении `dir`
 *   (единая реакция `ALERT → ATTACK` → `DEFEAT`) и уничтожается при подходе сбоку/сзади.
 */
export interface MonsterEntity {
  readonly id: string;
  readonly pos: GridPos;
  readonly dir: GridDirection;
  /** Тип поведения (по умолчанию `'PATROL'` для полной обратной совместимости старых кодов). */
  readonly kind?: MonsterKind;
  /** Только для `HUNTER` в режиме `PLAY`: активен ли режим преследования. */
  readonly isAlerted?: boolean;
  /** Только для `HUNTER` в режиме `PLAY`: упорядоченный след клеток маршрута преследования (без текущей `pos`). */
  readonly chaseTrail?: readonly GridPos[];
  /** Только для `PATROL` в режиме `PLAY`: заперт ли баг со всех сторон (освободившись, стартует со следующего хода). */
  readonly isStalled?: boolean;
}

/** Промежуточный коммутационный узел-репитер в режиме `PLAY`. */
export interface RepeaterNode {
  readonly id: string;
  readonly pos: GridPos;
  readonly isConnected: boolean;
}

/** Цвет портала для многоразовой портальной пушки. */
export type PortalColor = 'ORANGE' | 'BLUE';

/** Активная пара порталов на поле (схлопывается после одной телепортации сущности). */
export interface PortalPair {
  readonly orange: GridPos | null;
  readonly blue: GridPos | null;
}

/** Один наземный сегмент проложенного кабеля между соседними клетками. */
export interface CableSegment {
  readonly from: GridPos;
  readonly to: GridPos;
}

/**
 * Полное описание геометрии и объектов уровня (редактируемое в `EDIT` и сериализуемое в `CABLIVERY:...`).
 *
 * Инварианты структуры:
 * - Все массивы коллекций обязательны (пустые массивы вместо `undefined`).
 * - Ключ каждого барьера из `barriers` обязательно присутствует в `edges` (барьер всегда стоит на мостике).
 * - Неподвижные стены (`walls`) и подвижные ящики (`crates`) разделены: стены статичны и визуально
 *   автосоединяются в единые блоки, а ящики участвуют в физике толкания и истории ходов.
 */
export interface LevelData {
  readonly width: number;
  readonly height: number;
  readonly tiles: GridPos[];
  readonly edges: EdgeKey[];
  readonly barriers: BarrierEdge[];
  readonly playerStart: GridPos | null;
  readonly exitPos: GridPos | null;
  readonly exitChannel: SignalChannel | null;
  readonly portalGunPos: GridPos | null;
  /** Позиция одноразового радиопульта взлома монстра (опционально для обратной совместимости). */
  readonly hackRemotePos?: GridPos | null;
  /** Позиция бонуса невидимости на 1 ход «ниндзя» (опционально для обратной совместимости). */
  readonly invisibilityPos?: GridPos | null;
  readonly crates: CrateEntity[];
  readonly walls: GridPos[];
  readonly monsters: MonsterEntity[];
  readonly repeaters: GridPos[];
  readonly spoolStands: GridPos[];
  readonly pressurePlates: PressurePlate[];
  readonly maxCableLength: number | null;
  readonly hardcoreMode: boolean;
  /** Разрешены ли безлимитные отмены ходов (`Undo`) в режиме `PLAY`. */
  readonly unlimitedUndos: boolean;
  /** Лимит отмен ходов за раунд, действующий при `unlimitedUndos === false` (`0..999`). */
  readonly maxUndos: number;
}

/** Статус текущей игровой сессии в режиме `PLAY`. */
export type GameStatus = 'PLAYING' | 'VICTORY' | 'DEFEAT';

/** Причина поражения: прямой контакт с монстром-багом либо перекушенный им кабель/муфта/катушка. */
export type DefeatReason = 'MONSTER_CAUGHT' | 'CABLE_CUT';

/** Источник единой реакции `ALERT → ATTACK` (часовой `SENTRY` или охотник `HUNTER` на контролируемой соседней клетке). */
export interface ThreatAttackSource {
  readonly monsterId: string;
  readonly monsterKind: TacticalThreatKind;
  readonly from: GridPos;
  readonly target: GridPos;
}

/** Данные только что уничтоженного врага (сбоку/сзади либо радиопультом взлома) для эффекта голограммы. */
export interface EliminatedMonsterInfo {
  readonly id: string;
  readonly pos: GridPos;
  readonly dir: GridDirection;
  readonly kind: MonsterKind;
  readonly turn: number;
}

/** Событие последнего действия в `PLAY` (используется для контекстных подсказок интерфейса). */
export type GameStepEvent =
  | 'INIT'
  | 'MOVED'
  | 'PUSHED_CRATE'
  | 'PULLED_CRATE'
  | 'ENEMY_ELIMINATED'
  | 'TELEPORTED_PLAYER'
  | 'TELEPORTED_CRATE'
  | 'PORTAL_PLACED'
  | 'PORTAL_GUN_PICKED'
  | 'HACK_REMOTE_PICKED'
  | 'MONSTER_HACKED'
  | 'INVISIBILITY_PICKED'
  | 'INVISIBILITY_ARMED'
  | 'INVISIBILITY_ACTIVATED'
  | 'SPOOL_DROPPED'
  | 'SPOOL_PICKED'
  | 'EXIT_LOCKED_REPEATERS'
  | 'EXIT_LOCKED_CHANNEL'
  | 'EXIT_WITHOUT_SPOOL'
  | 'UNDO';

/**
 * Снимок изменяемой части состояния раунда для пошагового стека `Undo`.
 * Статичная геометрия уровня (`tiles`, `edges`, `walls`, `spoolStands` и т.д.) сюда не дублируется.
 */
export interface GameSnapshot {
  readonly playerPos: GridPos;
  readonly crates: CrateEntity[];
  readonly monsters: MonsterEntity[];
  readonly repeaters: RepeaterNode[];
  readonly portals: PortalPair;
  readonly hasPortalGun: boolean;
  readonly portalGunPos: GridPos | null;
  readonly hasHackRemote: boolean;
  readonly hackRemotePos: GridPos | null;
  readonly hasInvisibility: boolean;
  readonly invisibilityPos: GridPos | null;
  readonly invisibilityState: InvisibilityState;
  /** Сколько ходов активной невидимости «ниндзя» осталось (2 при активации → 1 после 1-го хода → 0 после 2-го). */
  readonly invisibilityTurnsLeft: number;
  readonly hasSpool: boolean;
  readonly spoolPos: GridPos | null;
  readonly cablePath: CableSegment[];
  readonly cableJacks: GridPos[];
  readonly cableLength: number;
  readonly status: GameStatus;
  readonly defeatReason: DefeatReason | null;
  readonly turnCount: number;
  readonly lastEvent: GameStepEvent;
}

/** Полное состояние активного раунда в режиме `PLAY` (статичная карта + динамический снимок + стек `history`). */
export interface GameState extends GameSnapshot {
  readonly width: number;
  readonly height: number;
  readonly tiles: GridPos[];
  readonly edges: EdgeKey[];
  readonly barriers: BarrierEdge[];
  readonly walls: GridPos[];
  readonly spoolStands: GridPos[];
  readonly pressurePlates: PressurePlate[];
  readonly playerStart: GridPos | null;
  readonly exitPos: GridPos | null;
  readonly exitChannel: SignalChannel | null;
  readonly maxCableLength: number | null;
  readonly hardcoreMode: boolean;
  readonly unlimitedUndos: boolean;
  readonly maxUndos: number;
  /**
   * Счётчик уже израсходованных отмен ходов в текущем раунде.
   * Хранится вне `GameSnapshot`, чтобы сам откат `Undo` не сбрасывал счётчик попыток.
   */
  readonly undosUsed: number;
  /** Активный источник единой реакции `ALERT → ATTACK` (сбрасывается при `Undo` / `RESTART` / новом ходе). */
  readonly threatAttackSource: ThreatAttackSource | null;
  /** Только что устранённый сбоку/сзади `SENTRY` или `HUNTER` для анимации голограммы (вне `GameSnapshot`). */
  readonly lastEliminatedMonster: EliminatedMonsterInfo | null;
  readonly history: GameSnapshot[];
}

/** Доступное действие перемещения соседнего деревянного ящика (толчок вперёд или откат назад). */
export interface CrateMoveOption {
  readonly kind: 'PUSH' | 'PULL';
  readonly crateId: string;
  readonly cratePos: GridPos;
  readonly direction: GridDirection;
  readonly arrowPos: GridPos;
}

/** Дискретные действия игрока в режиме `PLAY` (удобно для редьюсерного вызова `applyGameAction`). */
export type GameAction =
  | { readonly type: 'MOVE'; readonly direction: GridDirection }
  | { readonly type: 'PUSH_CRATE'; readonly direction: GridDirection }
  | { readonly type: 'PULL_CRATE'; readonly direction: GridDirection }
  | { readonly type: 'PLACE_PORTAL'; readonly color: PortalColor; readonly target: GridPos }
  | { readonly type: 'USE_HACK_REMOTE'; readonly target: GridPos }
  | { readonly type: 'STEP_INVISIBILITY' }
  | { readonly type: 'TOGGLE_SPOOL' }
  | { readonly type: 'UNDO' }
  | { readonly type: 'RESTART'; readonly level: LevelData };

/** Инструменты нижней палитры конструктора уровней (`EDIT`). */
export type EditorTool =
  | 'TILE'
  | 'EDGE'
  | 'PLAYER'
  | 'EXIT'
  | 'REPEATER'
  | 'BUTTON'
  | 'PORTAL_GUN'
  | 'HACK_REMOTE'
  | 'INVISIBILITY'
  | 'CRATE'
  | 'WALL'
  | 'MONSTER'
  | 'HUNTER'
  | 'SENTRY';

/** Запись уровня в локальном хранилище `AsyncStorage`. */
export interface StoredLevel {
  readonly id: string;
  readonly title: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  /** Пройден ли уровень до победы (`VICTORY`) в `PLAY` после последнего сохранения/редактирования. */
  readonly verifiedForPublish?: boolean;
  readonly data: LevelData;
}

/** Снимок текущего редактируемого черновика для отложенного автосохранения и экспорта. */
export type LevelDraftSnapshot = Pick<StoredLevel, 'id' | 'title' | 'data'>;

/** Запись одного этапа сюжетной кампании Cablivery (геометрия + локализуемый ключ). */
export interface CampaignLevelEntry {
  readonly id: CampaignStageId;
  readonly order: number;
  readonly data: LevelData;
}

/** Сохранённый прогресс последовательного прохождения сюжетной кампании. */
export interface CampaignProgress {
  readonly completedLevelIds: readonly string[];
  readonly currentLevelId: string | null;
  /**
   * Флаг активного повторного прохождения после 100% завершения кампании («Пройти заново»):
   * пока он `true`, стартовый экран показывает актуальный этап повторного прохождения
   * (`01 → 02 → ... → 35`) и кнопку «Продолжить», пока финальный этап не будет пройден вновь.
   */
  readonly replayInProgress?: boolean;
}

/** Коды причин, по которым черновик уровня ещё нельзя запустить в режиме `PLAY`. */
export type LevelValidationReasonCode =
  | 'NO_TILES'
  | 'NO_PLAYER_START'
  | 'NO_EXIT'
  | 'INVALID_MAX_UNDOS';

/** Результат проверки готовности уровня перед запуском режима `PLAY`. */
export interface LevelValidationResult {
  readonly valid: boolean;
  readonly reasonCode?: LevelValidationReasonCode;
  readonly reason?: string;
}

/** Типизированные коды ошибок декодирования строки шаринга `CABLIVERY:...`. */
export type LevelDecodeErrorCode =
  | 'EMPTY_CODE'
  | 'EMPTY_BASE64'
  | 'INVALID_BASE64'
  | 'INVALID_UTF8'
  | 'INVALID_JSON'
  | 'INVALID_FORMAT'
  | 'UNSUPPORTED_VERSION';

/** Код ошибки формы импорта уровня (известный код кодека либо непредвиденный сбой). */
export type ImportDecodeErrorCode = LevelDecodeErrorCode | 'UNKNOWN';

/** Общие параметры форматирования строки метаданных карточки уровня (библиотека / сообщество). */
export interface LevelCardMetaParams {
  readonly width: number;
  readonly height: number;
  readonly tilesCount: number;
  readonly repeatersCount: number;
  readonly maxCable: number | null;
  readonly formattedDate: string;
}

/** Режим сортировки и фильтрации каталога уровней сообщества: «Новые», «Топ» или «Избранное». */
export type CommunitySortMode = 'NEW' | 'TOP' | 'FAVORITES';

/** Вкладка единого окна выбора уровней. */
export type LevelsHubTab = 'CAMPAIGN' | 'MY_LEVELS' | 'COMMUNITY';

/** Коды ошибок при обращении к облачному каталогу комьюнити (Supabase). */
export type CommunityErrorCode =
  | 'NOT_CONFIGURED'
  | 'TIMEOUT_OR_PAUSED'
  | 'NETWORK_ERROR'
  | 'LEVEL_NOT_FOUND'
  | 'INVALID_TITLE'
  | 'INVALID_LEVEL'
  | 'CORRUPTED_LEVEL'
  | 'ALREADY_VOTED'
  | 'SERVER_ERROR';

/**
 * Десериализованная карточка уровня из таблицы `public.community_levels`,
 * обогащённая проверенным `LevelData`, счётчиками лайков и уникальных прохождений,
 * рейтингом `score` (`likesCount + completionsCount`) и порядковым номером `levelNumber` из БД.
 */
export interface CommunityLevel {
  readonly id: string;
  readonly rpcId: string | number;
  /** Порядковый номер карты из колонки `level_number` в БД (`#1`, `#2`, ...). */
  readonly levelNumber: number | null;
  readonly levelCode: string;
  /** Проверенная геометрия уровня; `null`, если запись в БД повреждена или не прошла валидацию. */
  readonly levelData: LevelData | null;
  /** `true`, если `level_code` и структура уровня прошли безопасную валидацию (`2..20`, координаты, старт/выход). */
  readonly isValid: boolean;
  readonly gridCols: number;
  readonly gridRows: number;
  readonly likesCount: number;
  readonly completionsCount: number;
  readonly score: number;
  readonly createdAt: string;
}

/** Срез метаданных активного открытого уровня сообщества для обновления лайков и прохождений. */
export type ActiveCommunityMeta = Pick<
  CommunityLevel,
  'id' | 'rpcId' | 'likesCount' | 'completionsCount'
>;
