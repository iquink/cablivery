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

Engine & campaign verification (compiles `scripts/verifyCampaign.ts` + `src/core` and runs all engine/Undo unit assertions + all 13 campaign stages):

```bash
./node_modules/.bin/tsc -p scripts/tsconfig.json --ignoreDeprecations 6.0 --outDir /tmp/cablivery_verify
node /tmp/cablivery_verify/scripts/verifyCampaign.js
node /tmp/cablivery_verify/scripts/verifyCampaign.js --benchmark-20x20
```

Run lint (if configured), typecheck (`tsc --noEmit`), and `verifyCampaign.js` before declaring any task done.

## Navigation & Routing

- Cablivery currently runs as a self-contained single-screen studio (`index.ts` → `App.tsx` → `src/screens/GameStudioScreen.tsx`) with a startup screen (`StartScreenView`), an in-session 5-item menu (`AppMenuModal`), and unified modal sheets (`ModalShell`) for levels (`LevelsHubModal`), settings, achievements, sharing, and import.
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
1. **`src/types/game.ts`** — единая доменная модель без зависимостей от React и UI. Статичные стены (`walls: GridPos[]`) и подвижные деревянные ящики (`crates: CrateEntity[]`) строго разделены. `StoredLevel.verifiedForPublish` фиксирует прохождение после последнего сохранения; поле `spoolStands` сохранено для обратной совместимости со старыми кодами.
2. **`src/theme/swissTheme.ts`** — константы неизменяемой светлой палитры доски (`BOARD_COLORS` / псевдоним `SWISS_COLORS`), цветов сигнальных каналов `A / B / C` и токенов оболочки `LIGHT_SHELL_THEME` / `DARK_SHELL_THEME`.
3. **`src/i18n/`** — `AppPreferencesContext` и строго симметричные словари `RU / EN` (`translations.ts`).
4. **`src/core/`** — чистое детерминированное ядро на TypeScript (нулевая связность с React/RN):
   - `grid.ts` — константы сетки (`MIN_GRID_SIZE = 4`, `MAX_GRID_SIZE = 20`), диагональные векторы направлений, канонические ключи рёбер `makeEdgeKey`.
   - `rules.ts` — запросы занятости клеток, логика каналов `A/B/C`, проходимость рёбер/барьеров, свободный сброс катушки (`canDropSpool`), проходимость репитеров для ящиков (`isCellBlockedForCrate`), трассировка лучей `Tunnel Gun` и валидация уровня.
   - `turnEngine.ts` — пошаговый движок (`movePlayer`), закрытие непарных порталов (`clearUnpairedPortalAt`), свободный сброс/подбор катушки (`toggleSpool`), выстрелы порталами (`placePortal`) и стек `Undo` (`extractSnapshot` / `undoGame`).
   - `levelEditor.ts` — чистые операции конструктора `EDIT`, автосоединение мостиков, авторасширение сетки по краям/углам до `20×20` и обрезка границ (`cropLevelToUsedBounds`, `ensureEditorWorkspaceGrid`).
   - `starterLevel.ts` и `campaignLevels.ts` — фабрики пустого/демо-уровня и 13 этапов сюжетной кампании.
   - `levelCodec.ts` — компактный кодек шаринга `CABLIVERY:<Base64>` с собственным `UTF-8 <-> Base64` (для совместимости с Hermes без `btoa`/`Buffer`) и `sanitizeLevelData`.
5. **`src/storage/`** — локальные хранилища на `AsyncStorage`:
   - `levelStorage.ts` — библиотека `@cablivery_levels` с последовательной очередью транзакций `storageQueue` и верификацией публикации `markLevelVerifiedForPublish`;
   - `campaignStorage.ts`, `achievementsStorage.ts`, `preferencesStorage.ts` — прогресс кампании, счётчики достижений и настройки языка/темы.
