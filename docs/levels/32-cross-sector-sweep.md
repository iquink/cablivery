# 32 · Перекрёстный сектор / 32 · Cross-Sector Sweep

- **ID:** `campaign-32` (этап 32 — плотная зачистка сектора из 6 **Сторожей** в строгой смете)
- **Внутренняя сложность:** `3 — сложная` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `4×4` (`16` плиток, `22` мостика)
- **Смета кабеля (`Hardcore`):** `≤ 12 м` (`hardcoreMode: true`, `maxCableLength: 12`)
- **Отмены ходов (`Undo`):** `3` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** не требуется
- **Барьеры:** нет
- **Отсутствующие мостики:** `(1,0)-(1,1)`, `(2,1)-(2,2)`
- **Объекты:** `6` сторожей `SENTRY` (`<@(2,0)`, `v@(1,1)`, `^@(3,1)`, `>@(0,2)`, `v@(2,2)`, `^@(2,3)`), `2` репитера (`R@(3,0)`, `R@(0,3)`)

## Схема поля

```text
S.<R
.v.^
>.v.
R.^E
```

## Назначение и механики

Эскалация `31 · Сектор сторожей` на компактной квадратной сетке `4×4`, где **6 Сторожей** прикрывают секторы друг друга, а 82% достижимых состояний ведут в тупик:
1. Разрывы `(1,0)-(1,1)` и `(2,1)-(2,2)` отсекают верхнюю прямую и центр, вынуждая начинать спуск вниз на `(0,1)`.
2. Два коротких фланговых выхода налегке — на `(1,1)` (снятие `v@(1,1)`, чтобы открыть проход к `>@(0,2)`) и на `(3,1)` (снятие `^@(3,1)`, открывающее путь к `R(3,0)` и прямому спуску в `E(3,3)`) — экономят ровно те `4 м`, которых иначе не хватает в смете `12 м`.
3. Нижняя пара сторожей `v@(2,2)` и `^@(2,3)` остаётся нетронутой: кабель обходит их по правой кромке `(3,0) → (3,3)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `20` действий / `16` ходов (`shortestSolutions: 2`, `explored: 2562`)
- **Итоговый кабель:** `12 м / 12 м`, муфт `cableJacks`: `0`
- **Порядок устранения Сторожей:** `SENTRY@(1,1) → SENTRY@(0,2) → SENTRY@(3,1) → SENTRY@(2,0)`
- **Последовательность:** `↓y [катушка] →x ←x [катушка] ↓y ↓y →x ↑y ↑y →x [катушка] →x ←x [катушка] ↑y →x ↓y ↓y ↓y`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `ENEMY_ELIMINATED`, `SPOOL_PICKED`.
- **Абляция:** ужесточение сметы до `11 м` — `solvable=false`, `truncated=false` (`explored: 3098`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMzIgwrcgQ3Jvc3MtU2VjdG9yIFN3ZWVwIiwidyI6NCwiaCI6NCwidCI6W1swLDBdLFsxLDBdLFsyLDBdLFszLDBdLFswLDFdLFsxLDFdLFsyLDFdLFszLDFdLFswLDJdLFsxLDJdLFsyLDJdLFszLDJdLFswLDNdLFsxLDNdLFsyLDNdLFszLDNdXSwiZSI6WyIwLDAtMSwwIiwiMCwwLTAsMSIsIjEsMC0yLDAiLCIyLDAtMywwIiwiMiwwLTIsMSIsIjMsMC0zLDEiLCIwLDEtMSwxIiwiMCwxLTAsMiIsIjEsMS0yLDEiLCIxLDEtMSwyIiwiMiwxLTMsMSIsIjMsMS0zLDIiLCIwLDItMSwyIiwiMCwyLTAsMyIsIjEsMi0yLDIiLCIxLDItMSwzIiwiMiwyLTMsMiIsIjIsMi0yLDMiLCIzLDItMywzIiwiMCwzLTEsMyIsIjEsMy0yLDMiLCIyLDMtMywzIl0sInAiOlswLDBdLCJ4IjpbMywzXSwibSI6W1syLDAsIlVMIiwiUyJdLFsxLDEsIkRMIiwiUyJdLFszLDEsIlVSIiwiUyJdLFswLDIsIkRSIiwiUyJdLFsyLDIsIkRMIiwiUyJdLFsyLDMsIlVSIiwiUyJdXSwiciI6W1szLDBdLFswLDNdXSwibWMiOjEyLCJoYyI6dHJ1ZSwidXUiOmZhbHNlLCJtdSI6M30=
```
