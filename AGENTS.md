This is an Expo/React Native mobile application (**Cablivery** — an isometric cable-routing puzzle game and level studio in Swiss minimalism style). Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck (or ./node_modules/.bin/tsc --noEmit in sandboxed environments)
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Engine & campaign verification (compiles `scripts/verifyCampaign.ts` + `src/core` and runs all 33 engine/Undo/progression unit assertions + all 35 campaign stages):

```bash
./node_modules/.bin/tsc -p scripts/tsconfig.json --ignoreDeprecations 6.0 --outDir /tmp/cablivery_verify
node /tmp/cablivery_verify/scripts/verifyCampaign.js
node /tmp/cablivery_verify/scripts/verifyCampaign.js --benchmark-20x20
```

Run lint (if configured), typecheck (`tsc --noEmit`), and `verifyCampaign.js` before declaring any task done.

## Navigation & Routing

- Cablivery currently runs as a self-contained single-screen studio (`index.ts` → `App.tsx` → `src/screens/GameStudioScreen.tsx`) with a startup screen (`StartScreenView`), an in-session menu (`AppMenuModal`), and unified modal sheets (`ModalShell`) for levels (`LevelsHubModal`), settings, achievements, sharing, and import.
- If multi-screen navigation is introduced in the future, use **Expo Router** for all navigation: routes live in `src/app/` (`_layout.tsx` files define navigators), keeping non-route code (components, hooks, core, storage) outside `src/app/`, and importing `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

---

## Контекст и архитектура Cablivery

### Слои приложения
1. **`src/types/game.ts`** — единая доменная модель без зависимостей от React и UI. Статичные стены (`walls: GridPos[]`) и подвижные деревянные ящики (`crates: CrateEntity[]`) строго разделены; юниты-угрозы различаются по `kind?: 'PATROL' | 'HUNTER' | 'SENTRY'` с полями состояния (`isAlerted`, `chaseTrail`, `isStalled`). В `LevelData` заданы `unlimitedUndos: boolean` и `maxUndos: number`, а в `GameState` хранятся `undosUsed`, `threatAttackSource` и `lastEliminatedMonster` (вне `GameSnapshot`). `StoredLevel.verifiedForPublish` фиксирует прохождение после последнего сохранения.
2. **`src/theme/`** — дизайн-система:
   - `swissTheme.ts` — неизменяемая светлая палитра доски (`BOARD_COLORS` / `SWISS_COLORS`), каналы `A / B / C`, состояния `HUNTER`/`SENTRY` и цветовые темы оболочки `LIGHT_SHELL_THEME` / `DARK_SHELL_THEME`;
   - `typography.ts` — шкала размеров, весов, межбуквенных интервалов и текстовых пресетов `TYPOGRAPHY`;
   - `spacing.ts` — отступы `SPACING`, `GAP`, единые высоты контролов `CONTROL_HEIGHTS` и горизонтальные паддинги `CONTROL_PADDING_X`;
   - `surfaces.ts` — радиусы `RADII`, толщины рамок `BORDERS`, `INTERACTION` и тени `getShellElevation`.
3. **`src/components/ui/`** — библиотека переиспользуемых примитивов оболочки (`types.ts`, `UiButton`, `UiIconButton`, `UiChip`, `UiBadge`, `UiCard`, `UiTextInput`, `UiSection`), на которой построены `ModalShell`, `StudioHeader` (иконка-кнопки единой толщины `ACTION_ICON_STROKE_WIDTH`), `PlayDeck`/`OutcomeCard`, `EditPalette`, секции `LevelsHubModal` и модальные окна.
3. **`src/i18n/`** — `AppPreferencesContext` и строго симметричные словари `RU / EN` (`translations.ts`).
4. **`src/core/`** — чистое детерминированное ядро на TypeScript (нулевая связность с React/RN):
   - `grid.ts` — константы сетки (`MIN_GRID_SIZE = 4`, `MAX_GRID_SIZE = 20`), диагональные векторы направлений, канонические ключи рёбер `makeEdgeKey`.
   - `rules.ts` — запросы занятости клеток, логика каналов `A/B/C` («ИЛИ» / `some`), проходимость рёбер/барьеров, свободный сброс катушки (`canDropSpool`), лимит отмен (`canUndoGame`, `getRemainingUndos`, `isUndoLimitExhausted`, `normalizeMaxUndos`), проходимость репитеров для ящиков (`isCellBlockedForCrate`), правила охотников (`findHunterDetectionPath`, `getVisibleHunterTrail`), правила сервера `EXIT` (`isExitUnlocked`, `isExitCoveredByEntity`, `isExitServerEmerged`), трассировка лучей `Tunnel Gun` и валидация уровня.
   - `monsterEngine.ts` — инициализация багов для раунда (`initializeMonstersForPlay`) и фаза 3 хода (`stepMonstersPhase`): патрульные баги `PATROL` с мгновенным разворотом на `180°` при встрече с препятствием/границей (без потери хода и без кружения в тупике, с отложенным выходом из `isStalled`), охотники `HUNTER` с односторонней слежкой, активацией на ход вперёд и преследованием по следу `chaseTrail`, проверки `MONSTER_CAUGHT / CABLE_CUT`.
   - `turnEngine.ts` — пошаговый движок (`movePlayer`), закрытие непарных порталов (`clearUnpairedPortalAt`), свободный сброс/подбор катушки (`toggleSpool`), выстрелы порталами (`placePortal`) и стек `Undo` (`extractSnapshot` / `undoGame` с контролем `canUndoGame` и монотонным `undosUsed`).
   - `gridBounds.ts` — вычисление занятых границ, сдвиг координат (`shiftLevelCoordinates`), обрезка карты (`cropLevelToUsedBounds`), нормализация с буфером `+1` (`normalizeLevelWithExpansionMargin`) и безопасный ресайз сетки (`resizeLevelGridSafe`, `ensureEditorWorkspaceGrid`).
   - `levelEditor.ts` — чистые операции конструктора `EDIT` (12 инструментов в сетке 4×3, поворот `PATROL`/`HUNTER`/`SENTRY` на 90°, постановка ящика поверх `EXIT` без удаления сервера, автосоединение мостиков, авторасширение сетки по краям/углам до `20×20`, настройка политики отмен `setLevelUnlimitedUndos` / `setLevelMaxUndos`); реэкспортирует функции из `gridBounds.ts`.
   - `starterLevel.ts`, `campaignLevels.ts` и `campaignProgression.ts` — фабрики пустого/демо-уровня, 35 этапов сюжетной кампании (документация — в [`docs/levels/`](./docs/levels/README.md)) и чистые правила последовательной GO-прогрессии (`isCampaignStageUnlocked`, `getVisibleCampaignStages`, `resolveTargetCampaignStage`).
   - `levelCodec.ts` — компактный кодек шаринга `CABLIVERY:<Base64>` формата `v: 2` (`LEVEL_CODEC_VERSION = 2`, обязательные поля `uu` / `mu`) с собственным `UTF-8 <-> Base64` (для совместимости с Hermes без `btoa`/`Buffer`) и `sanitizeLevelData` (включая `HUNTER` и ящик на `EXIT`).
5. **`src/storage/`** — локальные хранилища на `AsyncStorage`:
   - `levelStorage.ts` — библиотека `@cablivery_levels` с последовательной очередью транзакций `storageQueue` и верификацией публикации `markLevelVerifiedForPublish`;
   - `campaignStorage.ts`, `achievementsStorage.ts`, `preferencesStorage.ts` — прогресс кампании (включая повторное прохождение), счётчики достижений и настройки языка/темы.
6. **`src/services/`** — `supabaseClient.ts` и `communityService.ts` (облачный каталог `public.community_levels`, публикация с нормализацией `normalizeLevelWithExpansionMargin` без свободного названия, порядковая нумерация `level_number` `#1/#2` от БД, лайки, счётчик прохождений, локальные отметки и парсер deep-link `parseCommunityLevelDeepLink` для `cablivery://community/<id>`).
7. **`src/components/board/`** и **`src/components/preview/`** — изометрический SVG-движок:
   - `isoMath.ts` — прямая и обратная проекция 2:1 (`gridToWorld`, `worldToGrid`, `screenPointToIsoGrid`), диапазон зума `MIN_ZOOM = 0.25 .. MAX_ZOOM = 1.25`, расчёт габаритов диорамы и геометрии кубов/пазов.
   - `sceneGraph.ts` — Z-сортировка нижнего и верхнего слоёв (`sortByIsoDepth`, `buildGroundRenderItems`, `buildElevatedRenderItems`), полуклеточная решётка `2×` для автосоединения стен (`buildWallSubBlocks`), выдвижной сервер `EXIT_SERVER`, свободно оставленная катушка `DROPPED_SPOOL` и монтажные линии `EDIT`.
   - `useIsoCamera.ts` — атомарное состояние камеры (`{ zoom, x, y }`), зум и панорама 2 пальцами без скачка при отпускании (`onTouchesUp` / `numberOfPointers !== 2`), автоследование в `PLAY`, синхронная компенсация сдвига сетки в `EDIT` и композиция жестов `react-native-gesture-handler`.
   - `useMechanismAnim.ts` — плавная `requestAnimationFrame`-интерполяция нажатия кнопок, опускания барьеров и выезда сервера `EXIT` из-под земли.
   - `entities/` — выделенные векторные подмодули сущностей: `ExitServerSvg.tsx` (сервер + матричный экран победы), `PortalGunSvg.tsx` (объёмная изометрическая `Tunnel Gun`), `MonsterCubeSvg.tsx` (`PATROL` — Патруль, `HUNTER` — Охотник и круглый робот-сторож `SENTRY` с общим шевроном направления), `HologramDissolveSvg.tsx` (общий эффект цифровых помех/исчезновения голограммы для `SENTRY` и `HUNTER`), `RepeaterNodeSvg.tsx` (вилка/розетка репитера), `FloorMechanismsSvg.tsx` (глифы каналов `A/B/C`, мостики и кнопки).
   - `GroundLayerSvg.tsx`, `ElevatedLayerSvg.tsx`, `IsoBoard.tsx` — двухуровневая SVG-отрисовка сцены, включая скрытие розетки репитера под стоящим ящиком и красную трассу преследования охотника.
   - `IsoLevelPreviewCanvas.tsx` и `MiniLevelPreview.tsx` — статические изометрические превью карт (включая `20×20`).
