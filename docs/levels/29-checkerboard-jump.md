# 29 · Шахматный прыжок / 29 · Checkerboard Jump

- **ID:** `campaign-29` (этап 29 — начало 5-й волны: шахматная расчётная задача на `Tunnel Gun`)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `5×5` (`15` плиток, `12` мостиков), разреженная шахматная компоновка
- **Смета кабеля (`Hardcore`):** `≤ 9 м` (`hardcoreMode: true`, `maxCableLength: 9`)
- **Отмены ходов (`Undo`):** `4` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 4`)
- **Канал выхода (`EXIT`):** не требуется
- **Барьеры:** нет
- **Отсутствующие мостики:** нет (острова разделены пропастями)
- **Объекты:** `Tunnel Gun` (`G@(1,0)`), `2` репитера (`R@(4,0)`, `R@(0,4)`)

## Схема поля

```text
SG .R
 .  .
 . . 
.  . 
R...E
```

## Назначение и механики

Чистая расчётная головоломка на шахматной сетке без врагов и кнопок — на **осознанный расчёт числа порталов (ровно 3 кабельных прыжка / 6 муфт `cableJacks`) и сметы `9 м`**:
1. Оба репитера разнесены по противоположным углам (`(4,0)` и `(0,4)`), а острова соединяются только по лучам `Tunnel Gun`.
2. Налегке (сбросив катушку на `(0,0)`) монтажник забирает пушку `G(1,0)`, заранее простреливает оранжевый портал вниз на `(1,4)` и возвращается за катушкой.
3. Три кабельных нырка (`(1,0) ⇒ (1,4)`, `(3,0) ⇒ (0,3)` и `(3,4) ⇒ (4,1)`, каждый `+1 м` + пара муфт) позволяют обойти оба репитера и дотянуть линию до `E(4,4)` ровно впритык за `9 м / 9 м` (6 м по плиткам + 3 м под фальшполом).

## Кратчайшее решение (`solveLevel`)

- **Длина:** `22` действия / `12` ходов (`shortestSolutions: 16`, `explored: 151530`)
- **Итоговый кабель:** `9 м / 9 м`, муфт `cableJacks`: `6`
- **Последовательность:** `[катушка] →x [оранж@1,4] ←x [катушка] [синий@1,0] →x [катушка] →x →x [оранж@3,0] ←x ←x [катушка] ←x [синий@0,3] ↑y [оранж@3,4] →x [синий@4,1] ↓y →x`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `PORTAL_GUN_PICKED`, `PORTAL_PLACED`, `TELEPORTED_PLAYER`, `SPOOL_PICKED`; `cableJacks ≥ 6`.
- **Абляции (обе — `solvable=false`, `truncated=false`):** без `Tunnel Gun` (`explored: 20`), смета `8 м` (`explored: 265153`).

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMjkgwrcgQ2hlY2tlcmJvYXJkIEp1bXAiLCJ3Ijo1LCJoIjo1LCJ0IjpbWzAsMF0sWzEsMF0sWzMsMF0sWzQsMF0sWzEsMV0sWzQsMV0sWzEsMl0sWzMsMl0sWzAsM10sWzMsM10sWzAsNF0sWzEsNF0sWzIsNF0sWzMsNF0sWzQsNF1dLCJlIjpbIjAsMC0xLDAiLCIxLDAtMSwxIiwiMywwLTQsMCIsIjQsMC00LDEiLCIxLDEtMSwyIiwiMywyLTMsMyIsIjAsMy0wLDQiLCIzLDMtMyw0IiwiMCw0LTEsNCIsIjEsNC0yLDQiLCIyLDQtMyw0IiwiMyw0LTQsNCJdLCJwIjpbMCwwXSwieCI6WzQsNF0sInBnIjpbMSwwXSwiciI6W1s0LDBdLFswLDRdXSwibWMiOjksImhjIjp0cnVlLCJ1dSI6ZmFsc2UsIm11Ijo0fQ==
```
