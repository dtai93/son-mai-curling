# Sơn Mài Curling — Living Lacquer Ice

**Sơn Mài Curling in full 3D — Sweep Gold-Leaf Lanes, Braid Gold-Jade Knots, Outsmart 8 Adaptive Skips Across Vietnamese Lacquer Halls.**

- **Full 3D lacquer halls** — procedural arenas with crowd, lanterns and broadcast cameras; press **C** to cycle broadcast → aim → house → replay, and watch the delivery follow-cam chase the stone from the hack to the house.
- **Tactical House Cam** — a top-down picture-in-picture of the house with the closest stones numbered 1/2/3, the three plan paths drawn as arrows with their win % at the tips, and each stone's distance to the button in cm.
- **Full-sheet minimap + HURRY HARD!** — a top-down strip tracks every stone from HACK to HOUSE while you play; sweeping throws a big HURRY HARD! call over the ice and lights the sweep bar.
- **Monte Carlo forecast** — every plan card is a real simulated delivery on the remembered ice, with a curved forecast fan, a translucent ghost stone at the predicted rest spot, live win / blank / steal odds and S/A/B/C shot grades.
- **Weight meter + 8-call shot wheel** — GUARD / DRAW / TAKEOUT / PEEL zones on the meter match glowing bands on the ice; the wheel calls Draw, Guard, Freeze, Tap-back, Peel, Raise, Double and Runback (keys **1–8**).
- **Living Lacquer Memory** — every stone polishes a gold-leaf or jade lane that persists up to 5 ends; where the two colours cross they braid a Gold-Jade Knot, the fastest ice on the sheet. Resurface twice a match (**R**) to wipe the memory clean.
- **Lacquer inlay** — from end 3, worn ice reveals xà cừ mother-of-pearl (+8% glide) and vỏ trứng eggshell (+25% curl) tiles, called out on the ice with their real multipliers.
- **8 rival skips, once-per-match abilities** — Mai (Lotus Draw), Khói (Smoke Freeze), Lan (Jade Raise), Bình (River Takeout), Tùng (Pine Guard), Ngọc (Pearl Tick), Hùng (Drum Double) and Sơn (Lacquer Corner), each with a signature shot and an ability card (**E**) that fires once per match; the rival reads your habits and counters your dominant turn.
- **5 halls, 5 ice reports** — Cửu Long, Hà Nội Red Pavilion, Đà Lạt Pine Sheet, Huế Imperial Rink and Hội An Lantern Sheet, each with a per-hall ice report (temperature, friction, curl) priced into the physics, the forecast and the weight meter.
- **Momentum + crowd** — shot quality swings a momentum bar, lifts the 3D crowd to its feet and triggers a synthesized roar on big stones.
- **Multicam slow-mo replay** — the last stone is re-cut from three cameras (broadcast 2×, house 0.25× through the impact, stone-cam 0.5×), replayed from the real recorded poses, not a video.
- **Modes and meta** — quick match, the 5-stage Tết Cup 2027 on the Vietnam tour (Cửu Long → Hà Nội → Đà Lạt → Huế → Hội An), 12 Tactical Trials for 36★ (36 last-stone puzzle challenges in the **T** hub, with the 18-club Tết Cup ladder), 18 Lacquer Feats, skins with carry-over, local two-player hotseat, a lì xì shop (3 brooms × 3 jackets × 3 handles) and a daily seeded challenge.
- **Real curling underneath** — hammer and last-stone tactics, the five-rock Free Guard Zone, eight ends and an extra end if the hall is level, 3 broom rigs with sweeper stamina and broom heat.
- **Offline, no network** — vendored three.js r170 (`game/vendor/three.module.min.js`, MIT, see `game/vendor/THREE-LICENSE.txt`) + procedural models, synthesized WebAudio; no build step.

