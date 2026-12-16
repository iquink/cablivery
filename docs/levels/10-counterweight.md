# 10 · Противовес / 10 · Counterweight

- **ID:** `campaign-10` (этап 10)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×5` (`15` плиток, `16` мостиков), направление прохода — **сверху вниз** (`y: 0 → 4`)
- **Смета кабеля (`Hardcore`):** `≤ 7 м` (`hardcoreMode: true`)
- **Отмены ходов (`Undo`):** `5` отмен за раунд (`unlimitedUndos: false`, `maxUndos: 5`)
- **Канал выхода (`EXIT`):** `B`
- **Барьеры:** `(3,1)-(3,2) [A]`, `(3,4)-(4,4) [B]`
- **Отсутствующие мостики:** `(3,1)-(4,1)`, `(3,2)-(4,2)`, `(3,3)-(4,3)`, `(3,3)-(3,4)`
- **Объекты:** `2` ящика (`(2,1)`, `(3,2)`), `1` стена (`(2,2)`), `2` кнопки (`a@(0,1)`, `b@(3,3)`)

## Схема поля

```text
  S..
a.o..
  #o.
   b.
   E.
```

## Назначение и механики

Вертикальная головоломка на **каскад двух ящиков и двух сигнальных каналов `A → B`** в паре со сбросом катушки, шагом через свой провод и строгой сметой `7 м`:
1. Узел `(3,1)` нужен дважды: сначала чтобы толкнуть ящик #1 влево на `a(0,1)` (открывая барьер `A`), затем чтобы толкнуть ящик #2 вниз на `b(3,3)` (открывая барьер `B` и `EXIT`).
2. Если толкать ящик #1 с катушкой в руках, провод перекроет себе выход и запрёт игрока в левом коридоре (`solvableAfterMistake=false`).
3. Игрок делает `1 м` до `(3,0)`, сбрасывает катушку, налегке выставляет оба противовеса, возвращается поверх провода к катушке и спускает кабель по правой шахте ровно за `7 м` до `E(3,4)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `17` действий (`shortestSolutions: 1`, `explored: 579`)
- **Итоговый кабель:** `7 м / 7 м`, муфт `cableJacks`: `0`
- **Последовательность:** `→x [катушка] ↓y ←x ←x →x →x ↓y ↑y ↑y [катушка] →x ↓y ↓y ↓y ↓y ←x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PUSHED_CRATE`, `SPOOL_PICKED` + проход налегке поверх своего кабеля.
- **Абляции (все 5 — `solvable=false`):** без кнопки `A`, без кнопки `B`, без ящика #1, без ящика #2, смета `6 м`.
- **Ловушка:** толчок ящика #1 влево с катушкой в руках приводит к софтлоку без `Undo`.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTAgwrcgQ291bnRlcndlaWdodCIsInciOjUsImgiOjUsInQiOltbMiwwXSxbMywwXSxbNCwwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMywxXSxbNCwxXSxbMiwyXSxbMywyXSxbNCwyXSxbMywzXSxbNCwzXSxbMyw0XSxbNCw0XV0sImUiOlsiMiwwLTMsMCIsIjIsMC0yLDEiLCIzLDAtNCwwIiwiMywwLTMsMSIsIjQsMC00LDEiLCIwLDEtMSwxIiwiMSwxLTIsMSIsIjIsMS0zLDEiLCIyLDEtMiwyIiwiMywxLTMsMiIsIjQsMS00LDIiLCIyLDItMywyIiwiMywyLTMsMyIsIjQsMi00LDMiLCI0LDMtNCw0IiwiMyw0LTQsNCJdLCJiciI6W1siMywxLTMsMiIsIkEiXSxbIjMsNC00LDQiLCJCIl1dLCJwIjpbMiwwXSwieCI6WzMsNF0sInhjIjoiQiIsImMiOltbMiwxXSxbMywyXV0sIndsIjpbWzIsMl1dLCJwcCI6W1swLDEsIkEiXSxbMywzLCJCIl1dLCJtYyI6NywiaGMiOnRydWUsInV1IjpmYWxzZSwibXUiOjV9
```
