# 12 · Туннельная пушка / 12 · Tunnel Gun

- **ID:** `campaign-12` (этап 12)
- **Внутренняя сложность:** `1 — вводная / простая` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×3` (`7` плиток, `5` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Объекты:** `Tunnel Gun` (`(1,0)`), `1` репитер (`(3,1)`)

## Схема поля

```text
SG . 
 . R 
   .E
```

## Назначение и механики

Вводит `Tunnel Gun` и прокладку кабеля под фальшполом через пропасть: монтажник подбирает пушку на `(1,0)`, стреляет оранжевым порталом через разрыв на `(3,0)` и синим на `(1,1)`, заходит с катушкой в портал (устанавливаются две муфты `cableJacks`, расход `+1 м` за нырок под фальшпол) и доводит кабель через `R (3,1)` к `E (4,2)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `7` действий (`shortestSolutions: 4`, `explored: 129`)
- **Итоговый кабель:** `6 м`, муфт `cableJacks`: `2`
- **Последовательность:** `→x [оранж@3,0] [синий@1,1] ↓y ↓y ↓y →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `TELEPORTED_PLAYER` и наличие муфт `cableJacks`.
- **Абляция:** удаление `Tunnel Gun` делает уровень неразрешимым (`solvable=false`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTIgwrcgVHVubmVsIEd1biIsInciOjUsImgiOjMsInQiOltbMCwwXSxbMSwwXSxbMywwXSxbMSwxXSxbMywxXSxbMywyXSxbNCwyXV0sImUiOlsiMCwwLTEsMCIsIjEsMC0xLDEiLCIzLDAtMywxIiwiMywxLTMsMiIsIjMsMi00LDIiXSwicCI6WzAsMF0sIngiOls0LDJdLCJwZyI6WzEsMF0sInIiOltbMywxXV0sInV1Ijp0cnVlLCJtdSI6M30=
```