8. **`src/hooks/` + `src/components/studio/*` + `src/screens/GameStudioScreen.tsx`**:
   - `useGameStudio.ts` — оркестрация режимов `EDIT`/`PLAY`, дебаунс-автосохранения, верификации публикации и модальных окон.
   - `useThreatAttackSequence.ts` — единый переиспользуемый таймер-контроллер фаз `ALERT → ATTACK → RESOLVED` для `SENTRY` и `HUNTER`, автоматически сбрасываемый при `Undo`, `RESTART`, смене режима и уровня.
   - `useStudioCampaign.ts` — подсистема прогресса 35 этапов кампании и локальных счётчиков тактических достижений.
   - `useStudioImportShare.ts` — подсистема экспорта `CABLIVERY:...`, публикации в комьюнити, системного шеринга deep-link и импорта кодов.
   - `useCommunityCatalog.ts` — подсистема облачного каталога, вкладок `Новые / Топ / Избранное`, лайков и подписки на deep-link `Linking`.
   - `ModalShell.tsx`, `LevelListCard.tsx`, `SwissIntSlider.tsx`, `LevelRenderErrorBoundary.tsx` — единый каркас модальных окон, унифицированные карточки уровней, тактильный слайдер границ сетки и предохранитель рендера.
9. **`scripts/`** — `levelSolver.ts` (BFS-решатель поверх `src/core`), `levelBuilder.ts` (генерация/анализ кандидатов), `verifyCampaign.ts` (33 модульные проверки ядра/`Undo`/`PATROL`/`SENTRY`/`HUNTER`/прогрессии, валидация всех 35 этапов кампании и бенчмарк объёма карт `20×20`).
10. **`docs/levels/`** — подробная MD-документация на каждый из 35 этапов кампании ([`docs/levels/README.md`](./docs/levels/README.md)): геометрия, разбор секций, смета/лимит `Undo`, решения, абляции и коды `CABLIVERY:...` `v: 2`.