[![bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/b/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/dtai93/son-mai-curling/rank.svg)](https://make.fun/b/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/dtai93/son-mai-curling/reward.svg)](https://make.fun/b/best-curling-game-20261228-2125)

Bounty: [make.fun — Best Curling Game](https://make.fun/bounty/best-curling-game-20261228-2125)

## Play

You deliver from the hack toward the house in a full 3D hall: call the line, set the weight on the meter, pick in-turn or out-turn, and let go. Broadcast cameras follow the stone down the sheet while the House Cam keeps the tactical top-down view — numbered stones, plan arrows, centimetres to the button — and the minimap tracks the whole sheet from hack to house. Sweep while the stone is moving: the broom carves a frost trail, the rock carries farther, and the curl eases. Every delivery also polishes a lacquer lane into the pebble — ride your own gold, steal their jade, braid a knot, or resurface it all away.

```
node serve.ts
```

Open the hall at `http://127.0.0.1:8080`. No build step. The page is static and plays offline.

## Controls

- Mouse drag on the ice sets the line; release delivers. Holding Space in the aim runs the weight needle; release delivers. Enter, or the DELIVER button, throws at the set weight.
- Wheel, Up and Down change weight; click the weight meter to set it by zone. Left and Right nudge the line.
- **1–8** call the shot wheel: Draw, Guard, Freeze, Tap-back, Peel, Raise, Double, Runback.
- **A** in-turn, **D** out-turn, **Q** flips the turn (or click the IN / OUT chips).
- Hold Space, or hold the mouse on the ice, to sweep your stone — watch stamina and broom heat.
- **C** cycles the camera (broadcast, aim, house, replay). **E** arms your skip's once-per-match ability card.
- **R** resurfaces the ice (2 per match), wiping all lacquer lanes and knots. **M** measures the house. **N**, or NEXT END, scores the end and moves the hammer. **P** pauses.
- **B** cycles broom rig, **H** hall, **G** game mode, **T** opens the Puzzle & Tournament Hub (36 puzzle cards, rival ladder; click a card to play that trial, click a skip to challenge them), **S** opens the lì xì shop and daily challenge.
- The mode strip switches QUICK / CUP / TRIAL / SKINS / 2P: skins pays one skin per end (hammer needs 2, a steal takes it, blank or hammer-1 carries over); 2P is local hotseat, P1 Hồng Hạc vs P2 Bạch Ngọc, AI off.

## The halls

- Stones curl as they die, and an out-turn bites harder than an in-turn. Every hall's ice report bends speed and curl again: Đà Lạt is cold, fast and glossy; Huế is humid heavy frost with extra curl; Hội An is warm and straightens late in the end.
- Lacquer lanes age each end and fade over five ends. A Gold-Jade Knot drags less and curls harder than any single lane, and inlay tiles worn through from end 3 add their own glide and curl.
- The Free Guard Zone holds for the first five rocks. A takeout that clears an opponent guard there is put back, and the shooter comes off.
- The team that does not score takes the hammer. A blank end leaves it where it is. Eight ends, and an extra end if the hall is level.
- Eight skips share five sheets and disagree about all of them. Mai draws, Khói freezes, Hùng hunts the double, Sơn parks the corner. The Vietnam tour runs Cửu Long → Hà Nội → Đà Lạt → Huế to the Hội An Tết Cup final; stage wins open lì xì envelopes and a trống drum marks every hammer change.

## Shot frames

- `?shot=cover&seed=1` — the 1280×800 cover: end 8 tied 5–5, last stone sweeping home in 3D, HURRY HARD! over the ice, forecast line to the ghost stone, minimap, inlay callouts and the House Cam with numbered stones.
- `?shot=aim&seed=1` — 3D aim view: 8-call shot wheel, weight meter with ice bands, Monte Carlo forecast fan and 3-plan deck, ice report, ability cards and the rival's read on you.
- `?shot=replay&seed=1` — the Puzzle & Tournament Hub over the staged replay scene: 36 last-stone puzzles (showcase cards 1/12/18/24/30/36 with top-down house diagrams), 8 rival skips and the 18-club Tết Cup ladder. The live multicam slow-mo replay itself runs in-match after every delivery.
- `?shot=cup&seed=1` — Vietnam tour map with Hội An marked as the final stop, Tết Cup 2027 trophy and bracket, lì xì shop unlocks, daily challenge, stars and feats.

## License

Game code is MIT (see `LICENSE`). The vendored three.js r170 in `game/vendor/three.module.min.js` is MIT, Copyright © 2010-2024 three.js authors; its full notice is in `game/vendor/THREE-LICENSE.txt`.
