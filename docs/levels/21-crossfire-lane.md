# 21 · Перекрёстный след / 21 · Crossfire Lane

- **ID:** `campaign-21` (этап 21)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `6×3` (`15` плиток, `15` мостиков), направление прохода — **справа налево по нижней дуге к верхнему левому углу**
- **Смета кабеля (`Hardcore`):** `≤ 5 м` (`hardcoreMode: true`)
- **Отмены ходов (`Undo`):** `4` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 4`)
- **Канал выхода (`EXIT`):** `A`
- **Барьеры:** `(0,0)-(1,0) [A]`
- **Отсутствующие мостики:** `(1,1)-(1,2)`, `(3,0)-(4,0)`
- **Объекты:** `HUNTER` (`L@(5,2)`, смотрит влево `UP_LEFT`), `Tunnel Gun` (`G@(1,2)`), `1` репитер (`R@(2,0)`), `1` стена (`(3,1)`), `1` кнопка (`a@(0,2)`)

## Схема поля

```text
E.R..S
 . #. 
aG...L
```

## Назначение и механики

Связующее звено между вводным `20 · След без провода` и финальным `28 · По следу хищника` — **живая 5-шаговая погоня от `HUNTER` в паре с побегом и перенацеливанием `Tunnel Gun`**:
1. Спуск в нижний коридор с катушкой сразу приводит к поражению — нужно оставить катушку на `S(5,0)` и спуститься налегке на `(4,2)`, активируя `L(5,2)` (охотник краснеет и на следующем ходе стартует преследование).
2. Игрок убегает влево через всю линию к `G(1,2)`, на бегу подбирает `Tunnel Gun`, открывает `ORANGE@(0,2)` + `BLUE@(1,0)` и уходит порталом наверх.
3. Критический манёвр: сразу **переставить портал** (`ORANGE@(4,0)` + `BLUE@(1,1)`), чтобы закрыть выход на `(0,2)` — тогда `HUNTER` завершает 5-й шаг погони ровно на кнопке `a(0,2)` и остаётся там, открывая барьер `A` и `EXIT`, а игрок тем временем возвращается к катушке на `S(5,0)`.
4. Финал: нырок кабеля через разрыв `(4,0) ⇒ (3,0)` (2 муфты `cableJacks`) к `R(2,0)` и `E(0,0)` ровно в `5 м / 5 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `21` действие (`shortestSolutions: 256`, `explored: 4716`)
- **Итоговый кабель:** `5 м / 5 м`, муфт `cableJacks`: `2`
- **Живых шагов погони `HUNTER`:** `5`
- **Последовательность:** `[катушка] ←x ↓y ↓y ←x ←x ←x [оранж@0,2] [синий@1,0] ←x [оранж@4,0] [синий@1,1] ↓y →x [катушка] [оранж@4,0] [синий@3,0] ←x ←x ←x ←x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `TELEPORTED_PLAYER`, `SPOOL_PICKED`; не менее `5` шагов погони `HUNTER` и `cableJacks ≥ 2`.
- **Абляции (все 3 — `solvable=false`):** без `Tunnel Gun`, без `HUNTER`, смета `4 м`.
- **Ловушка:** спуск в нижний коридор с катушкой приводит к немедленному `DEFEAT`.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMjEgwrcgQ3Jvc3NmaXJlIExhbmUiLCJ3Ijo2LCJoIjozLCJ0IjpbWzAsMF0sWzEsMF0sWzIsMF0sWzMsMF0sWzQsMF0sWzUsMF0sWzEsMV0sWzMsMV0sWzQsMV0sWzAsMl0sWzEsMl0sWzIsMl0sWzMsMl0sWzQsMl0sWzUsMl1dLCJlIjpbIjAsMC0xLDAiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIzLDAtMywxIiwiNCwwLTUsMCIsIjQsMC00LDEiLCIzLDEtNCwxIiwiMywxLTMsMiIsIjQsMS00LDIiLCIwLDItMSwyIiwiMSwyLTIsMiIsIjIsMi0zLDIiLCIzLDItNCwyIiwiNCwyLTUsMiJdLCJiciI6W1siMCwwLTEsMCIsIkEiXV0sInAiOls1LDBdLCJ4IjpbMCwwXSwieGMiOiJBIiwicGciOlsxLDJdLCJ3bCI6W1szLDFdXSwibSI6W1s1LDIsIlVMIiwiSCJdXSwiciI6W1syLDBdXSwicHAiOltbMCwyLCJBIl1dLCJtYyI6NSwiaGMiOnRydWUsInV1IjpmYWxzZSwibXUiOjR9
```
