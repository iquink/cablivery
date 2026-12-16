# 11 · Грузовой телепорт / 11 · Cargo Teleport

- **ID:** `campaign-11` (этап 11)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×3` (`10` плиток, `9` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `A`
- **Барьеры:** `(2,2)-(3,2) [A]`
- **Объекты:** `Tunnel Gun` (`(2,0)`), `1` ящик (`(1,2)`), `1` изолированная кнопка `A` (`(4,0)`)

## Схема поля

```text
..G a
. S  
.o.E 
```

## Назначение и механики

Обучает телепортации деревянного ящика на изолированную кнопку: кнопка `a (4,0)` отрезана пропастью, но видна по прямой из клетки `G (2,0)`. Монтажник поднимается за пушкой на `(2,0)`, ставит портал на кнопку `(4,0)` и ответный портал на `(2,2)`, обходит слева `(0,0) → (0,2)` и заталкивает ящик `(1,2)` в портал `(2,2) → (4,0)`, открывая барьер `A` и выход `E (3,2)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `10` действий (`shortestSolutions: 8`, `explored: 4167`)
- **Итоговый кабель:** `8 м`, муфт `cableJacks`: `0`
- **Последовательность:** `↑y [оранж@4,0] [синий@2,2] ←x ←x ↓y ↓y →x →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `TELEPORTED_CRATE`.
- **Абляции:** удаление `Tunnel Gun`, ящика или кнопки `A` делает уровень неразрешимым (`solvable=false`).
- **Защита от пути «в лоб»:** прямой маршрут блокируется барьером `A`.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTEgwrcgQ2FyZ28gVGVsZXBvcnQiLCJ3Ijo1LCJoIjozLCJ0IjpbWzAsMF0sWzEsMF0sWzIsMF0sWzQsMF0sWzAsMV0sWzIsMV0sWzAsMl0sWzEsMl0sWzIsMl0sWzMsMl1dLCJlIjpbIjAsMC0xLDAiLCIwLDAtMCwxIiwiMSwwLTIsMCIsIjIsMC0yLDEiLCIwLDEtMCwyIiwiMiwxLTIsMiIsIjAsMi0xLDIiLCIxLDItMiwyIiwiMiwyLTMsMiJdLCJiciI6W1siMiwyLTMsMiIsIkEiXV0sInAiOlsyLDFdLCJ4IjpbMywyXSwieGMiOiJBIiwicGciOlsyLDBdLCJjIjpbWzEsMl1dLCJwcCI6W1s0LDAsIkEiXV0sInV1Ijp0cnVlLCJtdSI6M30=
```
