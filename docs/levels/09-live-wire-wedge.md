# 09 · Живой клин / 09 · Live Wire Wedge

- **ID:** `campaign-09` (этап 9)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `6×3` (`14` плиток, `16` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `B`
- **Барьеры:** `(1,0)-(2,0) [C]`, `(2,1)-(3,1) [A]`, `(4,1)-(5,1) [B]`
- **Отсутствующие мостики:** `(1,0)-(1,1)`, `(2,0)-(2,1)`, `(3,0)-(3,1)`
- **Объекты:** `2` ящика (`(1,0)`, `(4,2)`), `1` стена (`(2,2)`), `3` кнопки (`b@(3,0)`, `a@(2,1)`, `c@(5,2)`)

## Схема поля

```text
.o.b  
.Sa..E
  #.oc
```

## Назначение и механики

Раскрывает без порталов уникальное правило Cablivery — **заклинивание барьера проложенным кабелем (`hasCableAcrossEdge`)** в связке со сбросом катушки и двукратным проходом налегке поверх собственного провода:
1. Если пройти через односторонний шлюз `a (2,1) → (3,1)` без катушки, барьер `A` захлопнется за спиной навсегда.
2. Монтажник тянет кабель через барьер `A` (механически заклинивая его открытым!), толкает нижний ящик `(4,2)` на `c (5,2)` (открывая верхний барьер `C`) и оставляет катушку на `(4,1)`.
3. Налегке он возвращается **поверх собственного кабеля через заклиненный барьер `A`** на левый фланг, проталкивает верхний ящик `(1,0)` через `C` на кнопку `b (3,0)` (открывая `EXIT [B]`), возвращается обратно поверх кабеля к катушке и завершает монтаж.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `22` действия (`shortestSolutions: 3`, `explored: 266`)
- **Итоговый кабель:** `6 м`, муфт `cableJacks`: `0`
- **Последовательность:** `→x →x ↓y →x ↑y [катушка] ←x ←x ←x ←x ↑y →x →x ←x ←x ↓y →x →x →x →x [катушка] →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PUSHED_CRATE`, `SPOOL_PICKED` + проход поверх кабеля налегке.
- **Абляции (все `solvable=false`):** удаление кнопки `A`, удаление кнопки `C`, удаление любого из двух ящиков; без сброса катушки неразрешим.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMDkgwrcgTGl2ZSBXaXJlIFdlZGdlIiwidyI6NiwiaCI6MywidCI6W1swLDBdLFsxLDBdLFsyLDBdLFszLDBdLFswLDFdLFsxLDFdLFsyLDFdLFszLDFdLFs0LDFdLFs1LDFdLFsyLDJdLFszLDJdLFs0LDJdLFs1LDJdXSwiZSI6WyIwLDAtMSwwIiwiMCwwLTAsMSIsIjEsMC0yLDAiLCIyLDAtMywwIiwiMCwxLTEsMSIsIjEsMS0yLDEiLCIyLDEtMywxIiwiMiwxLTIsMiIsIjMsMS00LDEiLCIzLDEtMywyIiwiNCwxLTUsMSIsIjQsMS00LDIiLCI1LDEtNSwyIiwiMiwyLTMsMiIsIjMsMi00LDIiLCI0LDItNSwyIl0sImJyIjpbWyIxLDAtMiwwIiwiQyJdLFsiMiwxLTMsMSIsIkEiXSxbIjQsMS01LDEiLCJCIl1dLCJwIjpbMSwxXSwieCI6WzUsMV0sInhjIjoiQiIsImMiOltbMSwwXSxbNCwyXV0sIndsIjpbWzIsMl1dLCJwcCI6W1szLDAsIkIiXSxbMiwxLCJBIl0sWzUsMiwiQyJdXSwidXUiOnRydWUsIm11IjozfQ==
```
