# FIX7B stage 2 report

Branch `3d-fix7b-gb`. Not submitted to make.fun.

## Commits

| Hash | Message |
| --- | --- |
| `b6648673a176f0d250ff21b6cd4884fd3d2e3d81` | `3d-fix7b-gb: s2-merge` |
| `3f3e9d75be9d35e6d446077cf9e645c3fbb0e37d` | `3d-fix7b-gb: s2-wire` |
| `ea4c24bb9dc6d24486fb9dbe78dae09d4bc2af97` | `3d-fix7b-gb: s2-scale-look` |
| `6cc8f5d40099037e413e8e19e2a263a221559ba3` | `3d-fix7b-gb: s2-declutter` |
| `ad1e291ff6c1345ee20bf9195c1906cc3762b9e5` | `3d-fix7b-gb: s2-screenshots` |
| `ebbee6520d89772a84281d9e3d1cf0c6b84a622d` | `3d-fix7b-gb: s2-structure` |

The report commit is `3d-fix7b-gb: s2-readme-report`.

## What changed

Merged `origin/3d` at FIX7 `565b469` and kept the stage 1 modules. Wired the overhead camera, club scoreboard, weight-zone meter, sweep split, dotted aim path, frost trail and stone grips into the live frame, then scaled stones to a 0.29 m visual diameter on a ~1.75 m player. Captures show at most the scoreboard, house-cam inset, one two-line card, and on aim the weight meter. The four JPEGs were re-rendered by `node tools/capture-3d-shots.mjs`. Load order now puts the twelve core modules immediately after `main.js`. The page title is `Sơn Mài Curling - 3D curling with real curl, sweeping and hammer tactics`.

## Measured numbers

Screenshots are 1280×800 JPEG from the game capture path. UI area is the union of the HUD rectangles in `tools/layouts/layout-*.json` (`hudUnionPct`). Words are the decision card plus the aim meter label, split on whitespace. The scoreboard is not included.

| Shot | Bytes | HUD % | Words outside the scoreboard | Ring ellipse | Pitch |
| --- | ---: | ---: | ---: | ---: | ---: |
| `screenshots/1-cover.jpg` | 220531 | 17.74 | 15 | 0.941 | 70° |
| `screenshots/2-aim.jpg` | 233751 | 18.96 | 14 | 0.922 | 67° |
| `screenshots/3-replay.jpg` | 217847 | 17.74 | 8 | 0.941 | 70° |
| `screenshots/4-cup.jpg` | 233643 | 17.74 | 5 | 0.906 | 66° |

Each file is under 235520 bytes. Cover HUD is under 20%. The other three are under 25%. Every ellipse is at least 0.90.

Cover card, live from the sweep rollout: `NO SWEEP: Bạch steals 1 (5-6)` / `SWEEP HARD: Hồng scores 1 (6-5) · LACQUER LANE`. Aim meter: `DRAW · stops 120 cm from button`, caret inside DRAW. Replay card: `Hồng scores 1` / `double → Hồng scores 1`. Cup card: `Hội An · Hồng 6-5`. Cup trophy box is 289×250 px (250 px tall), not a stretched pole.

On-screen stone diameter versus player height, from the capture layout bboxes (cover house stones):

| | Pixels |
| --- | --- |
| Cover stone diameter (average of 8 bbox widths/heights) | 34.8 px (range 33.1–37.6 wide) |
| Cover sweeper screen heights | 129.5 px and 145.0 px |
| Cover skip screen height | 150.3 px |
| Stone / skip on the cover | 0.23 (about 1/4.3) |

World scale is a 0.29 m stone on a skip of 1.76 m (about 1/6). The on-screen ratio is larger because a 70° camera foreshortens a standing body and the stone's disk is flat on the ice. Aim house stones are about 38–43 px; one near-stone box is 104 px wide. Replay stones average 35.2 px against a 150.3 px skip. Cup stones average 30.4 px against winners of 118–123 px. Both legs are in the layout for every standing figure in those shots.

