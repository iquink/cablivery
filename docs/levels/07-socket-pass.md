# 07 · Сквозная розетка / 07 · Socket Pass

- **ID:** `campaign-07` (этап 7)
- **Внутренняя сложность:** `1 — вводная / простая` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×3` (`10` плиток, `10` мостиков), направление прохода — **справа налево** (`x: 4 → 0`)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `A`
- **Барьеры:** `(0,0)-(1,0) [A]`
- **Отсутствующие мостики:** `(1,0)-(1,1)`, `(2,0)-(3,0)`
- **Объекты:** `1` ящик (`(3,1)`), `1` репитер (`R@(2,1)`), `1` кнопка (`a@(1,1)`)

## Схема поля

```text
E... 
 aRo.
   .S
```

## Назначение и механики

Вводная задача на неочевидное правило ядра `isCellBlockedForCrate`: **деревянный ящик свободно проходит сквозь клетку с репитером `R`** (не подключая его), а розетка на время прохождения скрывается под ящиком.
- Над ящиком `(3,1)` расположена тупиковая клетка `(3,0)`: если зайти снизу и толкнуть ящик вверх, он запирается в тупике (`solvableAfterMistake=false`).
- Правильный проход справа налево: обойти ящик справа `(4,2) → (4,1)`, протолкнуть его двумя шагами влево прямо сквозь репитер `R(2,1)` на кнопку `a(1,1)`, запитать освободившийся репитер по пути и довести кабель до `E(0,0)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `6` действий (`shortestSolutions: 1`, `explored: 139`)
- **Итоговый кабель:** `6 м`, муфт `cableJacks`: `0`
- **Последовательность:** `↑y ←x ←x ↑y ←x ←x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `PUSHED_CRATE`; число репитеров — `1`.
- **Абляции (все `solvable=false`):** удаление ящика (`crates = []`), удаление кнопки `A` (`pressurePlates = []`).
- **Ловушка:** толчок ящика вверх в тупик `(3,0)` подтверждённо даёт софтлок без `Undo`.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMDcgwrcgU29ja2V0IFBhc3MiLCJ3Ijo1LCJoIjozLCJ0IjpbWzAsMF0sWzEsMF0sWzIsMF0sWzMsMF0sWzEsMV0sWzIsMV0sWzMsMV0sWzQsMV0sWzMsMl0sWzQsMl1dLCJlIjpbIjAsMC0xLDAiLCIxLDAtMiwwIiwiMiwwLTIsMSIsIjMsMC0zLDEiLCIxLDEtMiwxIiwiMiwxLTMsMSIsIjMsMS00LDEiLCIzLDEtMywyIiwiNCwxLTQsMiIsIjMsMi00LDIiXSwiYnIiOltbIjAsMC0xLDAiLCJBIl1dLCJwIjpbNCwyXSwieCI6WzAsMF0sInhjIjoiQSIsImMiOltbMywxXV0sInIiOltbMiwxXV0sInBwIjpbWzEsMSwiQSJdXSwidXUiOnRydWUsIm11IjozfQ==
```
