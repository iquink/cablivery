# 19 · Тихий обход / 19 · Silent Bypass

- **ID:** `campaign-19` (этап 19)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×4` (`10` плиток, `10` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Отсутствующие мостики:** `(1,1)-(2,1)`
- **Объекты:** `1` репитер (`(1,1)`), `1` патрульный баг `PATROL` (`(2,2)`, `DOWN_LEFT`)

## Схема поля

```text
S...E
.R.  
  d  
  .  
```

## Назначение и механики

Комбинирует подключение репитера, сброс катушки и пропуск такта налегке поверх собственного кабеля, чтобы проскочить перекрёсток `(2,0)` без столкновения с вертикально патрулирующим багом `d (2,2)` (4-клеточная вертикаль `(2,0)-(2,3)` с мгновенным разворотом) и без обрыва кабеля `CABLE_CUT`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `10` действий (`shortestSolutions: 8`, `explored: 175`)
- **Итоговый кабель:** `6 м`, муфт `cableJacks`: `0`
- **Последовательность:** `↓y →x ↑y [катушка] ←x →x [катушка] →x →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `SPOOL_PICKED` + перешагивание собственного кабеля налегке.
- **Защита от пути «в лоб»:** прямой маршрут блокируется багом.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTkgwrcgU2lsZW50IEJ5cGFzcyIsInciOjUsImgiOjQsInQiOltbMCwwXSxbMSwwXSxbMiwwXSxbMywwXSxbNCwwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMiwyXSxbMiwzXV0sImUiOlsiMCwwLTEsMCIsIjAsMC0wLDEiLCIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIyLDAtMiwxIiwiMywwLTQsMCIsIjAsMS0xLDEiLCIyLDEtMiwyIiwiMiwyLTIsMyJdLCJwIjpbMCwwXSwieCI6WzQsMF0sIm0iOltbMiwyLCJETCJdXSwiciI6W1sxLDFdXSwidXUiOnRydWUsIm11IjozfQ==
```
