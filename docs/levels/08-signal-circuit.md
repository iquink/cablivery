# 08 · Сигнальный контур / 08 · Signal Circuit

- **ID:** `campaign-08` (этап 8)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `4×2` (`7` плиток, `6` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `B`
- **Барьеры:** `(1,1)-(2,1) [B]`
- **Отсутствующие мостики:** `(2,0)-(2,1)`, `(3,0)-(3,1)`
- **Объекты:** `1` ящик (`(2,0)`), `1` кнопка `B` (`(3,0)`)

## Схема поля

```text
 .ob
S..E
```

## Назначение и механики

Знакомит с сигнальным каналом (`B`), управляемым барьером, привязкой выхода `EXIT` к каналу и возвратом по собственному кабелю налегке. Монтажник прокладывает кабель до перекрёстка `(1,1)`, оставляет катушку, поднимается на верхний балкон, задвигает ящик на кнопку `b (3,0)`, возвращается к катушке (перешагивая провод без катушки) и проходит через открытый барьер `B` к разблокированному `E`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `9` действий (`shortestSolutions: 1`, `explored: 39`)
- **Итоговый кабель:** `3 м`, муфт `cableJacks`: `0`
- **Последовательность:** `→x [катушка] ↑y →x ←x ↓y [катушка] →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PUSHED_CRATE`, `SPOOL_PICKED`, а также проход налегке поверх собственного кабеля.
- **Абляция:** удаление кнопки `B` делает уровень неразрешимым (`solvable=false`).
- **Защита от пути «в лоб»:** прямой маршрут блокируется барьером `B`.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMDggwrcgU2lnbmFsIENpcmN1aXQiLCJ3Ijo0LCJoIjoyLCJ0IjpbWzEsMF0sWzIsMF0sWzMsMF0sWzAsMV0sWzEsMV0sWzIsMV0sWzMsMV1dLCJlIjpbIjEsMC0yLDAiLCIxLDAtMSwxIiwiMiwwLTMsMCIsIjAsMS0xLDEiLCIxLDEtMiwxIiwiMiwxLTMsMSJdLCJiciI6W1siMSwxLTIsMSIsIkIiXV0sInAiOlswLDFdLCJ4IjpbMywxXSwieGMiOiJCIiwiYyI6W1syLDBdXSwicHAiOltbMywwLCJCIl1dLCJ1dSI6dHJ1ZSwibXUiOjN9
```
