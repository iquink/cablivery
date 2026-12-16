# Документация уровней кампании Cablivery

Каталог содержит по одному `.md`-файлу на каждый из **19 этапов сюжетной кампании** (`src/core/campaignLevels.ts`). Все параметры, схемы, решения и коды `CABLIVERY:...` (формат `v: 2`, включающий политику отмен `unlimitedUndos / maxUndos`) сверены с реальным ядром (`src/core/`) и верификатором [`scripts/verifyCampaign.ts`](../../scripts/verifyCampaign.ts).

## Сводная таблица этапов

| № | Файл | Название (`RU / EN`) | Сетка | Смета (`Hardcore`) | Отмены (`Undo`) | Ключевые механики | Ходы (BFS) |
|---|---|---|---|---|---|---|---|
| 01 | [01-first-circuit.md](./01-first-circuit.md) | 01 · Первый контур / First Circuit | `4×3` | — | ∞ | Базовая прокладка, репитер | 6 (`6 м`) |
| 02 | [02-own-cable.md](./02-own-cable.md) | 02 · Свой провод / Own Cable | `4×4` | — | ∞ | Запрет самопересечений кабеля | 10 (`10 м`) |
| 03 | [03-spool-drop.md](./03-spool-drop.md) | 03 · Сброс катушки / Spool Drop | `3×3` | — | ∞ | Свободный сброс/подбор катушки, ящик | 8 (`4 м`) |
| 04 | [04-signal-circuit.md](./04-signal-circuit.md) | 04 · Сигнальный контур / Signal Circuit | `4×2` | — | ∞ | Канал `B`, барьер, проход поверх кабеля | 9 (`3 м`) |
| 05 | [05-wooden-crate.md](./05-wooden-crate.md) | 05 · Деревянный ящик / Wooden Crate | `5×3` | — | ∞ | Sokoban-расчистка прохода | 7 (`7 м`) |
| 06 | [06-pressure-plate.md](./06-pressure-plate.md) | 06 · Нажимная плита / Pressure Plate | `4×3` | — | ∞ | Ящик на кнопке `A`, барьер и выход `A` | 6 (`6 м`) |
| 07 | [07-tunnel-gun.md](./07-tunnel-gun.md) | 07 · Туннельная пушка / Tunnel Gun | `5×3` | — | ∞ | `Tunnel Gun`, прыжок через пропасть, муфты | 7 (`6 м`) |
| 08 | [08-tunnel-breach.md](./08-tunnel-breach.md) | 08 · Туннельный пробой / Tunnel Breach | `6×5` | — | ∞ | Демо-уровень: стена, ящик, пушка, `PATROL` | 8 (`7 м`) |
| 09 | [09-subfloor-splice.md](./09-subfloor-splice.md) | 09 · Муфта под полом / Subfloor Splice | `4×3` | — | ∞ | Нырок кабеля под свой провод на связном полу | 8 (`7 м`) |
| 10 | [10-patrol-bug.md](./10-patrol-bug.md) | 10 · Патрульный баг / Patrol Bug | `5×3` | — | ∞ | Тайминг `PATROL`, пропуск хода налегке | 9 (`5 м`) |
| 11 | [11-cargo-teleport.md](./11-cargo-teleport.md) | 11 · Грузовой телепорт / Cargo Teleport | `5×3` | — | ∞ | Телепортация ящика на остров с кнопкой `A` | 10 (`8 м`) |
| 12 | [12-silent-bypass.md](./12-silent-bypass.md) | 12 · Тихий обход / Silent Bypass | `5×3` | — | ∞ | Сброс катушки и проход поверх кабеля мимо `PATROL` | 10 (`6 м`) |
| 13 | [13-strict-budget.md](./13-strict-budget.md) | 13 · Точная смета / Strict Budget | `5×3` | `≤ 6 м` | `5` | Первый `Hardcore` + лимит `Undo`, портальный срез | 7 (`6/6 м`) |
| 14 | [14-four-locks.md](./14-four-locks.md) | 14 · Четыре шлюза / Four Locks | `12×4` | `≤ 12 м` | `4` | 4 секции: ящик `A`, запирание `PATROL`, телепорт `HUNTER` на `B`, прыжок | 31 (`12/12 м`) |
| 15 | [15-quarantine-airlock.md](./15-quarantine-airlock.md) | 15 · Карантин и шлюз / Quarantine Airlock | `10×5` | `≤ 11 м` | `4` | 4 секции: шлюз `A` для `HUNTER` на `B`, телепорт ящика на `C`, ящик на `EXIT` | 27 (`11/11 м`) |
| 16 | [16-check-valve.md](./16-check-valve.md) | 16 · Обратный клапан / Check Valve | `9×5` | `≤ 8 м` | `3` | 4 секции: клапан `A`, телепорт `PATROL` на `B`, шлюз `A` для `HUNTER` на `C`, 4 муфты | 30 (`8/8 м`) |
| 17 | [17-pass-through-relay.md](./17-pass-through-relay.md) | 17 · Сквозной репитер / Pass-Through Relay | `8×5` | `≤ 10 м` | `3` | 4 секции: ящик сквозь `R1` на `A`, телепорт ящика на `B`, `R3`, ящик на `EXIT` | 26 (`10/10 м`) |
| 18 | [18-closed-loop.md](./18-closed-loop.md) | 18 · Замкнутый контур / Closed Loop | `9×5` | `≤ 10 м` | `3` | 4 секции: заклинивание барьера `A` кабелем, `PATROL` на `B`, `HUNTER` на `C` | 31 (`10/10 м`) |
| 19 | [19-predators-trail.md](./19-predators-trail.md) | 19 · По следу хищника / Predator's Trail | `8×4` | `≤ 9 м` | `3` | 4 секции: живая погоня `HUNTER #1` (5 шагов) + побег в портал, `HUNTER #2` на `C`, ящик на `EXIT` | 24 (`9/9 м`) |

## Обозначения в ASCII-схемах и записях решений

- Оси координат: `x` — вправо (`→x` / `DOWN_RIGHT`, `←x` / `UP_LEFT`), `y` — вниз (`↓y` / `DOWN_LEFT`, `↑y` / `UP_RIGHT`).
- Символы клеток: `S` — старт, `E` — сервер `EXIT`, `X` — `EXIT` под ящиком, `R` — репитер, `G` — `Tunnel Gun`, `o` — ящик, `#` — стена, `a/b/c` — кнопка канала `A/B/C`, `l/r/u/d` — `PATROL`, `L/K/U/D` — `HUNTER`.
- Действия: `[катушка]` — сброс/подбор катушки (`TOGGLE_SPOOL`), `[оранж@x,y]` / `[синий@x,y]` — выстрел порталом (`PLACE_PORTAL`).
