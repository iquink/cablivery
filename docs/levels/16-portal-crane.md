# 16 · Портальный кран / 16 · Portal Crane

- **ID:** `campaign-16` (этап 16)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×3` (`12` плиток, `11` мостиков), направление прохода — **справа налево и снизу вверх**
- **Смета кабеля (`Hardcore`):** `≤ 7 м` (`hardcoreMode: true`)
- **Отмены ходов (`Undo`):** `4` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 4`)
- **Канал выхода (`EXIT`):** `A`
- **Отсутствующие мостики:** `(1,1)-(1,2)`, `(2,1)-(2,2)`
- **Объекты:** `Tunnel Gun` (`G@(3,0)`), ящик на заблокированном сервере `X@(1,1)`, `1` репитер (`R@(2,2)`), `1` изолированная кнопка (`a@(0,0)`)

## Схема поля

```text
a  GS
.X. .
..R..
```

## Назначение и механики

Кульминация портальной волны, объединяющая **`Tunnel Gun` (нырок кабеля + телепортация ящика)** с **рискованным терминалом `EXIT` под ящиком**:
1. Изолированная кнопка `a(0,0)` доступна только через портал, а ящик стартует прямо на `X(1,1)`. Если сдвинуть ящик с `X` вправо в тупик `(2,1)` без подготовленного портала — необратимый софтлок (`solvableAfterMistake=false`).
2. Игрок сбрасывает катушку на `S(4,0)`, подбирает `G(3,0)`, ставит `ORANGE@(3,2)`, возвращается за катушкой, открывает `BLUE@(3,0)` и ныряет с кабелем `(3,0) ⇒ (3,2)` (2 муфты `cableJacks`, экономия `1 м`).
3. Запитав `R(2,2)`, игрок открывает `ORANGE@(2,1)` и `BLUE@(0,0)` с позиции `(0,1)` и толкает ящик с `X(1,1)` в портал на `a(0,0)`: сервер `EXIT` мгновенно выезжает (игрок остаётся на `(0,1)`), а следующий шаг `→x` завершает монтаж ровно в `7 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `15` действий (`shortestSolutions: 32`, `explored: 25970`)
- **Итоговый кабель:** `7 м / 7 м`, муфт `cableJacks`: `2`
- **Последовательность:** `[катушка] ←x [оранж@3,2] →x [катушка] [синий@3,0] ←x ←x [оранж@2,1] ←x ←x ↑y [синий@0,0] →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PORTAL_GUN_PICKED`, `SPOOL_PICKED`, `TELEPORTED_PLAYER`, `TELEPORTED_CRATE`; наличие `cableJacks ≥ 2`.
- **Абляции (все `solvable=false`):** без `Tunnel Gun`, без ящика на `X`.
- **Ловушка:** сдвиг ящика с `X(1,1)` в тупик `(2,1)` без портала даёт подтверждённый софтлок (`solvableAfterMistake=false`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTYgwrcgUG9ydGFsIENyYW5lIiwidyI6NSwiaCI6MywidCI6W1swLDBdLFszLDBdLFs0LDBdLFswLDFdLFsxLDFdLFsyLDFdLFs0LDFdLFswLDJdLFsxLDJdLFsyLDJdLFszLDJdLFs0LDJdXSwiZSI6WyIwLDAtMCwxIiwiMywwLTQsMCIsIjQsMC00LDEiLCIwLDEtMSwxIiwiMCwxLTAsMiIsIjEsMS0yLDEiLCI0LDEtNCwyIiwiMCwyLTEsMiIsIjEsMi0yLDIiLCIyLDItMywyIiwiMywyLTQsMiJdLCJwIjpbNCwwXSwieCI6WzEsMV0sInhjIjoiQSIsInBnIjpbMywwXSwiYyI6W1sxLDFdXSwiciI6W1syLDJdXSwicHAiOltbMCwwLCJBIl1dLCJtYyI6NywiaGMiOnRydWUsInV1IjpmYWxzZSwibXUiOjR9
```
