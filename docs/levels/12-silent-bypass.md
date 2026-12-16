# 12 · Тихий обход / 12 · Silent Bypass

- **ID:** `campaign-12` (этап 12)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×3` (`9` плиток, `9` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Отсутствующие мостики:** `(1,1)-(2,1)`
- **Объекты:** `1` репитер (`(1,1)`), `1` патрульный баг `PATROL` (`(2,2)`, `DOWN_LEFT`)

## Схема поля

```text
S...E
.R.  
  d  
```

## Назначение и механики

Комбинирует подключение репитера, сброс катушки и пропуск такта налегке поверх собственного кабеля, чтобы проскочить перекрёсток `(2,0)` без столкновения с вертикально патрулирующим багом `d (2,2)` и без обрыва кабеля `CABLE_CUT`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `10` действий (`shortestSolutions: 8`, `explored: 187`)
- **Итоговый кабель:** `6 м`, муфт `cableJacks`: `0`
- **Последовательность:** `↓y →x ↑y [катушка] ←x →x [катушка] →x →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `SPOOL_PICKED` + перешагивание собственного кабеля налегке.
- **Защита от пути «в лоб»:** прямой маршрут блокируется багом.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTIgwrcgU2lsZW50IEJ5cGFzcyIsInciOjUsImgiOjMsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbNCwwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMiwyXV0sImUiOlsiMCwwLTEsMCIsIjAsMC0wLDEiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIyLDAtMiwxIiwiMywwLTQsMCIsIjAsMS0xLDEiLCIyLDEtMiwyIl0sInAiOlswLDBdLCJ4IjpbNCwwXSwibSI6W1syLDIsIkRMIl1dLCJyIjpbWzEsMV1dLCJ1dSI6dHJ1ZSwibXUiOjN9
```
