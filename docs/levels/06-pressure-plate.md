# 06 · Нажимная плита / 06 · Pressure Plate

- **ID:** `campaign-06` (этап 6)
- **Внутренняя сложность:** `1 — вводная / простая` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `4×3` (`8` плиток, `9` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `A`
- **Барьеры:** `(2,0)-(3,0) [A]`
- **Объекты:** `1` ящик (`(1,1)`), `1` кнопка `A` (`(1,0)`) *(репитер перед выходом убран как избыточный)*

## Схема поля

```text
 a.E
So. 
..  
```

## Назначение и механики

Закрепляет обход ящика с нужной стороны для постановки на нажимную кнопку `a (1,0)`: заходим снизу `(0,2) → (1,2)`, толкаем ящик вверх на кнопку `a` (открывая одновременно барьер `A` и выход `EXIT`), затем ведём кабель напрямую к серверу `E (3,0)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `6` действий (`shortestSolutions: 1`, `explored: 92`)
- **Итоговый кабель:** `6 м`, муфт `cableJacks`: `0`
- **Последовательность:** `↓y →x ↑y →x ↑y →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Подтверждено отсутствие лишних репитеров (`expectedRepeaters: 0`).
- Обязательное событие: `PUSHED_CRATE`.
- **Абляции:** удаление кнопки `A` или ящика делает уровень неразрешимым (`solvable=false`).
- **Защита от пути «в лоб»:** прямой маршрут блокируется.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMDYgwrcgUHJlc3N1cmUgUGxhdGUiLCJ3Ijo0LCJoIjozLCJ0IjpbWzEsMF0sWzIsMF0sWzMsMF0sWzAsMV0sWzEsMV0sWzIsMV0sWzAsMl0sWzEsMl1dLCJlIjpbIjEsMC0yLDAiLCIxLDAtMSwxIiwiMiwwLTMsMCIsIjIsMC0yLDEiLCIwLDEtMSwxIiwiMCwxLTAsMiIsIjEsMS0yLDEiLCIxLDEtMSwyIiwiMCwyLTEsMiJdLCJiciI6W1siMiwwLTMsMCIsIkEiXV0sInAiOlswLDFdLCJ4IjpbMywwXSwieGMiOiJBIiwiYyI6W1sxLDFdXSwicHAiOltbMSwwLCJBIl1dLCJ1dSI6dHJ1ZSwibXUiOjN9
```
