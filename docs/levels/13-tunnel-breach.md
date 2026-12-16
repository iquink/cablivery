# 13 · Туннельный пробой / 13 · Tunnel Breach

- **ID:** `campaign-13` (этап 13 — встроенный стартовый демо-уровень `createStarterLevel`)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `6×5` (`15` плиток, `14` мостиков; рабочая сетка редактора `6×6`)
- **Смета кабеля (`Hardcore`):** отключена (`hardcoreMode: false`, справочно `maxCableLength: 8`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Объекты:** `1` стена (`(1,0)`), `1` ящик (`(1,1)`), `1` репитер (`(1,2)`), `Tunnel Gun` (`(1,3)`), `1` патрульный баг `PATROL` (`(4,1)`, `DOWN_LEFT`)

## Схема поля (обрезанная `6×5`)

```text
S#.   
.o. . 
 .  . 
 G  ..
 .  .E
```
*(Репитер `R` на `(1,2)`, баг `d` стартует на `(4,1)` и патрулирует столбец `x=4` вниз-вверх.)*

## Назначение и механики

Сводный тренировочный этап: обход монолитной стены `#`, сдвиг деревянного ящика `(1,1)` в сторону, подключение репитера `R (1,2)`, подбор `Tunnel Gun` `(1,3)` и переброска кабеля через пропасть прямо на безопасный карман `(5,3)` в обход патрульного бага `PATROL` к серверу `E (5,4)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `8` действий (`shortestSolutions: 4`, `explored: 524`)
- **Итоговый кабель:** `7 м`, муфт `cableJacks`: `2`
- **Последовательность:** `↓y →x ↓y ↓y [оранж@5,3] [синий@1,4] ↓y ↓y`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `PUSHED_CRATE`, `PORTAL_GUN_PICKED`, `TELEPORTED_PLAYER` и наличие муфт `cableJacks`.
- **Абляция:** удаление `Tunnel Gun` делает уровень неразрешимым (`solvable=false`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTMgwrcgVHVubmVsIEJyZWFjaCIsInciOjYsImgiOjYsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMSwyXSxbMSwzXSxbMSw0XSxbNCwxXSxbNCwyXSxbNCwzXSxbNCw0XSxbNSwzXSxbNSw0XV0sImUiOlsiMCwwLTEsMCIsIjEsMC0yLDAiLCIwLDAtMCwxIiwiMSwwLTEsMSIsIjAsMS0xLDEiLCIxLDEtMiwxIiwiMSwxLTEsMiIsIjEsMi0xLDMiLCIxLDMtMSw0IiwiNCwxLTQsMiIsIjQsMi00LDMiLCI0LDMtNCw0IiwiNCw0LTUsNCIsIjUsMy01LDQiXSwicCI6WzAsMF0sIngiOls1LDRdLCJwZyI6WzEsM10sImMiOltbMSwxXV0sIndsIjpbWzEsMF1dLCJtIjpbWzQsMSwiREwiXV0sInIiOltbMSwyXV0sIm1jIjo4LCJ1dSI6dHJ1ZSwibXUiOjN9
```
