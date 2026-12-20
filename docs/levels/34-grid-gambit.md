# 34 · Гамбит сети / 34 · Grid Gambit

- **ID:** `campaign-34` (финальный этап 34 — объединение **Сторожей**, цепного **Патруля** и портальной логистики)
- **Внутренняя сложность:** `3 — сложная` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `6×4` (`16` плиток, `15` мостиков)
- **Смета кабеля (`Hardcore`):** `≤ 4 м` (`hardcoreMode: true`, `maxCableLength: 4`)
- **Отмены ходов (`Undo`):** `3` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `C`
- **Барьеры:** `(2,0)-(3,0) [B]`, `(1,2)-(1,3) [A]`, `(4,3)-(5,3) [C]`
- **Отсутствующие мостики:** `(2,2)-(2,3)`, `(3,2)-(3,3)`, `(5,2)-(5,3)`
- **Объекты:** `PATROL` (`r@(0,0)`, движется вправо `DOWN_RIGHT`), `2` сторожа `SENTRY` (`<@(2,3)` смотрит на `R`, `>@(4,3)` смотрит на `E`), `Tunnel Gun` (`G@(3,2)`), `1` репитер (`R@(1,3)`), `3` стены (`(5,0)`, `(1,1)`, `(2,1)`), `3` кнопки (`a@(2,0)`, `b@(2,2)`, `c@(5,2)`)

## Схема поля

```text
r.a. #
 ##   
 SbG c
 R<.>E
```

## Назначение и механики

Финал 5-й волны, сводящий воедино механику **Сторожей (`31–32`)** и схему **Обратного шлюза (`33`)** с обязательным десантом в тыл охраны до спуска к репитеру:
1. Сторож `<@(2,3)` держит под прицелом репитер `R(1,3)`, поэтому спуск за репитером со старта ведёт к немедленному `ALERT → ATTACK` — сначала нужно обезвредить нижнюю охрану.
2. Оставив катушку на `(1,2)`, игрок налегке забирает `G(3,2)`, открывает `[оранж@2,2]` + `[синий@3,3]` и **высаживается точно между двумя сторожами** (оба стоят спиной к `(3,3)`): по очереди снимает `<@(2,3)` и `>@(4,3)` с тыла, после чего порталом возвращается наверх.
3. Возвращение к `(1,2)` попадает в фазу Патруля на `a(2,0)`: игрок подхватывает катушку, подключает теперь безопасный `R(1,3)` (заклинивая барьер `A` кабелем) и оставляет катушку на репитере.
4. Далее повторяется манёвр «Обратного шлюза»: синхронизация Патруля с `B(2,2)` и телепортом `(3,0) ⇒ c(5,2)` для фиксации канала `C`, возврат к катушке на `R(1,3)` и кабельный прыжок `(2,3) ⇒ (4,3)` (2 муфты) к `E(5,3)` ровно за `4 м / 4 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `31` действие / `19` ходов (`shortestSolutions: 42240`, `explored: 98757`)
- **Итоговый кабель:** `4 м / 4 м`, муфт `cableJacks`: `2`, телепорт Патруля: `1×`, устранено Сторожей: `2` (`SENTRY@2,3 → SENTRY@4,3`)
- **Последовательность:** `[катушка] →x →x [оранж@2,2] [синий@3,3] ←x ←x [оранж@2,2] →x →x [синий@3,3] ←x ←x [катушка] ↓y [катушка] ↑y →x ←x →x →x [оранж@3,0] [синий@5,2] ←x ←x ↓y [катушка] [оранж@2,3] [синий@4,3] →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `TELEPORTED_PLAYER`, `ENEMY_ELIMINATED`, `SPOOL_PICKED`; телепорт Патруля (`≥ 1×`) и `cableJacks ≥ 2`.
- **Абляции (все 4 — `solvable=false`, `truncated=false`):** без `Tunnel Gun` (`explored: 28`), без Патруля (`explored: 5151`), без кнопки `B` (`explored: 74758`), смета `3 м` (`explored: 88572`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMzQgwrcgR3JpZCBHYW1iaXQiLCJ3Ijo2LCJoIjo0LCJ0IjpbWzAsMF0sWzEsMF0sWzIsMF0sWzMsMF0sWzUsMF0sWzEsMV0sWzIsMV0sWzEsMl0sWzIsMl0sWzMsMl0sWzUsMl0sWzEsM10sWzIsM10sWzMsM10sWzQsM10sWzUsM11dLCJlIjpbIjAsMC0xLDAiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIyLDAtMiwxIiwiMSwxLTIsMSIsIjEsMS0xLDIiLCIyLDEtMiwyIiwiMSwyLTIsMiIsIjEsMi0xLDMiLCIyLDItMywyIiwiMSwzLTIsMyIsIjIsMy0zLDMiLCIzLDMtNCwzIiwiNCwzLTUsMyJdLCJiciI6W1siMiwwLTMsMCIsIkIiXSxbIjEsMi0xLDMiLCJBIl0sWyI0LDMtNSwzIiwiQyJdXSwicCI6WzEsMl0sIngiOls1LDNdLCJ4YyI6IkMiLCJwZyI6WzMsMl0sIndsIjpbWzUsMF0sWzEsMV0sWzIsMV1dLCJtIjpbWzAsMCwiRFIiXSxbMiwzLCJVTCIsIlMiXSxbNCwzLCJEUiIsIlMiXV0sInIiOltbMSwzXV0sInBwIjpbWzIsMCwiQSJdLFsyLDIsIkIiXSxbNSwyLCJDIl1dLCJtYyI6NCwiaGMiOnRydWUsInV1IjpmYWxzZSwibXUiOjN9
```
