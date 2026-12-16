# 22 · Точная смета / 22 · Strict Budget

- **ID:** `campaign-22` (этап 22)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×3` (`11` плиток, `12` мостиков)
- **Смета кабеля (`Hardcore`):** `≤ 6 м` (`hardcoreMode: true`, `maxCableLength: 6`)
- **Отмены ходов (`Undo`):** ограничено — **`5` отмен** за раунд (`unlimitedUndos: false`, `maxUndos: 5`)
- **Канал выхода (`EXIT`):** нет
- **Отсутствующие мостики:** `(2,0)-(3,0)`
- **Объекты:** `Tunnel Gun` (`(1,0)`), `1` репитер (`(1,1)`), `1` стена (`(4,1)`), `1` патрульный баг `PATROL` (`(3,0)`, `DOWN_RIGHT`)

## Схема поля

```text
SG.r.
.R .#
   .E
```

## Назначение и механики

Первый этап со строгой сметой кабеля (`Hardcore ≤ 6 м`) и первым конечным лимитом отмен (`5` отмен). Отсутствие мостика `(2,0)-(3,0)` и стена `(4,1)` заставляют подобрать `Tunnel Gun`, подключить репитер `R (1,1)` и пробросить кабель порталом `(0,1) → (3,1)` строго за `6 м` (с учётом `+1 м` за нырок под фальшпол) мимо патрульного бага `r (3,0)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `7` действий (`shortestSolutions: 4`, `explored: 899`)
- **Итоговый кабель:** `6 / 6 м`, муфт `cableJacks`: `2`
- **Последовательность:** `→x ↓y [оранж@0,1] [синий@3,1] ←x ↓y →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `TELEPORTED_PLAYER`, муфты `cableJacks`.
- **Абляции:**
  - удаление `Tunnel Gun` → `solvable=false`;
  - ужесточение сметы до `5 м` → `solvable=false` (смета выверена вплотную до 1 м).
- **Проверка лимита `Undo`:** после `5` отмен `undoGame` блокируется до перезапуска раунда.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMjIgwrcgU3RyaWN0IEJ1ZGdldCIsInciOjUsImgiOjMsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbNCwwXSxbMCwxXSxbMSwxXSxbMywxXSxbNCwxXSxbMywyXSxbNCwyXV0sImUiOlsiMCwwLTEsMCIsIjAsMC0wLDEiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjMsMC00LDAiLCIzLDAtMywxIiwiNCwwLTQsMSIsIjAsMS0xLDEiLCIzLDEtNCwxIiwiMywxLTMsMiIsIjQsMS00LDIiLCIzLDItNCwyIl0sInAiOlswLDBdLCJ4IjpbNCwyXSwicGciOlsxLDBdLCJ3bCI6W1s0LDFdXSwibSI6W1szLDAsIkRSIl1dLCJyIjpbWzEsMV1dLCJtYyI6NiwiaGMiOnRydWUsInV1IjpmYWxzZSwibXUiOjV9
```