### Ключевые инварианты (не ломать при доработках)
- **Инвариант барьеров и мостиков (`barriers ⊆ edges`):** любой управляемый барьер из `LevelData.barriers` обязан одновременно присутствовать в `LevelData.edges` (шлагбаум всегда утапливается в мостик между двумя плитками).
- **Порядок фаз хода в `movePlayer`:** `1) Шаг игрока / сдвиг ящика (включая сдвиг ящика с разблокированного EXIT с удержанием игрока перед сервером) / укладка кабеля / закрытие непарного портала / подбор Tunnel Gun` → `2) Одноразовая телепортация ящика или игрока через парные порталы (с проверкой бюджета +1 м на нырок кабеля под фальшпол и установкой муфт cableJacks)` → `3) Последовательный шаг багов PATROL и HUNTER через stepMonstersPhase и проверка MONSTER_CAUGHT / CABLE_CUT` → `4) Проверка условий победы на EXIT`.
- **Сервер `EXIT` и ящик на нём:**
  - В `EDIT` ящик можно ставить прямо на `EXIT` — сервер сохраняется под ящиком (`levelEditor.ts`, `levelCodec.ts`).
  - Пока `EXIT` **заблокирован** (не все репитеры подключены или неактивен `exitChannel`), на его клетку могут заходить игрок без катушки, ящики и баги, но **прокладывать кабель через заблокированный `EXIT` запрещено**.
  - Как только `EXIT` **разблокирован** и не накрыт сущностью (`isExitServerEmerged === true`), сервер выезжает и становится твёрдым препятствием для игрока без катушки, ящиков и багов/охотников; зайти на него может только игрок с катушкой для `VICTORY` (при этом куб игрока остаётся на `victoryStandPos` перед сервером).
  - При толкании ящика с клетки разблокированного `EXIT` игрок остаётся на своей клетке перед сервером, а сервер сразу считается выехавшим (`isExitServerEmerged === true`).
