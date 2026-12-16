# 14 · Муфта под полом / 14 · Subfloor Splice

- **ID:** `campaign-14` (этап 14)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `4×3` (`8` плиток, `8` мостиков — единый связный пол без пропастей)
- **Смета кабеля (`Hardcore`):** нет (`maxCableLength: null`)
- **Отмены ходов (`Undo`):** безлимитные (`unlimitedUndos: true`, `maxUndos: 3`)
- **Канал выхода (`EXIT`):** нет
- **Объекты:** `Tunnel Gun` (`(1,2)`), `1` репитер (`(3,1)`)

## Схема поля

```text
E  .
...R
SG  
```

## Назначение и механики

Раскрывает нестандартное применение `Tunnel Gun` на полностью связной карте без пропастей: чтобы добраться до репитера `R (3,1)`, приходится проложить кабель по единственному горизонтальному коридору `y=1`, который отрезает обратный путь к выходу `E (0,0)`. Порталы на `(3,0)` и `(0,1)` позволяют «перепрыгнуть» собственный кабель под фальшполом через кабельные муфты.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `8` действий (`shortestSolutions: 8`, `explored: 794`)
- **Итоговый кабель:** `7 м`, муфт `cableJacks`: `2`
- **Последовательность:** `→x ↑y →x →x [оранж@0,1] [синий@3,0] ↑y ↑y`

## Проверки верификатора (`verifyCampaign.ts`)

- Подтверждён единый связный пол (`8/8` плиток в одной компоненте связности).
- Обязательные события: `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `TELEPORTED_PLAYER`, наличие муфт `cableJacks`.
- **Абляция:** удаление `Tunnel Gun` на связном полу делает уровень неразрешимым (`solvable=false`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTQgwrcgU3ViZmxvb3IgU3BsaWNlIiwidyI6NCwiaCI6MywidCI6W1swLDBdLFszLDBdLFswLDFdLFsxLDFdLFsyLDFdLFszLDFdLFswLDJdLFsxLDJdXSwiZSI6WyIwLDAtMCwxIiwiMywwLTMsMSIsIjAsMS0xLDEiLCIwLDEtMCwyIiwiMSwxLTIsMSIsIjEsMS0xLDIiLCIyLDEtMywxIiwiMCwyLTEsMiJdLCJwIjpbMCwyXSwieCI6WzAsMF0sInBnIjpbMSwyXSwiciI6W1szLDFdXSwidXUiOnRydWUsIm11IjozfQ==
```