Sheet polygon as a fraction of the frame (`iceFraction`): cover 63.5%, aim 69.9%, replay 63.5%, cup 53.5%. Stands are another 17–20%. HUD is the table above. A strict reading of "ice + stones + players ≥ 65%" is met on the aim shot and missed on the other three, because the sheet polygon itself is under 65% once the boards, trophy and scoreboard take space. Stones and players sit on that sheet, so they do not add a separate area.

Outline, first 20 dossier headings: `E:\makefun\work\curling-muse-judge\fix7b-outline.txt`. A heading-only cut at 1248 bytes still shows 17 headings. Headings 3–14 are:

`game/src/physics/stone-curl-sim.js`, `game/src/physics/sweep-friction.js`, `game/src/physics/stone-collisions.js`, `game/src/rules/end-scoring-hammer.js`, `game/src/ai/khoi-shot-planner.js`, `game/src/ai/landing-forecast.js`, `game/src/render/sheet-3d-renderer.js`, `game/src/render/brush-frost-trail.js`, `game/src/camera/overhead-cam.js`, `game/src/camera/house-cam.js`, `game/src/ui/club-scoreboard.js`, `game/src/ui/weight-zone-meter.js`.

Thumbnails downscaled from those JPEGs:

- `E:\makefun\work\curling-muse-judge\fix7b-thumbs\1-cover-768x480.jpg`
- `E:\makefun\work\curling-muse-judge\fix7b-thumbs\1-cover-250x156.jpg`
- `E:\makefun\work\curling-muse-judge\fix7b-thumbs\2-aim-250x156.jpg`
- `E:\makefun\work\curling-muse-judge\fix7b-thumbs\3-replay-250x156.jpg`
- `E:\makefun\work\curling-muse-judge\fix7b-thumbs\4-cup-250x156.jpg`

## Not done

- The cover JPEG is the end-8 tie, 5–5, last stone. The card is Bạch steals 1 (5–6) versus Hồng scores 1 (6–5). It is not the wiring document's end-7 example that prints `Bạch steals 1 (6-4)` / `Hồng scores 2 (8-3)`. That line is still produced by the selftest's scenario search. It is not the spawned shot. Playthrough requires the 5–5 sweep-save scene.
- The replay line is the live scorer result `Hồng scores 1`, not a hardcoded "Hồng scores 2".
- On-screen stone diameter is about a quarter of the player's screen height, not a sixth. The sixth is the world scale, and the pitch shortens the body.
- The sheet polygon is under 65% of the frame on the cover, replay and cup.
- Files outside the first 14 still include thin re-exports with older names: `rules-core.js`, `khoi-ai-core.js`, `landing-forecast-core.js`, plus `physics-core.js` (the world step, lanes and ice) and `collisions-core.js` (the gold-leaf burst). They are imported by the rest of the game and load after the twelve core files. They were not all merged into one name.
- The "rest N cm from forecast" label is implemented in `game/src/physics/rest-vs-forecast.js` and is not drawn on the four decluttered captures.
- No browser was driven by hand. Checks were `node tools/fix7b-selftest.mjs`, `node tools/playthrough.mjs`, and `node tools/capture-3d-shots.mjs` for the JPEGs.

## 2B

Stage 2B on `3d-fix7b-gb`, after `ad1e291`. Each group was self-tested, captured, committed, and pushed. `vendor/makefun-game.ts` was not edited. No new source file was added.

| Hash | Message |
| --- | --- |
| `f59bce3` | `3d-fix7b-gb: s2b-camera` |
| `e1b876f` | `3d-fix7b-gb: s2b-frame` |
| `431c33e` | `3d-fix7b-gb: s2b-scoreboard` |
| `0378946` | `3d-fix7b-gb: s2b-housecam` |
| `94d1a7a` | `3d-fix7b-gb: s2b-cover` |
| `1f741fb` | `3d-fix7b-gb: s2b-aim` |
| `ec67676` | `3d-fix7b-gb: s2b-replay` |
| `8f61f71` | `3d-fix7b-gb: s2b-cup` |