- **Логика кнопок «ИЛИ» и кабеля на барьере:** канал `A/B/C` активен, когда зажата **хотя бы одна** кнопка этого канала (`some`). Если через ребро барьера уже проложен кабель (`hasCableAcrossEdge`), барьер остаётся открытым независимо от состояния кнопок.
- **Патруль (`PATROL`), охотник (`HUNTER`) и сторож (`SENTRY`):**
  - Неподобранная объёмная `Tunnel Gun` на поле — твёрдое препятствие для ящиков, патруля и охотников до момента подбора.
  - `PATROL` (Патруль) при встрече с препятствием/границей разворачивается на `180°` **мгновенно в тот же ход** (как при приходе в край/тупик, так и при отскоке от внезапно появившейся преграды, если обратный путь свободен); в зажатом с обеих сторон состоянии (`isStalled`) он не кружится на месте, а после открытия прохода поворачивается и начинает движение со **следующего** хода. Наезд на сброшенную катушку, наземный кабель или муфту `cableJacks` фиксирует `CABLE_CUT`.
  - `SENTRY` (Сторож) не ходит по полю и контролирует соседнюю клетку в направлении `dir`; при появлении игрока на ней запускает единую реакцию `ALERT → ATTACK` (`DEFEAT`, с визуальным телеграфом через `useThreatAttackSequence`).
  - `HUNTER` следит **только в одном направлении** (`dir`, 1–2 клетки): на контролируемой соседней клетке (`dist === 1`) запускает ту же единую реакцию `ALERT → ATTACK` (`DEFEAT`, без «разрыва 0 и преследования»); на дистанции 2 клетки в этот ход только активируется и со следующего хода преследует игрока по следу `chaseTrail`.
  - При подходе игрока сбоку или сзади (вне фронта `dir`, `canEliminateMonsterFromDirection`) `SENTRY` и `HUNTER` уничтожаются (`ENEMY_ELIMINATED` + общий эффект растворения голограммы `HologramDissolveSvg`), игрок занимает их клетку, а `Undo` полностью восстанавливает юнит.
