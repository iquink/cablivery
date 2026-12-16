# 05 · Деревянный ящик / 05 · Wooden Crate

- **ID:** `campaign-05` (этап 5)
- **Игровая сетка:** `5×3` (`9` плиток, `9` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Объекты:** `1` репитер (`(3,2)`), `1` ящик (`(1,1)`)

## Схема поля

```text
..   
So.. 
 . RE
```

## Назначение и механики

Обучает направлению толкания деревянных ящиков: если толкнуть ящик `(1,1)` вправо напрямую со старта `S (0,1)`, он заблокирует коридор к репитеру `R (3,2)`. Вместо этого нужно обойти сверху `(0,0) → (1,0)` и сдвинуть ящик вниз в карман `(1,2)`, освободив проход к репитеру и выходу `E (4,2)`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `7` действий (`shortestSolutions: 1`, `explored: 143`)
- **Итоговый кабель:** `7 м`, муфт `cableJacks`: `0`
- **Последовательность:** `↑y →x ↓y →x →x ↓y →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательное событие: `PUSHED_CRATE`.
- **Защита от пути «в лоб»:** и прямой геометрический маршрут, и кратчайший путь без учёта ящика блокируются.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMDUgwrcgV29vZGVuIENyYXRlIiwidyI6NSwiaCI6MywidCI6W1swLDBdLFsxLDBdLFswLDFdLFsxLDFdLFsyLDFdLFszLDFdLFsxLDJdLFszLDJdLFs0LDJdXSwiZSI6WyIwLDAtMSwwIiwiMCwwLTAsMSIsIjEsMC0xLDEiLCIwLDEtMSwxIiwiMSwxLTIsMSIsIjEsMS0xLDIiLCIyLDEtMywxIiwiMywxLTMsMiIsIjMsMi00LDIiXSwicCI6WzAsMV0sIngiOls0LDJdLCJjIjpbWzEsMV1dLCJyIjpbWzMsMl1dLCJ1dSI6dHJ1ZSwibXUiOjN9
```
