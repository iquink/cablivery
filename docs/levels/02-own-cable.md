# 02 · Свой провод / 02 · Own Cable

- **ID:** `campaign-02` (этап 2)
- **Внутренняя сложность:** `1 — вводная / простая` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `4×4` (`11` плиток, `11` мостиков)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Объекты:** `1` репитер (`(2,1)`)

## Схема поля

```text
 E  
S.R.
.  .
....
```

## Назначение и механики

Обучает правилу запрета самопересечений кабеля: прямой ход `S (0,1) → (1,1) → R (2,1)` перекрывает собственным проводом возврат к выходу `E (1,0)`. Чтобы подключить репитер и выйти к серверу, необходимо обойти петлю по нижнему контуру против часовой стрелки.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `10` действий (`shortestSolutions: 1`, `explored: 165`)
- **Итоговый кабель:** `10 м`, муфт `cableJacks`: `0`
- **Последовательность:** `↓y ↓y →x →x →x ↑y ↑y ←x ←x ↑y`

## Проверки верификатора (`verifyCampaign.ts`)

- **Защита от пути «в лоб»:** кратчайший геометрический маршрут `S → R → E` блокируется собственным наземным кабелем.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMDIgwrcgT3duIENhYmxlIiwidyI6NCwiaCI6NCwidCI6W1sxLDBdLFswLDFdLFsxLDFdLFsyLDFdLFszLDFdLFswLDJdLFszLDJdLFswLDNdLFsxLDNdLFsyLDNdLFszLDNdXSwiZSI6WyIxLDAtMSwxIiwiMCwxLTEsMSIsIjAsMS0wLDIiLCIxLDEtMiwxIiwiMiwxLTMsMSIsIjMsMS0zLDIiLCIwLDItMCwzIiwiMywyLTMsMyIsIjAsMy0xLDMiLCIxLDMtMiwzIiwiMiwzLTMsMyJdLCJwIjpbMCwxXSwieCI6WzEsMF0sInIiOltbMiwxXV0sInV1Ijp0cnVlLCJtdSI6M30=
```