6. **`src/services/`** — `supabaseClient.ts` и `communityService.ts` (облачный каталог `public.community_levels`, публикация с обрезкой границ и UUID вместо свободного названия, нумерация `#1/#2`, лайки, жалобы «Непроходимо», локальные отметки и парсер deep-link `cablivery://community/<id>`).
7. **`src/components/board/`** и **`src/components/preview/`** — изометрический SVG-движок:
   - `isoMath.ts` — прямая и обратная проекция 2:1 (`gridToWorld`, `worldToGrid`, `screenPointToIsoGrid`), диапазон зума `MIN_ZOOM = 0.25 .. MAX_ZOOM = 1.25`, расчёт габаритов диорамы и геометрии кубов/пазов.
   - `sceneGraph.ts` — Z-сортировка нижнего и верхнего слоёв, полуклеточная решётка `2×` для автосоединения стен (`buildWallSubBlocks`), выдвижной сервер `EXIT_SERVER`, свободно оставленная катушка `DROPPED_SPOOL` и монтажные линии `EDIT`.
   - `useIsoCamera.ts` — зум, панорама 2 пальцами, автоследование в `PLAY`, синхронная компенсация сдвига сетки в `EDIT` и композиция жестов `react-native-gesture-handler`.
   - `useMechanismAnim.ts` — плавная `requestAnimationFrame`-интерполяция нажатия кнопок, опускания барьеров и выезда сервера `EXIT` из-под земли.
   - `GroundLayerSvg.tsx`, `ElevatedLayerSvg.tsx`, `IsoBoard.tsx` — двухуровневая SVG-отрисовка, включая серую подложку занятого ящиком репитера (`repeaterOccupiedFill`) и вилку/розетку репитера.
   - `IsoLevelPreviewCanvas.tsx` и `MiniLevelPreview.tsx` — статические изометрические превью карт (включая `20×20`).
8. **`src/hooks/` + `src/components/studio/*` + `src/screens/GameStudioScreen.tsx`**:
   - `useGameStudio.ts` — оркестрация режимов `EDIT`/`PLAY`, кампании, дебаунс-автосохранения, верификации публикации, импорта/шаринга и модалок.
   - `useCommunityCatalog.ts` — выделенная подсистема облачного каталога, фильтра «Избранное», лайков, жалоб и подписки на deep-link `Linking`.
   - `ModalShell.tsx` — единый каркас всех модальных окон (верхний слот `Back` только при наличии точки возврата, крестик `×`, закрытие по тапу на затемнённый фон, гибкий футер под кастомный набор действий или единую кнопку закрытия).
9. **`scripts/`** — `levelSolver.ts` (BFS-решатель поверх `src/core`), `verifyCampaign.ts` (модульные проверки ядра/`Undo`, валидация всех 13 этапов кампании и бенчмарк объёма карт `20×20`).

