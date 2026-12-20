# 33 · Обратный шлюз / 33 · Reverse Lock

- **ID:** `campaign-33` (этап 33 — цепной выпуск Патруля `A → B → C` через телепортацию на изолированный остров)
- **Внутренняя сложность:** `3 — сложная` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `6×4` (`16` плиток, `15` мостиков)
- **Смета кабеля (`Hardcore`):** `≤ 4 м` (`hardcoreMode: true`, `maxCableLength: 4`)
- **Отмены ходов (`Undo`):** `3` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `C`
- **Барьеры:** `(2,0)-(3,0) [B]`, `(1,2)-(1,3) [A]`, `(4,3)-(5,3) [C]`
- **Отсутствующие мостики:** `(2,2)-(2,3)`, `(3,2)-(3,3)`, `(5,2)-(5,3)`
- **Объекты:** `PATROL` (`r@(0,0)`, движется вправо `DOWN_RIGHT`), `Tunnel Gun` (`G@(3,2)`), `1` репитер (`R@(1,3)`), `3` стены (`(5,0)`, `(1,1)`, `(2,1)`), `3` кнопки (`a@(2,0)`, `b@(2,2)`, `c@(5,2)`)

## Схема поля

```text
r.a. #
 ##   
 SbG c
 R...E
```

## Назначение и механики

Усложнённое развитие `30 · Цепной выпуск`: кнопка `c(5,2)` вынесена на изолированный остров, а нижний коридор `R → E` длиннее сметы `4 м`, поэтому `Tunnel Gun` решает сразу две задачи — **переброску Патруля** и **кабельный срез**:
1. Два холостых шага налегке (`[катушка] →x ←x [катушка]`) подгоняют Патруль точно к `a(2,0)` — барьер `A` открывается, монтажник с катушкой спускается на `R(1,3)` (`1 м`), заклинивая барьер `A` кабелем.
2. Оставив катушку на `R(1,3)`, игрок возвращается наверх, налегке ловит следующую фазу Патруля и подбирает `G(3,2)`, открывая пару порталов `[оранж@3,0]` + `[синий@5,2]`.
3. Шаг `←x` на `b(2,2)` открывает шлагбаум `B` ровно в момент хода Патруля: Патруль заходит в `(3,0)` и телепортируется на остров `c(5,2)`, навсегда фиксируя канал `C`.
4. Вернувшись к катушке на `R(1,3)`, игрок ставит `[оранж@2,3]` + `[синий@4,3]` (экономия 2 клеток нижнего коридора ценой `+1 м` и `2` муфт) и доходит до `E(5,3)` ровно за `4 м / 4 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `21` действие / `13` ходов (`shortestSolutions: 576`, `explored: 32331`)
- **Итоговый кабель:** `4 м / 4 м`, муфт `cableJacks`: `2`, телепорт Патруля: `1×`
- **Последовательность:** `[катушка] →x ←x [катушка] ↓y [катушка] ↑y →x ←x →x →x [оранж@3,0] [синий@5,2] ←x ←x ↓y [катушка] [оранж@2,3] [синий@4,3] →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `TELEPORTED_PLAYER`, `SPOOL_PICKED`; телепорт Патруля (`≥ 1×`) и `cableJacks ≥ 2`.
- **Абляции (все 4 — `solvable=false`, `truncated=false`):** без `Tunnel Gun` (`explored: 204`), без Патруля (`explored: 2475`), без кнопки `B` (`explored: 47958`), смета `3 м` (`explored: 54199`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMzMgwrcgUmV2ZXJzZSBMb2NrIiwidyI6NiwiaCI6NCwidCI6W1swLDBdLFsxLDBdLFsyLDBdLFszLDBdLFs1LDBdLFsxLDFdLFsyLDFdLFsxLDJdLFsyLDJdLFszLDJdLFs1LDJdLFsxLDNdLFsyLDNdLFszLDNdLFs0LDNdLFs1LDNdXSwiZSI6WyIwLDAtMSwwIiwiMSwwLTIsMCIsIjEsMC0xLDEiLCIyLDAtMywwIiwiMiwwLTIsMSIsIjEsMS0yLDEiLCIxLDEtMSwyIiwiMiwxLTIsMiIsIjEsMi0yLDIiLCIxLDItMSwzIiwiMiwyLTMsMiIsIjEsMy0yLDMiLCIyLDMtMywzIiwiMywzLTQsMyIsIjQsMy01LDMiXSwiYnIiOltbIjIsMC0zLDAiLCJCIl0sWyIxLDItMSwzIiwiQSJdLFsiNCwzLTUsMyIsIkMiXV0sInAiOlsxLDJdLCJ4IjpbNSwzXSwieGMiOiJDIiwicGciOlszLDJdLCJ3bCI6W1s1LDBdLFsxLDFdLFsyLDFdXSwibSI6W1swLDAsIkRSIl1dLCJyIjpbWzEsM11dLCJwcCI6W1syLDAsIkEiXSxbMiwyLCJCIl0sWzUsMiwiQyJdXSwibWMiOjQsImhjIjp0cnVlLCJ1dSI6ZmFsc2UsIm11IjozfQ==
```
