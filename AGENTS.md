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
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint (if configured) and typecheck (`npx tsc --noEmit`) before declaring any task done.

## Navigation & Routing

- Cablivery currently runs as a self-contained single-screen studio (`index.ts` → `App.tsx` → `src/screens/GameStudioScreen.tsx`) with modal sheets for level management, settings, and import.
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
1. **`src/types/game.ts`** — единая доменная модель без зависимостей от React и UI. Статичные стены (`walls: GridPos[]`) и подвижные деревянные ящики (`crates: CrateEntity[]`) строго разделены.
2. **`src/theme/swissTheme.ts`** — константы палитры Swiss minimalism (`SWISS_COLORS`) и цветов сигнальных каналов `A / B / C`.
3. **`src/core/`** — чистое детерминированное ядро на TypeScript (нулевая связность с React/RN):
   - `grid.ts` — константы сетки (`4..10`), направления, канонические ключи рёбер `makeEdgeKey`.
   - `rules.ts` — запросы занятости клеток, логика каналов `A/B/C`, проходимость рёбер/барьеров, трассировка лучей портальной пушки и валидация уровня.
   - `turnEngine.ts` — пошаговый движок (`movePlayer`), работа со стойками катушки (`toggleSpool`), выстрелы порталами (`placePortal`) и стек `Undo` (`GameSnapshot`).
   - `levelEditor.ts` — чистые операции конструктора `EDIT`, автосоединение мостиков и авторасширение сетки по краям/углам.
   - `starterLevel.ts` — фабрики пустого и стартового демо-уровня.
   - `levelCodec.ts` — компактный кодек шаринга `CABLIVERY:<Base64>` с собственным `UTF-8 <-> Base64` (для совместимости с Hermes без `btoa`/`Buffer`) и `sanitizeLevelData`.
4. **`src/storage/levelStorage.ts`** — локальное хранилище уровней в `AsyncStorage` (`@cablivery_levels`) с последовательной очередью транзакций `storageQueue`.
5. **`src/components/board/`** — изометрический SVG-движок:
   - `isoMath.ts` — прямая и обратная изометрическая проекция 2:1 (`gridToWorld`, `worldToGrid`, `screenPointToIsoGrid`), расчёт габаритов диорамы и геометрии кубов/пазов.
   - `sceneGraph.ts` — Z-сортировка нижнего и верхнего слоёв, генерация полуклеточной решётки `2×` для автосоединения стен (`buildWallSubBlocks`) и монтажных линий `EDIT`.
   - `useIsoCamera.ts` — зум, панорама 2 пальцами, автоследование в `PLAY`, синхронная компенсация сдвига сетки в `EDIT` и композиция жестов `react-native-gesture-handler`.
   - `useMechanismAnim.ts` — плавная `requestAnimationFrame`-интерполяция нажатия кнопок и опускания барьеров.
   - `GroundLayerSvg.tsx`, `ElevatedLayerSvg.tsx`, `IsoBoard.tsx` — двухуровневая SVG-отрисовка.
6. **`src/hooks/useGameStudio.ts` + `src/components/studio/*` + `src/screens/GameStudioScreen.tsx`** — оркестрация режимов `EDIT`/`PLAY`, дебаунс-автосохранения, шаринга/импорта и модальных окон.

### Ключевые инварианты (не ломать при доработках)
- **Инвариант барьеров и мостиков (`barriers ⊆ edges`):** любой управляемый барьер из `LevelData.barriers` обязан одновременно присутствовать в `LevelData.edges` (шлагбаум всегда утапливается в мостик между двумя плитками).
- **Порядок фаз хода в `movePlayer`:** `1) Шаг игрока / сдвиг ящика / укладка кабеля / подбор пушки` → `2) Одноразовая телепортация ящика или игрока (с проверкой бюджета +1 м на нырок кабеля под фальшпол)` → `3) Последовательный шаг монстров-багов и проверка MONSTER_CAUGHT / CABLE_CUT` → `4) Проверка условий победы на EXIT`.
- **Изоляция снимков `Undo`:** `extractSnapshot` и `undoGame` обязаны глубоко клонировать все вложенные массивы и координаты, чтобы расчёт следующего хода никогда не мутировал прошлые записи в `history`.
- **Логика каналов и кабеля на барьере:** канал `A/B/C` активен только когда на уровне есть хотя бы одна кнопка этого канала и зажаты **все** его кнопки (`every`). Если через ребро барьера уже проложен кабель (`hasCableAcrossEdge`), барьер остаётся открытым независимо от состояния кнопок.
- **Z-сортировка изометрии:** глубина элементов растёт по `depth = x + y`. Пешеходные мостики обязаны иметь `depth = a.x + a.y + 0.5` (между дальней плиткой `a` и ближней плиткой `b`), а стены разбиваются на полуклеточные субблоки `(iu, iv)` с глубиной `(iu + iv) * 0.5`, чтобы не возникало артефактов перекрытия.
- **Камера и авторасширение сетки в `EDIT`:** при расширении сетки через край `x === 0` или `y === 0` сдвиг `editOriginShift` должен компенсироваться в `useIsoCamera` **синхронно во время рендера** (не в `useEffect`), иначе возникает однокадровый визуальный рывок постройки под пальцем.
- **Разделение жестов 1 и 2 пальцев:** зум и панорама работают строго от 2 пальцев (`Pinch` + `Pan` с `minPointers(2)`), а после завершения мультитача выдерживается защитное окно `160–180 мс` (`lastMultiTouchTsRef`), чтобы отпускание второго пальца не вызывало ложный ход или установку объекта.
- **Сериализованная запись в `AsyncStorage`:** любые операции чтения-записи списка уровней в `levelStorage.ts` должны проходить через `runSerialized`, а перед сменой режима/уровня или шарингом в `useGameStudio` должен вызываться `flushPendingSave()`.

### Правила комментариев в коде
- Пиши комментарии **на русском языке**.
- Объясняй **зачем, почему и какие инварианты** защищает код (причины математических формул, фаз хода, Z-глубины, синхронной компенсации камеры, ограничений Hermes/RN), избегая бесполезного пересказа очевидных строк.
- Не оставляй в коде мёртвые заглушки, закомментированные куски старых реализаций и висячие `TODO`.
