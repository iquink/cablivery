# 33 · Обратный шлюз / 33 · Reverse Lock

- **ID:** `campaign-33` (этап 33 — цепной выпуск Патруля `A → B → C` через телепортацию на изолированный остров)
- **Внутренняя сложность:** `3 — сложная` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `6×4` (`17` плиток, `17` мостиков)
- **Смета кабеля (`Hardcore`):** `≤ 4 м` (`hardcoreMode: true`, `maxCableLength: 4`)
- **Отмены ходов (`Undo`):** `3` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** `C`
- **Барьеры:** `(2,0)-(3,0) [B]`, `(1,2)-(1,3) [A]`, `(4,3)-(5,3) [C]`
- **Отсутствующие мостики:** `(2,2)-(2,3)`, `(3,0)-(3,1)`, `(3,2)-(3,3)`, `(5,2)-(5,3)`
- **Объекты:** `PATROL` (`r@(0,0)`, движется вправо `DOWN_RIGHT`), `Tunnel Gun` (`G@(3,1)`), `1` репитер (`R@(1,3)`), `3` стены (`(5,0)`, `(1,1)`, `(2,1)`), `4` кнопки (`a@(2,0)`, `b@(2,2)`, `b@(3,2)`, `c@(5,2)`)

## Схема поля

```text
r.a. #
 ##G  
 Sbb c
 R...E
```

## Назначение и механики

Усложнённое развитие `30 · Цепной выпуск`: кнопка `c(5,2)` вынесена на изолированный остров, а нижний коридор `R → E` длиннее сметы `4 м`, поэтому `Tunnel Gun` решает сразу две задачи — **переброску Патруля** и **кабельный срез**:
1. Два холостых шага налегке (`[катушка] →x ←x [катушка]`) подгоняют Патруль точно к `a(2,0)` — барьер `A` открывается, монтажник с катушкой спускается на `R(1,3)` (`1 м`), заклинивая барьер `A` кабелем.
2. Оставив катушку на `R(1,3)`, игрок возвращается наверх, подбирает `G(3,1)` через боковой проход `(3,2) → (3,1) → (3,2)` и открывает пару порталов `[оранж@3,0]` + `[синий@5,2]`.
3. Двухтактный проход по сдвоенным кнопкам `b(3,2) → b(2,2)` (логика «ИЛИ» удерживает шлагбаум `B` открытым 2 хода) выпускает Патруль с мгновенным разворотом через `(2,0) → (3,0)` прямо в портал на остров `c(5,2)`, навсегда фиксируя канал `C`.
4. Вернувшись к катушке на `R(1,3)`, игрок ставит `[оранж@2,3]` + `[синий@4,3]` (экономия 2 клеток нижнего коридора ценой `+1 м` и `2` муфт) и доходит до `E(5,3)` ровно за `4 м / 4 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `23` действия / `15` ходов (`shortestSolutions: 1696`, `explored: 75938`)
- **Итоговый кабель:** `4 м / 4 м`, муфт `cableJacks`: `2`, телепорт Патруля: `1×`
- **Последовательность:** `[катушка] →x ←x [катушка] ↓y [катушка] ↑y →x ←x →x →x ↑y ↓y [оранж@3,0] [синий@5,2] ←x ←x ↓y [катушка] [оранж@2,3] [синий@4,3] →x →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `TELEPORTED_PLAYER`, `SPOOL_PICKED`; телепорт Патруля (`≥ 1×`) и `cableJacks ≥ 2`.
- **Абляции (все 4 — `solvable=false`, `truncated=false`):** без `Tunnel Gun` (`explored: 191`), без Патруля (`explored: 6105`), без кнопки `B` (`explored: 59694`), смета `3 м` (`explored: 72473`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMzMgwrcgUmV2ZXJzZSBMb2NrIiwidyI6NiwiaCI6NCwidCI6W1swLDBdLFsxLDBdLFsyLDBdLFszLDBdLFs1LDBdLFsxLDFdLFsyLDFdLFszLDFdLFsxLDJdLFsyLDJdLFszLDJdLFs1LDJdLFsxLDNdLFsyLDNdLFszLDNdLFs0LDNdLFs1LDNdXSwiZSI6WyIwLDAtMSwwIiwiMSwwLTIsMCIsIjEsMC0xLDEiLCIyLDAtMywwIiwiMiwwLTIsMSIsIjEsMS0yLDEiLCIxLDEtMSwyIiwiMiwxLTMsMSIsIjIsMS0yLDIiLCIzLDEtMywyIiwiMSwyLTIsMiIsIjEsMi0xLDMiLCIyLDItMywyIiwiMSwzLTIsMyIsIjIsMy0zLDMiLCIzLDMtNCwzIiwiNCwzLTUsMyJdLCJiciI6W1siMiwwLTMsMCIsIkIiXSxbIjEsMi0xLDMiLCJBIl0sWyI0LDMtNSwzIiwiQyJdXSwicCI6WzEsMl0sIngiOls1LDNdLCJ4YyI6IkMiLCJwZyI6WzMsMV0sIndsIjpbWzUsMF0sWzEsMV0sWzIsMV1dLCJtIjpbWzAsMCwiRFIiXV0sInIiOltbMSwzXV0sInBwIjpbWzIsMCwiQSJdLFsyLDIsIkIiXSxbMywyLCJCIl0sWzUsMiwiQyJdXSwibWMiOjQsImhjIjp0cnVlLCJ1dSI6ZmFsc2UsIm11IjozfQ==
```
