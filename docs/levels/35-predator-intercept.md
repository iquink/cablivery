# 35 · Перехват охотника / 35 · Predator Intercept

- **ID:** `campaign-35` (финальный этап 35 — живая погоня **Охотника (`HUNTER`)** и его перехват в портал на изолированную кнопку)
- **Внутренняя сложность:** `3 — сложная` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×4` (`18` плиток, `23` мостика)
- **Смета кабеля (`Hardcore`):** `≤ 4 м` (`hardcoreMode: true`, `maxCableLength: 4`)
- **Отмены ходов (`Undo`):** `3` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `C`
- **Барьеры:** `(3,3)-(4,3) [C]`
- **Отсутствующие мостики:** `(1,2)-(1,3)`, `(2,2)-(2,3)`
- **Объекты:** `HUNTER` (`L@(4,0)`, смотрит влево `UP_LEFT`), `Tunnel Gun` (`G@(0,2)`), `1` репитер (`R@(2,3)`), `4` стены (`(0,1)`, `(1,1)`, `(3,1)`, `(4,1)`), `1` кнопка (`c@(4,2)`)

## Схема поля

```text
 ...L
##.##
G.. c
S.R.E
```

## Назначение и механики

Компактная охотничья задача на **живую погоню (3 шага по следу + перехват на 4-м шаге через единственную пару порталов)** и минимальную кабельную трассу `4 м`:
1. На старте оставляем катушку на `S(0,3)`, поднимаемся на `G(0,2)` за `Tunnel Gun` и выходим через единственный проход `(2,1)` в верхний коридор на `(2,0)` — на дистанции 2 клетки от `HUNTER@(4,0)` срабатывает активация (красная трасса, первый шаг преследования — со следующего хода).
2. Уходим обратно вниз `(2,1) → (2,2) → (1,2)`, ведя **Охотника** по `chaseTrail` строго за собой (`(4,0) → (3,0) → (2,0) → (2,1)`).
3. С клетки `(1,2)` выставляем пару порталов `[оранж@2,2]` + `[синий@4,2]` и отступаем на `(0,2)`: следующим шагом Охотник наступает на `(2,2)` и **телепортируется на изолированную кнопку `c(4,2)`** (которая отрезана от выхода стеной `(4,1)` и отсутствием мостиков к центральной части), удерживая канал `C` открытым.
4. Возвращаемся на `S(0,3)`, подбираем катушку и прокладываем прямую линию `S(0,3) → (1,3) → R(2,3) → (3,3) → E(4,3)` ровно за `4 м / 4 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `18` действий / `14` ходов (`shortestSolutions: 112`, `explored: 121722`)
- **Итоговый кабель:** `4 м / 4 м`, муфт `cableJacks`: `0`, телепорт Охотника: `1×`, живых шагов погони `HUNTER`: `3` (+ 4-й шаг в портал)
- **Последовательность:** `[катушка] ↑y →x →x ↑y ↑y ↓y ↓y ←x [оранж@2,2] [синий@4,2] ←x ↓y [катушка] →x →x →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `SPOOL_PICKED`; телепорт Охотника (`≥ 1×`) и не менее `3` живых шагов погони `HUNTER`.
- **Абляции:**
  - без `Tunnel Gun`: `solvable=false`, `truncated=false` (`explored: 174`);
  - без Охотника: `solvable=false`, `truncated=false` (`explored: 165215`);
  - смета `3 м`: `solvable=false` (ограниченная проверка `250000` узлов; математически невозможна, так как `S(0,3) → R(2,3) → E(4,3)` требует не менее `4 м` даже с учётом порталов, поскольку на `R` и `E` нельзя ставить портал).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMzUgwrcgUHJlZGF0b3IgSW50ZXJjZXB0IiwidyI6NSwiaCI6NCwidCI6W1sxLDBdLFsyLDBdLFszLDBdLFs0LDBdLFswLDFdLFsxLDFdLFsyLDFdLFszLDFdLFs0LDFdLFswLDJdLFsxLDJdLFsyLDJdLFs0LDJdLFswLDNdLFsxLDNdLFsyLDNdLFszLDNdLFs0LDNdXSwiZSI6WyIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIyLDAtMiwxIiwiMywwLTQsMCIsIjMsMC0zLDEiLCI0LDAtNCwxIiwiMCwxLTEsMSIsIjAsMS0wLDIiLCIxLDEtMiwxIiwiMSwxLTEsMiIsIjIsMS0zLDEiLCIyLDEtMiwyIiwiMywxLTQsMSIsIjQsMS00LDIiLCIwLDItMSwyIiwiMCwyLTAsMyIsIjEsMi0yLDIiLCI0LDItNCwzIiwiMCwzLTEsMyIsIjEsMy0yLDMiLCIyLDMtMywzIiwiMywzLTQsMyJdLCJiciI6W1siMywzLTQsMyIsIkMiXV0sInAiOlswLDNdLCJ4IjpbNCwzXSwieGMiOiJDIiwicGciOlswLDJdLCJ3bCI6W1swLDFdLFsxLDFdLFszLDFdLFs0LDFdXSwibSI6W1s0LDAsIlVMIiwiSCJdXSwiciI6W1syLDNdXSwicHAiOltbNCwyLCJDIl1dLCJtYyI6NCwiaGMiOnRydWUsInV1IjpmYWxzZSwibXUiOjN9
```