- **Единое правило непарных порталов (`clearUnpairedPortalAt`):** если открыта ровно одна половинка портала (`orange` XOR `blue`), заход на её клетку любой сущности или укладка кабеля закрывают непарный портал (`{ orange: null, blue: null }`), не прерывая обработку хода; парные порталы (`orange && blue`) работают штатно.
- **Свободный сброс катушки и совместимость со старыми кодами:** `canDropSpool` не зависит от `spoolStands` — катушку можно положить тапом по полю на любую подходящую плитку без активного портала и подобрать обратно тем же тапом; `spoolStands` в старых кодах (`ss`) декодируются без падений и не блокируют ящики/порталы.
- **Ящик на репитере:** `isCellBlockedForCrate` пропускает ящик на/сквозь клетку с репитером (не изменяя `isConnected`), но по-прежнему запрещает толкать ящик на наземный кабель (`hasSurfaceCableAt`) и сброшенную катушку (`spoolPos`). Пока ящик стоит на репитере, розетка скрыта под ящиком без дополнительной серой подсветки клетки.
- **Изоляция снимков `Undo`, якоря по движениям (`turn-anchored`) и лимит отмен:** `extractSnapshot` и `undoGame` обязаны глубоко клонировать все вложенные массивы и координаты (включая `monster.chaseTrail`, `isAlerted`, `isStalled`), чтобы расчёт следующего хода никогда не мутировал прошлые записи в `history`. Ходом считается движение (`MOVE`): стек `history` пополняется строго при `movePlayer` (`history.length === turnCount`), поэтому побочные действия (катушка/порталы) привязываются к текущему ходу-движению без создания отдельных шагов отмены, а до первого движения кнопка `Undo` остаётся неактивной (`history` пуст). Счётчик `undosUsed` хранится в `GameState` **вне `GameSnapshot`**, растёт на `1` за каждый откат хода-движения `MOVE` и сбрасывается только при `RESTART`; при `unlimitedUndos === false` и `undosUsed >= maxUndos` `canUndoGame` возвращает `false`, а кнопка `Undo` блокируется в `StudioHeader` и `OutcomeCard`.
- **Сетка до `20×20` и обрезка границ:** `MIN_GRID_SIZE = 4`, `MAX_GRID_SIZE = 20`. В `EDIT` сохраняется рабочая сетка редактора, для `PLAY` и предпросмотров применяется `cropLevelToUsedBounds`, а при публикации в комьюнити и импорте — `normalizeLevelWithExpansionMargin` (с буфером `+1` клетка для экспансии).
- **Верификация перед публикацией в комьюнити:** публикация разрешена только если уровень пройден до `VICTORY` в `PLAY` **после** последнего сохранения/изменения в `EDIT` (`verifiedForPublish === true` и `!dirtyRef.current`). Любая правка в `EDIT` (кроме чистого переименования без несохранённых правок) сбрасывает флаг в `false`.
- **Z-сортировка изометрии:** глубина элементов растёт по `depth = x + y` (`sortByIsoDepth`). Пешеходные мостики обязаны иметь `depth = a.x + a.y + 0.5` (между дальней плиткой `a` и ближней плиткой `b`), стены разбиваются на полуклеточные субблоки `(iu, iv)` с глубиной `(iu + iv) * 0.5`, а `EXIT_SERVER` (`tie + 0.005`) и `DROPPED_SPOOL` (`tie + 0.006`) рисуются позади куба игрока (`tie + 0.02`).
- **Камера, зум и авторасширение сетки в `EDIT`:** состояние камеры `{ zoom, x, y }` обновляется атомарно; при отпускании одного из пальцев во время зума/панорамы (`onTouchesUp` / `numberOfPointers !== 2`) камера фиксируется без скачка фокусной точки; после мультитача выдерживается защитное окно `180 мс` (`MULTI_TOUCH_COOLDOWN_MS` / `lastMultiTouchTsRef`); сдвиг `editOriginShift` компенсируется в `useIsoCamera` **синхронно во время рендера** (не в `useEffect`).
- **Сериализованная запись в `AsyncStorage`:** любые операции чтения-записи списка уровней в `levelStorage.ts` должны проходить через `runSerialized`, а перед сменой режима/уровня или шарингом в `useGameStudio` должен вызываться `flushPendingSave()`.
- **Палитра доски и локализация:** игровое поле `IsoBoard` всегда рендерится в светлой палитре `BOARD_COLORS` независимо от `Light / Dark` темы оболочки; все пользовательские строки обязаны быть симметрично добавлены в `RU_TRANSLATIONS` и `EN_TRANSLATIONS` без смешения языков и без упоминания оптоволокна (персонаж — монтажник кабеля).

