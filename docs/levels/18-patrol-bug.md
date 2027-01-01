# 18 · Патрульный баг / 18 · Patrol Bug

- **ID:** `campaign-18` (этап 18)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×4` (`13` плиток, `14` мостиков)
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
   . 
```

## Назначение и механики

Обучает расчёту тактов патрульного бага `PATROL` (с мгновенным разворотом на 4-клеточной вертикали `x=3`, период `6` ходов) и риску `CABLE_CUT`: прямолинейная прокладка кабеля `S → R → E` выводит провод на `(3,0)` в фазе возврата бага и приводит к обрыву линии. Сместив фазу обходом через левую петлю `(0,0) → (0,2) → (1,2) → (1,0)` (либо сбросом катушки), игрок проходит `(3,0) → R(4,0) → E(4,1)` в безопасном окне.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `9` действий (`shortestSolutions: 1`, `explored: 466`)
- **Итоговый кабель:** `9 м`, муфт `cableJacks`: `0`
- **Последовательность:** `↓y ↓y →x ↑y ↑y →x →x →x ↓y`

## Проверки верификатора (`verifyCampaign.ts`)

- **Защита от пути «в лоб»:** кратчайший маршрут без учёта бага (`5` шагов) гарантированно приводит к `DEFEAT / CABLE_CUT`.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTggwrcgUGF0cm9sIEJ1ZyIsInciOjUsImgiOjQsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbNCwwXSxbMCwxXSxbMSwxXSxbMywxXSxbNCwxXSxbMCwyXSxbMSwyXSxbMywyXSxbMywzXV0sImUiOlsiMCwwLTEsMCIsIjAsMC0wLDEiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIzLDAtNCwwIiwiMywwLTMsMSIsIjQsMC00LDEiLCIwLDEtMSwxIiwiMCwxLTAsMiIsIjEsMS0xLDIiLCIzLDEtMywyIiwiMCwyLTEsMiIsIjMsMi0zLDMiXSwicCI6WzAsMF0sIngiOls0LDFdLCJtIjpbWzMsMSwiREwiXV0sInIiOltbNCwwXV0sInV1Ijp0cnVlLCJtdSI6M30=
```
