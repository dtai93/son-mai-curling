# Sơn Mài Curling — Living Lacquer Ice

**Sơn Mài Curling — Sweep Gold-Leaf Lanes, Braid Gold-Jade Knots, Outsmart 8 Adaptive Skips Across 4 Vietnamese Lacquer Halls.**

- **8 rival skips** — Mai (Lotus Draw), Khói (Smoke Freeze), Lan (Jade Raise), Bình (River Takeout), Tùng (Pine Guard), Ngọc (Pearl Tick), Hùng (Drum Double) and Sơn (Lacquer Corner), each with a signature shot wired into the AI; the rival reads your habits and counters your dominant turn.
- **4 lacquer halls, 4 ice profiles** — Cửu Long (balanced), Hà Nội Red Pavilion (fast, late curl), Đà Lạt Pine Sheet (heavy frost, sweep hard) and Huế Imperial Rink (swingy double-curl).
- **Living Lacquer Memory** — every stone polishes a gold-leaf or jade lane that persists up to 5 ends; where the two colours cross they braid a Gold-Jade Knot, the fastest ice on the sheet. Resurface twice a match (R) to wipe the memory clean.
- **3 broom rigs** — Gold-Leaf Hair, Bamboo Power and Jade Feather, with sweeper stamina and broom heat that reward timed sweep bursts.
- **12 Tactical Trials, 36★** — from First Draw to the Imperial Last Stone, plus **18 Lacquer Feats** to earn.
- **Physics-simulated 3-plan forecast** — every plan card is a real simulated delivery on the remembered ice, with live win / blank / steal odds, end objectives and S/A/B/C shot grades.
- **Real curling underneath** — eight shot calls, hammer and last-stone tactics, the five-rock Free Guard Zone, the Vietnam tour (Cửu Long → Hà Nội → Đà Lạt → Huế → Hội An) and the 5-stage Tết Cup 2027 with lì xì unlocks, skins carry-over, local two-player hotseat and quick modes.
- **Offline, zero libraries** — synthesized WebAudio granite, broom and gong; no build step, no network.

[![bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/b/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/dtai93/son-mai-curling/rank.svg)](https://make.fun/b/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/dtai93/son-mai-curling/reward.svg)](https://make.fun/b/best-curling-game-20261228-2125)

## Play

The sheet runs from the hack on the left to the house on the right. Call a line with the mouse, set the weight, choose in-turn or out-turn, and deliver. Sweep while the stone is moving: the broom carves a frost trail, the rock carries farther, and the curl eases. Every delivery also polishes a lacquer lane into the pebble — ride your own gold, steal their jade, or resurface it all away.

```
node serve.ts
```

Open the hall at `http://127.0.0.1:8080`. No build step. The page is static and plays offline.

## Controls

- Mouse on the ice sets the line. The hack stone, Enter, or DELIVER throws.
- Wheel, Up, and Down change weight. 1 Guard, 2 Draw, 3 Hack, 4 Peel.
- Left and Right nudge the line. Q, or the turn buttons, flips in-turn and out-turn.
- Space, or holding the mouse on the ice, sweeps your stone — watch stamina and broom heat.
- R resurfaces the ice (2 per match), wiping all lacquer lanes and knots.
- M measures the house. N, or NEXT END, scores the end and moves the hammer.
- MODE cycles quick match, Tết Cup, Tactical Trials, skins (each end one skin; hammer needs 2, a steal takes it, blank or hammer-1 carries over) and local two-player hotseat (P1 Hồng Hạc vs P2 Bạch Ngọc, AI off). The cup shop panel mode strip switches QUICK / CUP / TRIAL / SKINS / 2P. SKIP cycles the 8 rival skips; pick your broom rig and hall before the match.

## The halls

- Stones curl as they die, and an out-turn bites harder than an in-turn. Draws, guards, hacks, and peels all travel a different distance — and every hall's ice speed and curl factor bends them again.
- Lacquer lanes age each end and fade over five ends. A Gold-Jade Knot drags less and curls harder than any single lane.
- The Free Guard Zone holds for the first five rocks. A takeout that clears an opponent guard there is put back, and the shooter comes off.
- The team that does not score takes the hammer. A blank end leaves it where it is. Eight ends, and an extra end if the hall is level.
- Eight skips share four sheets and disagree about all of them. Mai draws, Khói freezes, Hùng hunts the double, Sơn parks the corner. The Vietnam tour runs Cửu Long → Hà Nội → Đà Lạt → Huế to the Hội An Tết Cup final; stage wins open lì xì envelopes (3 broom styles × 3 jacket patterns) and a trống drum marks every hammer change.
- Shot Replay runs the last stone back along the granite, not a video.

## Shot frames

- `?shot=sweep&seed=1` — the 1280×800 cover: end 8 tied 5–5, last stone come-around, brush swath behind the stone, gold and jade lanes braiding a knot.
- `?shot=aim&seed=1` — full sheet aim with the physics-simulated 3-plan deck and the rival's read on you.
- `?shot=takeout&seed=1` — zoomed house double takeout replay, Trial 5/12, before-ghosts and impact marks.
- `?shot=summary&seed=1` — Vietnam tour map, 8 skip cards with signature shots, Tết Cup 2027 trophy, bracket, lì xì unlocks, stars and feats.
