# 30 · Цепной выпуск / 30 · Chain Release

- **ID:** `campaign-30` (этап 30 — такт Патруля и цепочка барьеров `A → B → C` без порталов)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×4` (`15` плиток, `17` мостиков)
- **Смета кабеля (`Hardcore`):** `≤ 4 м` (`hardcoreMode: true`, `maxCableLength: 4`)
- **Отмены ходов (`Undo`):** `4` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 4`)
- **Канал выхода (`EXIT`):** `C`
- **Барьеры:** `(2,0)-(3,0) [B]`, `(1,2)-(1,3) [A]`, `(3,3)-(4,3) [C]`
- **Отсутствующие мостики:** `(2,1)-(2,2)`, `(3,2)-(3,3)`
- **Объекты:** `PATROL` (`r@(0,0)`, движется вправо `DOWN_RIGHT`), `1` репитер (`R@(1,3)`), `4` стены (`(4,0)`, `(0,1)`, `(1,1)`, `(2,1)`), `4` кнопки (`a@(2,0)`, `b@(2,2)`, `b@(3,2)`, `c@(3,0)`)

## Схема поля

```text
r.ac#
###  
 Sbb 
 R..E
```

## Назначение и механики

Компактная головоломка на **точный такт Патруля без `Tunnel Gun`** с единственным кратчайшим решением (`shortestSolutions: 1`), подготавливающая схему цепного выпуска для этапов `33` и `34`:
1. На старте барьер `A` закрывает спуск к `R(1,3)`, а Патруль ходит по верхнему отрезку `(0,0) ↔ a(2,0)` (мгновенно разворачиваясь у закрытого барьера `B`).
2. Два холостых шага налегке (`[катушка] →x ←x [катушка]`) синхронизируют монтажника с приходом Патруля на `a(2,0)`: барьер `A` открывается, монтажник с катушкой спускается на `R(1,3)`, **заклинивает барьер `A` кабелем** и протягивает провод на `(2,3)`.
3. Оставив катушку на `(2,3)`, игрок выходит налегке на парную кнопку `b(2,2) → b(3,2) → b(2,2)`, удерживая барьер `B` открытым 2 такта подряд (подход Патруля на `a(2,0)` без разворота и переход на `c(3,0)`), после чего сходит с `b` на `(2,3)` — барьер `B` захлопывается за Патрулём, запирая его на `c(3,0)` навсегда.
4. Игрок подхватывает катушку на `(2,3)` и прокладывает оставшиеся `2 м` через открытый барьер `C` к `E(4,3)` ровно за `4 м / 4 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `14` действий / `10` ходов (`shortestSolutions: 1`, `explored: 229`)
- **Итоговый кабель:** `4 м / 4 м`, муфт `cableJacks`: `0`
- **Последовательность:** `[катушка] →x ←x [катушка] ↓y →x [катушка] ↑y →x ←x ↓y [катушка] →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `SPOOL_PICKED`.
- **Абляции (все 3 — `solvable=false`, `truncated=false`):** без Патруля (`explored: 42`), без кнопки `B` (`explored: 154`), смета `3 м` (`explored: 215`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMzAgwrcgQ2hhaW4gUmVsZWFzZSIsInciOjUsImgiOjQsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbNCwwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMSwyXSxbMiwyXSxbMywyXSxbMSwzXSxbMiwzXSxbMywzXSxbNCwzXV0sImUiOlsiMCwwLTEsMCIsIjAsMC0wLDEiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIyLDAtMiwxIiwiMywwLTQsMCIsIjAsMS0xLDEiLCIxLDEtMiwxIiwiMSwxLTEsMiIsIjEsMi0yLDIiLCIxLDItMSwzIiwiMiwyLTMsMiIsIjIsMi0yLDMiLCIxLDMtMiwzIiwiMiwzLTMsMyIsIjMsMy00LDMiXSwiYnIiOltbIjIsMC0zLDAiLCJCIl0sWyIxLDItMSwzIiwiQSJdLFsiMywzLTQsMyIsIkMiXV0sInAiOlsxLDJdLCJ4IjpbNCwzXSwieGMiOiJDIiwid2wiOltbNCwwXSxbMCwxXSxbMSwxXSxbMiwxXV0sIm0iOltbMCwwLCJEUiJdXSwiciI6W1sxLDNdXSwicHAiOltbMiwwLCJBIl0sWzMsMCwiQyJdLFsyLDIsIkIiXSxbMywyLCJCIl1dLCJtYyI6NCwiaGMiOnRydWUsInV1IjpmYWxzZSwibXUiOjR9
```