This section is `3d-fix7b-gb: s2b-report`.

### Measured frame

All four files are 1280×800 JPEG, each under 235520 bytes. Pitch on shots 1–3 is the item-10 override (58–65°). The cup is the item-8 camera (20–35°). Ice is `iceFraction` (sheet polygon area). Far and near bands are the sheet polygon's top gap and bottom gap. Leg px is the shorter of the two leg-part boxes. House width is `houseWidthPx / 1280`. The scoreboard box is 700×84 (54.7% × 10.5%). Score digits are CSS 22 px; the total column is 28 px. HUD % is `hudUnionPct`. Words are the decision card plus the aim meter label.

| | Cover | Aim | Replay | Cup |
| --- | ---: | ---: | ---: | ---: |
| Bytes | 220826 | 225496 | 222514 | 223986 |
| Pitch | 61° | 61° | 61° | 34.5° |
| Ring ellipse | 0.872 | 0.872 | 0.872 | 0.572 |
| Ice | 75.3% | 75.3% | 75.3% | 67.0% |
| Far band | 11.5% | 11.5% | 11.5% | 22.3% |
| Near band | 7.7% | 7.7% | 7.7% | 7.9% |
| House width | 42.1% | 42.1% | 42.1% | 52.4% |
| Shortest leg | 76 px | 42 px | 81 px | 197 px |
| HUD | 13.28% | 14.50% | 13.28% | 13.28% |
| Words outside the board | 15 | 14 | 12 | 6 |

House-cam inset is 228×220 (17.8% of the width) titled `HOUSE CAM`. Counting stones in the inset are drawn at radius 7.62 px (diameter 15.2 px) with team colour and numbers 1–3.

Boards, from the live club scoreboard on each shot state:

- Cover: `END 8`, `LAST STONE`, `HAMMER: Hồng · steal 34%`, ends 1–7 filled, end 8 `-`, totals 5–5.
- Aim: `END 6`, `HAMMER: Bạch · steal 46%`, ends 6–8 `-`, totals 4–3. Meter `DRAW · stops 120 cm from button`, caret at 36.5% (DRAW band is 20–40). Card `PLAN: right guard → draw for 2`.
- Replay: `END 7`, `HAMMER: Bạch · steal 51%`, end 7 is 1 / 0, totals 5–5. Card `END 7: Hồng scores 1` / `Plan: double take-out → Hồng scores 1`.
- Cup: `FINAL`, `HAMMER: Hồng` (end 8 hammer), all eight columns filled, totals 6–5. No LAST STONE, no steal percent. Card `Hội An Final · Hồng 6-5`. Confetti count 0. Trophy mesh 526×628 px at (63, 100), height/width 1.19.

Cover frost spans 390 px (30.5% of the width). The swept path ends at screen (813, 340) and the unswept path at (747, 338). Replay path end (880, 312) is 3 px from thrown stone 99 at (881, 309).

### Checklist