### Ключевые инварианты (не ломать при доработках)
- **Инвариант барьеров и мостиков (`barriers ⊆ edges`):** любой управляемый барьер из `LevelData.barriers` обязан одновременно присутствовать в `LevelData.edges` (шлагбаум всегда утапливается в мостик между двумя плитками).
- **Порядок фаз хода в `movePlayer`:** `1) Шаг игрока / сдвиг ящика / укладка кабеля / закрытие непарного портала / подбор Tunnel Gun` → `2) Одноразовая телепортация ящика или игрока через парные порталы (с проверкой бюджета +1 м на нырок кабеля под фальшпол и установкой муфт cableJacks)` → `3) Последовательный шаг монстров-багов (включая закрытие непарного портала или прыжок через парные) и проверка MONSTER_CAUGHT / CABLE_CUT` → `4) Проверка условий победы на EXIT`.
- **Единое правило непарных порталов (`clearUnpairedPortalAt`):** если открыта ровно одна половинка портала (`orange` XOR `blue`), заход на её клетку любой сущности или укладка кабеля закрывают непарный портал (`{ orange: null, blue: null }`), не прерывая обработку хода; парные порталы (`orange && blue`) работают штатно.
- **Свободный сброс катушки и совместимость со старыми кодами:** `canDropSpool` не зависит от `spoolStands` — катушку можно положить тапом по полю на любую подходящую плитку без активного портала и подобрать обратно тем же тапом; `spoolStands` в старых кодах (`ss`) декодируются без падений и не блокируют ящики/порталы.
- **Ящик на репитере:** `isCellBlockedForCrate` пропускает ящик на/сквозь клетку с репитером (не изменяя `isConnected`), но по-прежнему запрещает толкать ящик на наземный кабель (`hasSurfaceCableAt`) и сброшенную катушку (`spoolPos`). На доске занятая ящиком клетка репитера подсвечивается `BOARD_COLORS.repeaterOccupiedFill`.
- **Изоляция снимков `Undo`:** `extractSnapshot` и `undoGame` обязаны глубоко клонировать все вложенные массивы и координаты, чтобы расчёт следующего хода никогда не мутировал прошлые записи в `history`.
- **Логика каналов и кабеля на барьере:** канал `A/B/C` активен только когда на уровне есть хотя бы одна кнопка этого канала и зажаты **все** его кнопки (`every`). Если через ребро барьера уже проложен кабель (`hasCableAcrossEdge`), барьер остаётся открытым независимо от состояния кнопок.
- **Сетка до `20×20` и обрезка границ:** `MIN_GRID_SIZE = 4`, `MAX_GRID_SIZE = 20`. В `EDIT` сохраняется рабочая сетка редактора, а для `PLAY`, превью и публикации в комьюнити применяется `cropLevelToUsedBounds`.
- **Верификация перед публикацией в комьюнити:** публикация разрешена только если уровень пройден до `VICTORY` в `PLAY` **после** последнего сохранения/изменения в `EDIT` (`verifiedForPublish === true` и `!dirtyRef.current`). Любая правка в `EDIT` (кроме чистого переименования без несохранённых правок) сбрасывает флаг в `false`.
- **Z-сортировка изометрии:** глубина элементов растёт по `depth = x + y`. Пешеходные мостики обязаны иметь `depth = a.x + a.y + 0.5` (между дальней плиткой `a` и ближней плиткой `b`), стены разбиваются на полуклеточные субблоки `(iu, iv)` с глубиной `(iu + iv) * 0.5`, а `EXIT_SERVER` (`tie + 0.005`) и `DROPPED_SPOOL` (`tie + 0.006`) рисуются позади куба игрока (`tie + 0.02`).
- **Камера и авторасширение сетки в `EDIT`:** при расширении сетки через край `x === 0` или `y === 0` сдвиг `editOriginShift` должен компенсироваться в `useIsoCamera` **синхронно во время рендера** (не в `useEffect`), иначе возникает однокадровый визуальный рывок постройки под пальцем.
- **Разделение жестов 1 и 2 пальцев:** зум (`0.25..1.25`) и панорама работают строго от 2 пальцев (`Pinch` + `Pan` с `minPointers(2)`), а после завершения мультитача выдерживается защитное окно `160–180 мс` (`lastMultiTouchTsRef`), чтобы отпускание второго пальца не вызывало ложный ход, сброс катушки или установку объекта.
- **Сериализованная запись в `AsyncStorage`:** любые операции чтения-записи списка уровней в `levelStorage.ts` должны проходить через `runSerialized`, а перед сменой режима/уровня или шарингом в `useGameStudio` должен вызываться `flushPendingSave()`.
- **Палитра доски и локализация:** игровое поле `IsoBoard` всегда рендерится в светлой палитре `BOARD_COLORS` независимо от `Light / Dark` темы оболочки; все пользовательские строки обязаны быть симметрично добавлены в `RU_TRANSLATIONS` и `EN_TRANSLATIONS` без смешения языков и без упоминания оптоволокна (персонаж — монтажник кабеля).

### Правила комментариев в коде
- Пиши комментарии **на русском языке**.
- Объясняй **зачем, почему и какие инварианты** защищает код (причины математических формул, фаз хода, Z-глубины, синхронной компенсации камеры, защиты от гонок запросов, ограничений Hermes/RN), избегая бесполезного пересказа очевидных строк.
- Не оставляй в коде мёртвые заглушки, закомментированные куски старых реализаций, `any` и висячие `TODO`.
