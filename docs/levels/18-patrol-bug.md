# 18 · Патрульный баг / 18 · Patrol Bug

- **ID:** `campaign-18` (этап 18)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×3` (`12` плиток, `13` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Отсутствующие мостики:** `(3,1)-(4,1)`
- **Объекты:** `1` репитер (`(4,0)`), `1` патрульный баг `PATROL` (`(3,1)`, `DOWN_LEFT`)

## Схема поля

```text
S...R
.. dE
.. . 
```

## Назначение и механики

Обучает расчёту тактов патрульного бага `PATROL` и риску `CABLE_CUT`: прямолинейная прокладка кабеля `S → R → E` выводит провод на клетку `(3,0)` ровно в тот такт, когда баг поднимается туда из столбца `x=3` и перекусывает линию. Сбросив катушку на `(3,0)` и сбив фазу двумя безопасными шагами налегке (`←x →x`), игрок успевает завершить монтаж на `E (4,1)` до возврата бага.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `9` действий (`shortestSolutions: 3`, `explored: 484`)
- **Итоговый кабель:** `5 м`, муфт `cableJacks`: `0`
- **Последовательность:** `→x →x →x [катушка] ←x →x [катушка] →x ↓y`

## Проверки верификатора (`verifyCampaign.ts`)

- **Защита от пути «в лоб»:** кратчайший маршрут без учёта бага (`5` шагов) гарантированно приводит к `DEFEAT / CABLE_CUT`.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTQgwrcgUGF0cm9sIEJ1ZyIsInciOjUsImgiOjMsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbNCwwXSxbMCwxXSxbMSwxXSxbMywxXSxbNCwxXSxbMCwyXSxbMSwyXSxbMywyXV0sImUiOlsiMCwwLTEsMCIsIjAsMC0wLDEiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIzLDAtNCwwIiwiMywwLTMsMSIsIjQsMC00LDEiLCIwLDEtMSwxIiwiMCwxLTAsMiIsIjEsMS0xLDIiLCIzLDEtMywyIiwiMCwyLTEsMiJdLCJwIjpbMCwwXSwieCI6WzQsMV0sIm0iOltbMywxLCJETCJdXSwiciI6W1s0LDBdXSwidXUiOnRydWUsIm11IjozfQ=="
```