| Requirement | Cover | Aim | Replay | Cup |
| --- | --- | --- | --- | --- |
| Pitch in range | PASS 61° (58–65) | PASS 61° | PASS 61° | PASS 34.5° (20–35) |
| Sheet from above, house on the right, ellipse ≥ 0.80 | PASS ellipse 0.872, tee at 69.8% width | PASS same frame | PASS same frame | — cup uses the low camera |
| Torso, both legs, shoes, leg ≥ 35 px | PASS legs 76–85 px, three figures | PASS thrower 42/43 px, skip 102/103 px | PASS skip 81/85 px | PASS four winners 197–201 px |
| Far crowd/lantern band ≤ 12% (shots 1–3); cup shows the hall | PASS 11.5% | PASS 11.5% | PASS 11.5% | PASS hall `hoi-an`, far band 22.3% |
| Ice ≥ 65%, near board ≤ 8% | PASS 75.3% / 7.7% | PASS 75.3% / 7.7% | PASS 75.3% / 7.7% | PASS 67.0% / 7.9% |
| House about 40% of width (shots 1–3) | PASS 42.1% (538 px) | PASS 42.1% | PASS 42.1% | — |
| Club board ≤ 55% × ≤ 11%, digits ≥ 22 px, every end filled | PASS 54.7% × 10.5%, 22 px digits, end 8 is `-` | PASS ends 6–8 `-` | PASS end 7 is 1/0 | PASS `FINAL`, eight scores |
| Board matches the scene | PASS END 8, hammer Hồng, 5–5, LAST STONE | PASS END 6, hammer Bạch, 4–3 | PASS end 7 column matches "Hồng scores 1", totals 5–5 | PASS FINAL 6–5, hammer Hồng, no LAST STONE, no steal |
| Hammer line is `HAMMER: name` plus at most `steal N%` | PASS steal 34% | PASS steal 46% | PASS steal 51% | PASS `HAMMER: Hồng` only |
| House cam: 12-ft only, stones ≥ 14 px, width ≤ 20%, label | PASS 15.2 px, 17.8%, `HOUSE CAM` | PASS same inset | PASS same inset | PASS same inset |
| Stones of both teams, full house (shots 1–3) | PASS 4 Hồng + 4 Bạch, house inside | PASS 4 Hồng + 3 Bạch, house inside | PASS 2 Hồng + 3 Bạch, house inside | PASS 3 + 3, house beside the trophy |
| Brush/frost trail | PASS 390 px wide, opacity 0.96 | PASS faint previous-stone frost | PASS swept trail, opacity 0.72, ends on stone 99 | — |
| Two paths from the moving stone (C3) | PASS gold solid and grey dashed, ends 66 px apart, ghost at the unswept rest | — | — | — |
| Curl on every shown path | PASS both futures bend | PASS 14 dots, path bowed, end is the 120 cm rest | PASS trace bows and ends on the stone | — |
| Aim: thrower at the left, skip broom target, meter matches the sim | — | PASS thrower box starts at x 0, skip at (1032, 320) inside the frame, caret 36.5% DRAW, label 120 cm | — | — |
| Cover LAST STONE with hammer; aim plan card; replay plan line | PASS LAST STONE, hammer Hồng | PASS `right guard → draw for 2`, DRAW and TAKEOUT zones | PASS `Plan: double take-out → Hồng scores 1` | — |
| Cup trophy ≥ 240 px, natural, 4 winners, card | — | — | — | PASS 628 px tall, ratio 1.19, 4 winners facing the camera, `Hội An Final · Hồng 6-5`, confetti 0 |
| File 1280×800 JPEG under 235520 bytes | PASS 220826 | PASS 225496 | PASS 222514 | PASS 223986 |
| Load order: 12 core files first after `main.js` | PASS — see below | PASS | PASS | PASS |

`game/src/main.js` lines 2–13, in order: `stone-curl-sim.js`, `sweep-friction.js`, `stone-collisions.js`, `end-scoring-hammer.js`, `khoi-shot-planner.js`, `landing-forecast.js`, `sheet-3d-renderer.js`, `brush-frost-trail.js`, `overhead-cam.js`, `house-cam.js`, `club-scoreboard.js`, `weight-zone-meter.js`.

### 250×156

Each JPEG was downscaled to 250×156 and looked at. The house rings, both stone colours, the house-cam target, and on the cup the handles, base, and four standing bodies stay recognizable. The 22 px score digits become about 4 px, so the end columns read as a two-colour grid with a gold total column. The 84 px board cannot grow and still stay inside 11% of 800 px, which is the digit-size limit at this thumbnail.

### Not done in 2B

No checklist row above is a FAIL. The cup's 12-ft ring reaches x 1297, so 17 px of the outer ring sits past the right edge; the trophy, four winners, and the rest of the house are inside the frame. The cover card is still the live 5–5 last-stone rollout (`Bạch steals 1 (5-6)` / `Hồng scores 1 (6-5)`), which is the spawned shot. The selftest scenario search still prints the wiring example `(6-4)` / `(8-3)`. Nothing was submitted to make.fun.
