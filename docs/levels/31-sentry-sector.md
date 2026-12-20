# 31 · Сектор сторожей / 31 · Sentry Sector

- **ID:** `campaign-31` (этап 31 — дебют **Сторожа (`SENTRY`)** в сюжетной кампании)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×4` (`17` плиток, `22` мостика)
- **Смета кабеля (`Hardcore`):** `≤ 14 м` (`hardcoreMode: true`, `maxCableLength: 14`)
- **Отмены ходов (`Undo`):** `4` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 4`)
- **Канал выхода (`EXIT`):** не требуется
- **Барьеры:** нет
- **Отсутствующие мостики:** `(0,0)-(0,1)`, `(2,1)-(2,2)`, `(1,2)-(1,3)`
- **Объекты:** `4` сторожа `SENTRY` (`v@(2,0)`, `>@(1,1)`, `<@(4,1)`, `^@(2,2)`), `2` репитера (`R@(4,0)`, `R@(0,2)`)

## Схема поля

```text
S.v.R
.>..<
R.^. 
 ..E 
```

## Назначение и механики

Первый этап кампании со **Сторожами (`SENTRY`)** — неподвижными роботами с сектором атаки на 1 клетку вперёд (`ALERT → ATTACK`) и устранением при заходе сбоку/сзади:
1. Три разорванных мостика (`(0,0)-(0,1)`, `(2,1)-(2,2)`, `(1,2)-(1,3)`) задают порядок вскрытия перекрёстных секторов и не дают срезать вниз со старта.
2. На втором шаге нужно оставить катушку на `(1,0)`, коротко нырнуть вниз на `(1,1)` (сняв первого сторожа `>@(1,1)` с фланга без лишней петли кабеля) и вернуться за катушкой на `(1,0)`.
3. После этого открывается непрерывная трасса с последовательной зачисткой остальных трёх сторожей (`v@(2,0) → <@(4,1) → ^@(2,2)`), захватом обоих репитеров `R(4,0)` и `R(0,2)` и выходом в `E(3,3)` ровно в смете `14 м / 14 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `18` действий / `16` ходов (`shortestSolutions: 2`, `explored: 3358`)
- **Итоговый кабель:** `14 м / 14 м`, муфт `cableJacks`: `0`
- **Порядок устранения Сторожей:** `SENTRY@(1,1) → SENTRY@(2,0) → SENTRY@(4,1) → SENTRY@(2,2)`
- **Последовательность:** `→x [катушка] ↓y ↑y [катушка] →x →x →x ↓y ←x ←x ←x ←x ↓y →x →x →x ↓y`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `ENEMY_ELIMINATED`, `SPOOL_PICKED`.
- **Абляция:** ужесточение сметы до `13 м` — `solvable=false`, `truncated=false` (`explored: 6537`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMzEgwrcgU2VudHJ5IFNlY3RvciIsInciOjUsImgiOjQsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbNCwwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMywxXSxbNCwxXSxbMCwyXSxbMSwyXSxbMiwyXSxbMywyXSxbMSwzXSxbMiwzXSxbMywzXV0sImUiOlsiMCwwLTEsMCIsIjEsMC0yLDAiLCIxLDAtMSwxIiwiMiwwLTMsMCIsIjIsMC0yLDEiLCIzLDAtNCwwIiwiMywwLTMsMSIsIjQsMC00LDEiLCIwLDEtMSwxIiwiMCwxLTAsMiIsIjEsMS0yLDEiLCIxLDEtMSwyIiwiMiwxLTMsMSIsIjMsMS00LDEiLCIzLDEtMywyIiwiMCwyLTEsMiIsIjEsMi0yLDIiLCIyLDItMywyIiwiMiwyLTIsMyIsIjMsMi0zLDMiLCIxLDMtMiwzIiwiMiwzLTMsMyJdLCJwIjpbMCwwXSwieCI6WzMsM10sIm0iOltbMiwwLCJETCIsIlMiXSxbMSwxLCJEUiIsIlMiXSxbNCwxLCJVTCIsIlMiXSxbMiwyLCJVUiIsIlMiXV0sInIiOltbNCwwXSxbMCwyXV0sIm1jIjoxNCwiaGMiOnRydWUsInV1IjpmYWxzZSwibXUiOjR9
```
