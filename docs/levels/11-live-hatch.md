# 11 · Опасный люк / 11 · Live Hatch

- **ID:** `campaign-11` (этап 11)
- **Внутренняя сложность:** `2 — средняя` *(только для левел-дизайна; в UI игрока не отображается)*
- **Игровая сетка:** `4×4` (`14` плиток, `18` мостиков), направление прохода — **снизу вверх по часовой дуге**
- **Смета кабеля (`Hardcore`):** `≤ 8 м` (`hardcoreMode: true`)
- **Отмены ходов (`Undo`):** `4` отмены за раунд (`unlimitedUndos: false`, `maxUndos: 4`)
- **Канал выхода (`EXIT`):** `B`
- **Отсутствующие мостики:** `(2,0)-(2,1)`, `(2,1)-(3,1)`
- **Объекты:** ящик на заблокированном сервере `X@(1,1)`, `1` репитер (`R@(1,0)`), `1` стена (`(2,2)`), `1` кнопка (`b@(2,1)`)

## Схема поля

```text
 R..
.Xb.
..#.
 S..
```

## Назначение и механики

Кульминация допортальной волны — первое знакомство с **рискованным терминалом `EXIT` под ящиком (`X`)**, где ошибочный порядок действий или неверный толчок реально ломает финал и требует `Undo` или рестарта:
- **Ловушка #1:** толкнуть ящик налегке вверх прямо с `X(1,1)` на репитер `R(1,0)` — ящик запирается в верхней клетке, а кнопка `b(2,1)` становится недосягаемой (`solvableAfterMistake=false`).
- **Ловушка #2:** протянуть кабель влево к `(0,1)`, сбросить катушку и столкнуть ящик на `b(2,1)` — потраченный метраж не позволит довести провод до `R(1,0)` и `E(1,1)` (`solvableAfterMistake=false`).
- **Верный план:** сбросить катушку прямо на старте `S(1,3)`, обойти слева налегке и столкнуть ящик с `X(1,1)` вправо на `b(2,1)`, вернуться за катушкой, пройти по правой внешней дуге к `R(1,0)` (после подключения репитера сервер `EXIT` поднимается!) и спуститься вниз в `E(1,1)` ровно за `8 м`.

## Кратчайшее решение (`solveLevel`)

- **Длина:** `16` действий (`shortestSolutions: 1`, `explored: 470`)
- **Итоговый кабель:** `8 м / 8 м`, муфт `cableJacks`: `0`
- **Последовательность:** `[катушка] ↑y ←x ↑y →x ↓y ↓y [катушка] →x →x ↑y ↑y ↑y ←x ←x ↓y`

## Проверки верификатора (`verifyCampaign.ts`)

- Обязательные события: `SPOOL_DROPPED`, `EXIT_LOCKED_REPEATERS`, `SPOOL_PICKED`; провал наивного маршрута «в лоб».
- **Абляции (все `solvable=false`):** без ящика на `X`, смета `7 м`.
- **Ловушки (обе `solvableAfterMistake=false`):** толчок ящика с `X` вверх на `R(1,0)`; прокладка кабеля влево перед толчком ящика на `b(2,1)`.

## Код уровня (`v: 2`)

```text
CABLIVERY:eyJ2IjoyLCJuIjoiMTEgwrcgTGl2ZSBIYXRjaCIsInciOjQsImgiOjQsInQiOltbMSwwXSxbMiwwXSxbMywwXSxbMCwxXSxbMSwxXSxbMiwxXSxbMywxXSxbMCwyXSxbMSwyXSxbMiwyXSxbMywyXSxbMSwzXSxbMiwzXSxbMywzXV0sImUiOlsiMSwwLTIsMCIsIjEsMC0xLDEiLCIyLDAtMywwIiwiMywwLTMsMSIsIjAsMS0xLDEiLCIwLDEtMCwyIiwiMSwxLTIsMSIsIjEsMS0xLDIiLCIyLDEtMiwyIiwiMywxLTMsMiIsIjAsMi0xLDIiLCIxLDItMiwyIiwiMSwyLTEsMyIsIjIsMi0zLDIiLCIyLDItMiwzIiwiMywyLTMsMyIsIjEsMy0yLDMiLCIyLDMtMywzIl0sInAiOlsxLDNdLCJ4IjpbMSwxXSwieGMiOiJCIiwiYyI6W1sxLDFdXSwid2wiOltbMiwyXV0sInIiOltbMSwwXV0sInBwIjpbWzIsMSwiQiJdXSwibWMiOjgsImhjIjp0cnVlLCJ1dSI6ZmFsc2UsIm11Ijo0fQ==
```
