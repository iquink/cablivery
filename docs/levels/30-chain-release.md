# 30 · Цепной выпуск / 30 · Chain Release

- **ID:** `campaign-30` (этап 30 — такт Патруля и цепочка барьеров `A → B → C` без порталов)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `4×4` (`13` плиток, `14` мостиков)
- **Смета кабеля (`Hardcore`):** `≤ 4 м` (`hardcoreMode: true`, `maxCableLength: 4`)
- **Отмены ходов (`Undo`):** `4` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 4`)
- **Канал выхода (`EXIT`):** `C`
- **Барьеры:** `(1,0)-(2,0) [B]`, `(0,2)-(0,3) [A]`, `(2,3)-(3,3) [C]`
- **Отсутствующие мостики:** `(1,1)-(1,2)`, `(2,2)-(2,3)`
- **Объекты:** `PATROL` (`r@(0,0)`, движется вправо `DOWN_RIGHT`), `1` репитер (`R@(0,3)`), `3` стены (`(3,0)`, `(0,1)`, `(1,1)`), `3` кнопки (`a@(1,0)`, `b@(2,2)`, `c@(2,0)`)

## Схема поля

```text
rac#
##  
S.b 
R..E
```

## Назначение и механики

Компактная головоломка на **точный такт Патруля без `Tunnel Gun`** с единственным кратчайшим решением (`shortestSolutions: 1`), подготавливающая схему цепного выпуска для этапов `33` и `34`:
1. На старте барьер `A` закрывает спуск к `R(0,3)`, а Патруль ходит по верхнему отрезку `(0,0) ↔ a(1,0)`, упираясь в закрытый барьер `B`.
2. Два холостых шага налегке (`[катушка] →x ←x [катушка]`) синхронизируют монтажника с моментом разворота Патруля на `a(1,0)`: барьер `A` открывается, монтажник с катушкой спускается на `R(0,3)`, **заклинивает барьер `A` кабелем** и протягивает провод на `(1,3)`.
3. Оставив катушку на `(1,3)`, игрок выходит налегке к `b(2,2)` ровно в тот такт, когда Патруль снова подходит к барьеру `B`: шлагбаум открывается перед ним, Патруль проскакивает на `c(2,0)` и задерживается у стены `#(3,0)`, пока разворачивается.
4. Игрок успевает вернуться на `(1,3)`, подхватить катушку и проложить оставшиеся `2 м` через открытый барьер `C` к `E(3,3)` ровно за `4 м / 4 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `14` действий / `10` ходов (`shortestSolutions: 1`, `explored: 224`)
- **Итоговый кабель:** `4 м / 4 м`, муфт `cableJacks`: `0`
- **Последовательность:** `[катушка] →x ←x [катушка] ↓y →x [катушка] ↑y →x ←x ↓y [катушка] →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `SPOOL_PICKED`.
- **Абляции (все 3 — `solvable=false`, `truncated=false`):** без Патруля (`explored: 42`), без кнопки `B` (`explored: 154`), смета `3 м` (`explored: 215`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMzAgwrcgQ2hhaW4gUmVsZWFzZSIsInciOjQsImgiOjQsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbMCwxXSxbMSwxXSxbMCwyXSxbMSwyXSxbMiwyXSxbMCwzXSxbMSwzXSxbMiwzXSxbMywzXV0sImUiOlsiMCwwLTEsMCIsIjAsMC0wLDEiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIwLDEtMSwxIiwiMCwxLTAsMiIsIjAsMi0xLDIiLCIwLDItMCwzIiwiMSwyLTIsMiIsIjEsMi0xLDMiLCIwLDMtMSwzIiwiMSwzLTIsMyIsIjIsMy0zLDMiXSwiYnIiOltbIjEsMC0yLDAiLCJCIl0sWyIwLDItMCwzIiwiQSJdLFsiMiwzLTMsMyIsIkMiXV0sInAiOlswLDJdLCJ4IjpbMywzXSwieGMiOiJDIiwid2wiOltbMywwXSxbMCwxXSxbMSwxXV0sIm0iOltbMCwwLCJEUiJdXSwiciI6W1swLDNdXSwicHAiOltbMSwwLCJBIl0sWzIsMCwiQyJdLFsyLDIsIkIiXV0sIm1jIjo0LCJoYyI6dHJ1ZSwidXUiOmZhbHNlLCJtdSI6NH0=
```
