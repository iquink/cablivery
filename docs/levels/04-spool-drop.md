# 04 · Сброс катушки / 04 · Spool Drop

- **ID:** `campaign-04` (этап 4)
- **Внутренняя сложность:** `1 — вводная / простая` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `3×3` (`6` плиток, `6` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Объекты:** `1` репитер (`(2,1)`), `1` ящик (`(1,1)`)

## Схема поля

```text
 S.
EoR
 . 
```

## Назначение и механики

Вводит свободный сброс и подбор катушки (`toggleSpool`): если толкнуть ящик `(1,1)` с катушкой в руках вниз на `(1,2)`, провод перекроет перекрёсток `(1,1)` и отрежет путь от репитера `R (2,1)` к серверу `E (0,1)`. Монтажник оставляет катушку на старте `(1,0)`, налегке расчищает перекрёсток ящиком, возвращается за катушкой и ведёт чистую линию через `R` к `E`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `8` действий (`shortestSolutions: 1`, `explored: 65`)
- **Итоговый кабель:** `4 м`, муфт `cableJacks`: `0`
- **Последовательность:** `[катушка] ↓y ↑y [катушка] →x ↓y ←x ←x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PUSHED_CRATE`, `SPOOL_PICKED`.
- **Защита от пути «в лоб»:** прямой геометрический маршрут без сброса катушки блокируется.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMDQgwrcgU3Bvb2wgRHJvcCIsInciOjMsImgiOjMsInQiOltbMSwwXSxbMiwwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMSwyXV0sImUiOlsiMSwwLTIsMCIsIjEsMC0xLDEiLCIyLDAtMiwxIiwiMCwxLTEsMSIsIjEsMS0yLDEiLCIxLDEtMSwyIl0sInAiOlsxLDBdLCJ4IjpbMCwxXSwiYyI6W1sxLDFdXSwiciI6W1syLDFdXSwidXUiOnRydWUsIm11IjozfQ==
```