### Правила комментариев в коде
- Пиши комментарии **на русском языке**.
- Объясняй **зачем, почему и какие инварианты** защищает код (причины математических формул, фаз хода, Z-глубины, синхронной компенсации камеры, защиты от гонок запросов, ограничений Hermes/RN), избегая бесполезного пересказа очевидных строк.
- Не оставляй в коде мёртвые заглушки, закомментированные куски старых реализаций, `any` и висячие `TODO`.

### Внутренние критерии сложности уровней (для генерации и дизайна)
- **Строго внутренний ориентир:** категории сложности `1 / 2 / 3` используются только в документации (`docs/levels/`) и при проектировании/генерации уровней — **в пользовательском UI игрока категория сложности НЕ отображается**.
- **Волновой темп ввода механик:** новые механики вводятся волнами (`1 → 2 → 1 (новая механика) → 2 → 3`) без «холодного старта» внутри сложных уровней — сначала короткий наглядный этап `1`, затем осмысленная связка `2`, и только потом плотный мастер-уровень `3`.
- **Три категории сложности** (полная матрица и разбор кривой кампании — в [`docs/levels/README.md`](./docs/levels/README.md)):
  1. **`1` — вводная / простая:** `1–2` механики, `5–10` действий, без `Hardcore` и с безлимитным `Undo`; короткое наглядное знакомство с механикой или новым приёмом (в том числе после сложных этапов при вводе новой механики). Без лишних объектов (например, репитеров на единственной клетке перед `EXIT`).
  2. **`2` — средняя:** `2–3` связанные механики, `7–15` действий, осмысленный расчёт маршрута, порядка действий или тайминга `PATROL` / `HUNTER` без тяжёлого перебора; возможен вводный `Hardcore` / мягкий лимит `Undo`; ключевая механика подтверждена абляцией (`solvable=false`).
  3. **`3` — сложная:** многошаговая связка `3–4` секций (`20–35+` действий), жёсткая смета `Hardcore` (впритык, абляция `maxCableLength - 1` неразрешима) и конечный лимит `Undo` (`3–4` отмены), нестандартные манёвры с ящиками/кнопками/барьерами/репитерами или активная работа с `HUNTER` (живая погоня по `chaseTrail`, отрыв/перехват, угроза `CABLE_CUT` / `MONSTER_CAUGHT`, без «сухих» одноразовых триггеров) и перекрытые обходы.
- **Программная проверка перед добавлением:** любой новый уровень обязан пройти `encodeLevel ↔ decodeLevel ↔ sanitizeLevelData`, `validateLevelForPlay`, `solveLevel` с `truncated=false`, `replay`, `undoGame` и целевые абляции.
