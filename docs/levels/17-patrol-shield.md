# 17 · Заслон от бага / 17 · Patrol Shield

- **ID:** `campaign-17` (этап 17)
- **Внутренняя сложность:** `1 — вводная / простая` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `6×3` (`15` плиток, `15` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Отсутствующие мостики:** `(1,0)-(1,1)`, `(2,0)-(2,1)`, `(1,1)-(1,2)`, `(2,1)-(2,2)`
- **Объекты:** `1` ящик (`(1,1)`), `1` патрульный баг `PATROL` (`(3,0)`, `DOWN_LEFT`)

## Схема поля

```text
S..d..
.o.. .
 ... E
```

## Назначение и механики

Вводный этап Волны 3 (передышка сложности `1`): знакомит с угрозой **`CABLE_CUT`** и защитой кабельной линии без порталов. Патрульный баг `d (3,0)` ходит по столбцу `x=3` с мгновенным разворотом у краёв, перерезая единственный коридор `y=0` к выходу `E (5,2)`. Проскочить «на тайминге» невозможно — баг возвращается на `(3,0)` раньше, чем кабель дойдёт до `E`. Монтажник паркует катушку на старте `(0,0)`, налегке задвигает ящик на `(3,1)` (запирая `d` на `(3,2)`), возвращается за катушкой и безопасно тянет кабель к выходу.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `15` действий (`shortestSolutions: 1`, `explored: 296`)
- **Итоговый кабель:** `7 м`, муфт `cableJacks`: `0`
- **Последовательность:** `[катушка] ↓y →x →x ←x ←x ↑y [катушка] →x →x →x →x →x ↓y ↓y`

## Проверки верификатора (`verifyCampaign.ts`)

- Подтверждено отсутствие лишних репитеров (`expectedRepeaters: 0`).
- Обязательные события: `SPOOL_DROPPED`, `PUSHED_CRATE`, `SPOOL_PICKED`.
- **Абляция:** без ящика уровень неразрешим (`solvable=false` — неизбежный `CABLE_CUT`).
- **Защита от пути «в лоб»:** прямой маршрут без учёта бага (`7` ходов) ведёт к `DEFEAT / CABLE_CUT`.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTcgwrcgUGF0cm9sIFNoaWVsZCIsInciOjYsImgiOjMsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbNCwwXSxbNSwwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMywxXSxbNSwxXSxbMSwyXSxbMiwyXSxbMywyXSxbNSwyXV0sImUiOlsiMCwwLTEsMCIsIjAsMC0wLDEiLCIxLDAtMiwwIiwiMiwwLTMsMCIsIjMsMC00LDAiLCIzLDAtMywxIiwiNCwwLTUsMCIsIjUsMC01LDEiLCIwLDEtMSwxIiwiMSwxLTIsMSIsIjIsMS0zLDEiLCIzLDEtMywyIiwiNSwxLTUsMiIsIjEsMi0yLDIiLCIyLDItMywyIl0sInAiOlswLDBdLCJ4IjpbNSwyXSwiYyI6W1sxLDFdXSwibSI6W1szLDAsIkRMIl1dLCJ1dSI6dHJ1ZSwibXUiOjN9
```
