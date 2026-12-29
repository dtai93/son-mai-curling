# Sơn Mài Curling — Cửu Long Ice Hall

Sơn Mài Curling is a top-down curling match at Cửu Long Ice Hall. Real curl and sweep physics, eight shot calls, a skip-AI forecast, lacquer memory lanes, hammer and last-stone tactics, and the five-rock Free Guard Zone. Hồng Hạc (cinnabar) meets Bạch Ngọc (jade and ivory) for eight ends, inside a black and oxblood lacquer cabinet with gold-leaf trim. The Lacquer Cup is the club prize.

[![bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/b/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/dtai93/son-mai-curling/rank.svg)](https://make.fun/b/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/dtai93/son-mai-curling/reward.svg)](https://make.fun/b/best-curling-game-20261228-2125)

## Play

The sheet runs from the hack on the left to the house on the right. Call a line with the mouse, set the weight, choose in-turn or out-turn, and deliver. Sweep while the stone is moving: the broom carves a frost trail, the rock carries farther, and the curl eases.

```
node serve.ts
```

Open the hall at `http://127.0.0.1:8080`. No build step. The page is static and plays offline.

## Controls

- Mouse on the ice sets the line. The hack stone, Enter, or DELIVER throws.
- Wheel, Up, and Down change weight. 1 Guard, 2 Draw, 3 Hack, 4 Peel.
- Left and Right nudge the line. Q, or the turn buttons, flips in-turn and out-turn.
- Space, or holding the mouse on the ice, sweeps your stone.
- M measures the house. R replays the last shot. N, or NEXT END, scores the end and moves the hammer.
- MODE cycles versus the skip, a local two-player rink, and the Lacquer Cup. SKIP cycles Mai, Khói, and Vàng.

## The hall

- Stones curl as they die, and an out-turn bites harder than an in-turn. Draws, guards, hacks, and peels all travel a different distance.
- The Free Guard Zone holds for the first five rocks. A takeout that clears an opponent guard there is put back, and the shooter comes off.
- The team that does not score takes the hammer. A blank end leaves it where it is. Eight ends, and an extra end if the hall is level.
- Three skips share one sheet and disagree about it. Mai draws. Khói peels. Vàng plays the hammer.
- The Lacquer Cup is three matches: Opening, Semi-Final, Final.
- Shot Replay runs the last stone back along the granite, not a video.

## Shot frames

- `?shot=sweep&seed=1` — the 1280×800 cover: end 8 tied 5–5, last stone, curved sweep ribbon, lacquer lanes, shot log.
- `?shot=aim&seed=1` — strict top-down full sheet, both hog lines, hack, thrower, house callout, eight-call forecast.
- `?shot=takeout&seed=1` — zoomed house double takeout, shockwave, ice shards, and the callout.
- `?shot=summary&seed=1` — Lacquer Cup final: Hồng Hạc wins 6–5, eight-end line, and the trophy card.
