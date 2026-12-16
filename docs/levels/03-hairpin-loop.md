# 03 · Петля шпильки / 03 · Hairpin Loop

- **ID:** `campaign-03` (этап 3)
- **Внутренняя сложность:** `1 — вводная / простая` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `4×4` (`14` плиток, `18` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Отсутствующие мостики:** `(2,0)-(2,1)`, `(3,0)-(3,1)`
- **Объекты:** `1` репитер (`(2,1)`), `1` стена (`(2,2)`)

## Схема поля

```text
 ..E
S.R.
..#.
 ...
```

## Назначение и механики

Чистая головоломка на топологию запрета самопересечений кабеля без порталов, ящиков и багов: репитер `R (2,1)` стоит в двух шагах от старта, а выход `E (3,0)` — прямо над перекрёстком `(1,1)`, однако прямой заход `S → (1,1) → R (2,1)` перерезает собственным проводом обратный путь к `(1,0) → E`. Чтобы не запереться проводом, нужно обойти нижнюю дугу вокруг стены `# (2,2)` и зайти в репитер справа налево.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `12` действий (`shortestSolutions: 1`, `explored: 490`)
- **Итоговый кабель:** `12 м`, муфт `cableJacks`: `0`
- **Последовательность:** `↓y →x ↓y →x →x ↑y ↑y ←x ←x ↑y →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Подтверждено ровно `1` репитер (`expectedRepeaters: 1`).
- **Защита от пути «в лоб»:** прямой геометрический маршрут блокируется собственным кабелем.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMDMgwrcgSGFpcnBpbiBMb29wIiwidyI6NCwiaCI6NCwidCI6W1sxLDBdLFsyLDBdLFszLDBdLFswLDFdLFsxLDFdLFsyLDFdLFszLDFdLFswLDJdLFsxLDJdLFsyLDJdLFszLDJdLFsxLDNdLFsyLDNdLFszLDNdXSwiZSI6WyIxLDAtMiwwIiwiMSwwLTEsMSIsIjIsMC0zLDAiLCIwLDEtMSwxIiwiMCwxLTAsMiIsIjEsMS0yLDEiLCIxLDEtMSwyIiwiMiwxLTMsMSIsIjIsMS0yLDIiLCIzLDEtMywyIiwiMCwyLTEsMiIsIjEsMi0yLDIiLCIxLDItMSwzIiwiMiwyLTMsMiIsIjIsMi0yLDMiLCIzLDItMywzIiwiMSwzLTIsMyIsIjIsMy0zLDMiXSwicCI6WzAsMV0sIngiOlszLDBdLCJ3bCI6W1syLDJdXSwiciI6W1syLDFdXSwidXUiOnRydWUsIm11IjozfQ==
```
