# 01 · Первый контур / 01 · First Circuit

- **ID:** `campaign-01` (этап 1)
- **Внутренняя сложность:** `1 — вводная / простая` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `4×3` (`7` плиток, `6` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Объекты:** `1` репитер (`(2,2)`)

## Схема поля

```text
S.  
 . E
 .R.
```

## Назначение и механики

Вводный этап кампании: знакомит с пошаговым перемещением, автоматической прокладкой кабеля за монтажником и обязательным подключением промежуточной розетки-репитера `R` перед выходом `EXIT`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `6` действий (`shortestSolutions: 1`, `explored: 34`)
- **Итоговый кабель:** `6 м`, муфт `cableJacks`: `0`
- **Последовательность:** `→x ↓y ↓y →x →x ↑y`

## Проверки верификатора (`verifyCampaign.ts`)

- **Абляция:** разрыв мостика `(1,2)-(2,2)` перед репитером делает уровень неразрешимым (`solvable=false`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMDEgwrcgRmlyc3QgQ2lyY3VpdCIsInciOjQsImgiOjMsInQiOltbMCwwXSxbMSwwXSxbMSwxXSxbMywxXSxbMSwyXSxbMiwyXSxbMywyXV0sImUiOlsiMCwwLTEsMCIsIjEsMC0xLDEiLCIxLDEtMSwyIiwiMywxLTMsMiIsIjEsMi0yLDIiLCIyLDItMywyIl0sInAiOlswLDBdLCJ4IjpbMywxXSwiciI6W1syLDJdXSwidXUiOnRydWUsIm11IjozfQ==
```
