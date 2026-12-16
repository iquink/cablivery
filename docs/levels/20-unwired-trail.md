# 20 · След без провода / 20 · Unwired Trail

- **ID:** `campaign-20` (этап 20 — первое появление бага-охотника `HUNTER` в кампании, без порталов)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `6×4` (`20` плиток, `24` мостика)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `B`
- **Барьеры:** `(2,2)-(3,2) [A]`, `(4,3)-(5,3) [B]`
- **Отсутствующие мостики:** `(2,0)-(2,1)`, `(0,2)-(1,2)`, `(1,2)-(1,3)`, `(3,2)-(3,3)`
- **Объекты:** `1` баг-охотник `HUNTER` (`(5,1)`, `UP_LEFT`), `1` ящик (стартует на кнопке `a@(2,2)`), `1` стена (`(1,1)`), `2` кнопки (`a@(2,2)`, `b@(3,2)`)

## Схема поля

```text
S...  
.#...L
..ab  
.....E
```
*(Ящик стоит на кнопке `a (2,2)`, удерживая барьер `(2,2)-(3,2) [A]` открытым со старта; клетка `(1,2)` — тупиковый карман слева от `a`.)*

## Назначение и механики

Знакомит с багом-охотником `HUNTER` до входа в сложные 4-секционные уровни, полностью без порталов:
1. Монтажник ведёт кабель в безопасный карман `(3,0)` над лучом слежки `L (5,1)` и **паркует катушку** (выход с катушкой на `(3,1)` приведёт к `CABLE_CUT`).
2. Налегке спускается на `(3,1)` — `HUNTER` активируется на дистанции `2` (без мгновенного шага в тот же такт).
3. Игрок ведёт охотника за собой (`chaseTrail`: `(5,1) → (4,1) → (3,1) → b (3,2)`), на ходу проскакивает через открытый барьер `A`, **сталкивает ящик с кнопки `a (2,2)` в тупик `(1,2)`** и сходит вверх на `(2,1)` — барьер `A` захлопывается прямо перед носом охотника, запирая его на кнопке `b (3,2)` (`3` живых шага погони) и открывая `EXIT [B]`.
4. Остаётся вернуться на `(3,0)` за катушкой и протянуть чистую линию к `E (5,3)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `18` действий (`shortestSolutions: 1`, `explored: 1205`)
- **Итоговый кабель:** `10 м`, муфт `cableJacks`: `0`, живых шагов `HUNTER`: `3`
- **Последовательность:** `→x →x →x [катушка] ↓y ↓y ←x ↑y →x ↑y [катушка] ↓y ←x ↓y ↓y →x →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Подтверждено `expectedRepeaters: 0`, `requiresSpoolDrop: true`, `requiresMinHunterSteps: 3`.
- **Абляции (все `solvable=false`):** удаление `HUNTER`, удаление ящика с `a (2,2)`, удаление кнопки `A`, запрет сброса катушки.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMjAgwrcgVW53aXJlZCBUcmFpbCIsInciOjYsImgiOjQsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMywxXSxbNCwxXSxbNSwxXSxbMCwyXSxbMSwyXSxbMiwyXSxbMywyXSxbMCwzXSxbMSwzXSxbMiwzXSxbMywzXSxbNCwzXSxbNSwzXV0sImUiOlsiMCwwLTEsMCIsIjAsMC0wLDEiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIzLDAtMywxIiwiMCwxLTEsMSIsIjAsMS0wLDIiLCIxLDEtMiwxIiwiMSwxLTEsMiIsIjIsMS0zLDEiLCIyLDEtMiwyIiwiMywxLTQsMSIsIjMsMS0zLDIiLCI0LDEtNSwxIiwiMCwyLTAsMyIsIjEsMi0yLDIiLCIyLDItMywyIiwiMiwyLTIsMyIsIjAsMy0xLDMiLCIxLDMtMiwzIiwiMiwzLTMsMyIsIjMsMy00LDMiLCI0LDMtNSwzIl0sImJyIjpbWyIyLDItMywyIiwiQSJdLFsiNCwzLTUsMyIsIkIiXV0sInAiOlswLDBdLCJ4IjpbNSwzXSwieGMiOiJCIiwiYyI6W1syLDJdXSwid2wiOltbMSwxXV0sIm0iOltbNSwxLCJVTCIsIkgiXV0sInBwIjpbWzIsMiwiQSJdLFszLDIsIkIiXV0sInV1Ijp0cnVlLCJtdSI6M30=
```
