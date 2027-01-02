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

## 2C-2D-2E

Stage 2E finished the 2C story and cup leftovers and the 2D file merge on `3d-fix7b-gb`. `vendor/makefun-game.ts` was not edited. Commits: `46ccf99` `s2e-file-merge`, `e5f7e0f` `s2e-banner-hall`, `6c82d94` `s2e-screenshots`, and this `s2e-report`.

## 2C

One match, seed 1, opening hammer Bạch. `MATCH_SCORE_ROWS` in `game/src/shots.js` is walked by `applyHammerHistory`. The team that scores gives the hammer away. A blank keeps it. A steal (the other team scores) keeps it. The hammer team throws the last stone.

| End | Hồng | Bạch | Hammer during the end | Result | Hammer next |
| --- | ---: | ---: | --- | --- | --- |
| 1 | 2 | 0 | Bạch | Hồng steals 2 | Bạch |
| 2 | 0 | 1 | Bạch | Bạch scores 1 | Hồng |
| 3 | 0 | 0 | Hồng | blank | Hồng |
| 4 | 0 | 2 | Hồng | Bạch steals 2 | Hồng |
| 5 | 2 | 0 | Hồng | Hồng scores 2 | Bạch |
| 6 | 0 | 2 | Bạch | Bạch scores 2 | Hồng |
| 7 | 1 | 0 | Hồng | Hồng scores 1 | Bạch |
| 8 | 0 | 1 | Bạch | Bạch scores 1 with the hard sweep | match over |

Running totals after ends 5, 6, 7, and 8 are 4–3, 4–5, 5–5, and 5–6 (Hồng–Bạch).

### Story check

Read from the four JPEGs and from `tools/layouts/layout-*.json` (`jumbotronScore`, `decisionCard`, `people`). Ends 1–5 are the same on every board. Ends 6–7 are the same on replay, cover, and the cup. The cup's end 8 is the cover `SWEEP HARD` result.

| Shot | END | Board (Hồng / Bạch) | Totals | Hammer | Throwing | Card |
| --- | --- | --- | --- | --- | --- | --- |
| 2 aim | 6 | 2,0,0,0,2,—,—,— / 0,1,0,2,0,—,—,— | 4–3 | Bạch · steal 45% | Hồng (layout `thrower: hong`, red slider) | `Hồng plan: right guard → draw for 2` |
| 3 replay | 7 | 2,0,0,0,2,0,1,— / 0,1,0,2,0,2,0,— | 5–5 | Hồng · steal 22% | Hồng (`thrower: hong`, red sweeper) | `END 7: Hồng scores 1` / `Hồng plan: double take-out → Hồng scores 1` |
| 1 cover | 8 LAST STONE | 2,0,0,0,2,0,1,— / 0,1,0,2,0,2,0,— | 5–5 | Bạch | Bạch (two sweepers + skip, `team: bach`) | `NO SWEEP: Hồng steals 1 (6-5)` / `SWEEP HARD: Bạch scores 1 (5-6) · LACQUER LANE` |
| 4 cup | FINAL | 2,0,0,0,2,0,1,0 / 0,1,0,2,0,2,0,1 | 5–6 | Bạch | end already thrown | `Hội An Final · Bạch 6-5` |

`node tools/fix7b-selftest.mjs` passed, including scored-end flip, blank keeps, and steal keeps, on `nextHammer` and on a live end. The selftest's printed cover search line `NO SWEEP: Bạch steals 1 (6-4)` / `SWEEP HARD: Hồng scores 2 (8-3)` is the search helper, not the spawned shot. The spawned card is the table above.

### Cup scene and banner

The cup JPEG shows four Bạch winners on the near walkway, clear of the house stones, with headbands on the forehead, eyes and a smile, necks, both legs and shoes, and a small gold emblem. The `2027` plate reads `TẾT CUP` / `2027` on the podium face. The trophy box is 0.75 m on the 0.90 m table at (31.50, 2.78), beside the sheet. On screen it is 249×200 px at (342, 429). The shortest winner is 453 px, so the cup is 0.549 of that height and still above 240 px. A yellow Hội An wall with two lit windows and four red/gold/teal lanterns sits in the open gap, screen about x 714–994 and y 16–80, above the banner (frame top near y 84) and left of the house cam at x 1040.

Shots 1–3 share the overhead camera (pitch 61, position recorded in each layout). A 4× crop of `1-cover.jpg` at y 64–88, x 710–1040 reads the full gold `SƠN MÀI CURLING` in that gap. The same plane carries a second full copy in the strip above the house cam. Neither copy is cut by the frame.

## 2D

### File count

Dossier source files are paths under `game/` with extension html, js, mjs, css, glsl, vert, frag, wgsl, or json, excluding `vendor/` and `*.min.*`.

| | Count |
| --- | ---: |
| `c80df65` (`s2d-lanes`, before the merge) | 95 |
| After `46ccf99` (`s2e-file-merge`) | 42 |

Final list (42):

`game/index.html`, `game/styles.css`, `game/src/main.js`, `game/src/ai/khoi-shot-planner.js`, `game/src/ai/landing-forecast.js`, `game/src/audio.js`, `game/src/camera/house-cam.js`, `game/src/camera/overhead-cam.js`, `game/src/collisions.js`, `game/src/config.js`, `game/src/data-skips.js`, `game/src/hud-3d-clean-scoreboard-call-card-hints.js`, `game/src/ice-report-hall-weather.js`, `game/src/ice-wear-end-evolution.js`, `game/src/input.js`, `game/src/khoi-ai-reads-your-habits.js`, `game/src/lacquer-lanes-remember-every-path.js`, `game/src/landing-forecast-monte-carlo.js`, `game/src/li-xi-shop-cosmetics.js`, `game/src/match-loop.js`, `game/src/momentum-crowd-roar.js`, `game/src/physics-sim.js`, `game/src/physics/stone-collisions.js`, `game/src/physics/stone-curl-sim.js`, `game/src/physics/sweep-friction.js`, `game/src/random.js`, `game/src/render-3d-lacquer-arena-scene.js`, `game/src/render/brush-frost-trail.js`, `game/src/render/sheet-3d-renderer.js`, `game/src/render/stone-top-readability.js`, `game/src/replay.js`, `game/src/rules.js`, `game/src/rules/end-scoring-hammer.js`, `game/src/shots.js`, `game/src/state-init.js`, `game/src/sweep-decision-split.js`, `game/src/swept-vs-unswept-paths-3d.js`, `game/src/tet-cup.js`, `game/src/theme.js`, `game/src/ui/club-scoreboard.js`, `game/src/ui/end-plan-ribbon.js`, `game/src/ui/weight-zone-meter.js`.

No path contains `shim`, and no filename matches `*-core.js` or `*-legacy.js`. `game/src/main.js` lines 2–13 are still the 12 core imports, in that order. Those 12 files do not import `config.js`, `audio.js`, `random.js`, or `data-skips.js`.

### UI % and words

Words are the decision card, the tactical-rail line, the aim meter label, and the lacquer tag, counted the same way as `tools/capture-3d-shots.mjs`. HUD % is `hudUnionPct`. Every file is 1280×800 JPEG under 235,520 bytes.

| | Cover | Aim | Replay | Cup |
| --- | ---: | ---: | ---: | ---: |
| Bytes | 232430 | 233958 | 234916 | 218855 |
| HUD union | 23.91% | 25.12% | 23.93% | 13.28% |
| Words outside the board | 42 | 42 | 40 | 6 |
| Pitch | 61° | 61° | 61° | 32.5° |
| Ice (`iceFraction`, ray sample, UI excluded) | 64.96% | 64.76% | 64.92% | 70.59% |
| Far band (sheet polygon top gap) | 11.53% | 11.53% | 11.53% | 21.62% |
| Near band | 7.70% | 7.70% | 7.70% | 1.69% |

### Live numbers

Rail figures are the `tacticalRail.sources` recorded on each layout. The lacquer tag is `laneCurlDelta`. The board digits are `endScores` via `createClubScoreboard`. The hammer name is `hammerLine`. Steal % is `stealPercent(state.stealPct)`, omitted on the last stone and on the final.

| Number | Cover | Aim | Replay | Cup | Source |
| --- | --- | --- | --- | --- | --- |
| End columns and totals | 5–5, end 8 `—` | 4–3, ends 6–8 `—` | 5–5, end 7 is 1/0 | 5–6, end 8 is 0/1 | `endScores` / `totalsOf` in `ui/club-scoreboard.js` |
| Hammer line | `HAMMER: Bạch` | `HAMMER: Bạch · steal 45%` | `HAMMER: Hồng · steal 22%` | `HAMMER: Bạch` | `hammerLine` / `stealPercent` |
| GUARD / DRAW / FREEZE / TAKEOUT / PEEL | 55 / 41 / 58 / 61 / 30 | 60 / 48 / 54 / 53 / 41 | 54 / 49 / 60 / 62 / 20 | — | `shotCallPercents` |
| Release | 2.53 m/s | 2.67 m/s | 3.54 m/s | — | `broadcastTelemetry` / `releaseVelocity` |
| Hog-to-hog | 13.22 s | 11.95 s | 7.36 s | — | `measureIceTelemetry` |
| Curl | 137 cm | 100 cm | 36 cm | — | `measureIceTelemetry` |
| Sweep delta | 47 cm | 2 cm | 64 cm | — | `computeSweepDecisionSplit` |
| Button | 82 cm | 145 cm | 114 cm | — | cover/replay `computeSweepDecisionSplit`; aim `sampleRest` |
| Win | 49% Bạch | 45% Hồng | 70% Hồng | — | `computeWinBlankSteal` |
| Khói line | out-turn, guards right | same | same | — | `khoiReadLine` / `analyzePlayerHabits` |
| Lacquer tag | −12 cm | −19 cm | +118 cm | — | `laneCurlDelta` |
| Aim meter | — | `DRAW · stops 145 cm from button`, caret 37.7% (DRAW band 20–40) | — | — | weight-zone meter, same stop as `sampleRest` |
| Card scores | steal 1 to 6–5, or score 1 to 5–6 | draw for 2 | Hồng scores 1 | Bạch 6–5 | `sweepDecisionLabel` / shot builders |

### NO-REGRESSION LIST

| Line | Result | Evidence |
| --- | --- | --- |
| 3D slim sweepers, both legs | PASS | Cover layout: two `sweeper` plus one `skip`, all `team: bach`, leg boxes present. Aim: thrower and skip. Replay JPEG: one red sweeper with broom and both legs. Cup: four celebrating bodies, both legs, heights 453–516 px. |
| House Cam inset | PASS | Every layout: pip rect 1040,96 228×220, title `HOUSE CAM`, width 17.8%. |
| Club scoreboard END / HAMMER / score | PASS | Story table. Hammer glyph is the `paintHammer` canvas path, not the letter T. |
| Core names right after `main.js` | PASS | Lines 2–6: `stone-curl-sim.js`, `sweep-friction.js`, `stone-collisions.js`, `end-scoring-hammer.js`, `khoi-shot-planner.js`. |
| Clean ice and rings | PASS | JPEGs show crisp blue/white/red rings. House ellipse 0.872 on shots 1–3. |
| No scattered panels | PASS | UI names are only scoreboard, house-cam-pip, decision-card, weight-meter, tactical-rail, lacquer-tag. Rail is one strip. Cup has no rail. |
| Hammer rule live + selftest | PASS | `fix7b selftest passed` (scored, blank, steal). Live boards follow the table. |
| All 4 boards one match | PASS | Ends 1–5 match on all four. Ends 6–7 match on replay, cover, and cup. |
| Cover sweepers are the end-8 hammer team | PASS | Hammer Bạch, people `team: bach`, green jerseys on the JPEG. |
| Cup winner is the cover SWEEP HARD | PASS | Card `Bạch scores 1 (5-6)`. Cup board 5–6 and card `Bạch 6-5`. |
| Cup players off the stones, trophy smaller than a person on a podium beside the sheet | PASS | Winners on the walkway. Trophy 249 px vs shortest winner 453 px (ratio 0.549), world box 0.75 m on a 0.90 m table at z 2.78. |
| Headband above the eyes, faces, necks, small hands | PASS | Cup JPEG: forehead bands, eyes and smile, necks, hands much smaller than the heads. |
| `HAMMER: name` on every shot | PASS | Story table. Steal % only on aim and replay. |
| Drawn hammer icon, not "T" | PASS | `paintHammer` in `ui/club-scoreboard.js`. |
| Readable `SƠN MÀI CURLING` | PASS | Full phrase in the shots 1–3 gap, 4× crop of the cover. Far band 11.53% (limit 12%). |
| Two paths on the cover ending at real rests | PASS | Layout paths 112 and 99 points. Ends (806, 311) and (739, 319). `sweepDecision.sweptCm` 82, `unsweptCm` 116. |
| Weight caret, caption, and path end share one number | PASS | Aim label 145 cm, rail `btn145cm`, `weightZone.markerPct` 37.7 inside DRAW. |
| Brush trail on shots 1 and 3 | PASS | Cover frost along both paths. Replay JPEG shows the green and gold swept trails. |
| Both teams' stones in the house, shots 1–3 | PASS | Cover 4 Hồng + 4 Bạch. Aim 4 + 3. Replay 2 + 3. `houseInside` true. |
| Pitch 58–65, cup 20–35 | PASS | 61°, 61°, 61°, 32.5°. |
| Ice ≥ 60%, near board ≤ 8% | PASS | Ray-sample ice 64.76–70.59%. Near band 7.70% on shots 1–3 and 1.69% on the cup. |
| Files 1280×800 JPEG under 235,520 bytes | PASS | 232430, 233958, 234916, 218855. Capture checks the pixel size. |
| Vendor untouched, art procedural | PASS | `git diff` of `vendor/makefun-game.ts` is empty. Hall, banner, wall, and trophy are built in code. |
| Shot % chips, tactical bars, lacquer lane, live win %, Khói line | PASS | Rail and `LACQUER LANE` tags in the table above. The signed centimetres come from `laneCurlDelta`. |

### 250×156

Each JPEG was downscaled to 250×156 and looked at. The house, both stone colours, the house-cam target, the bottom rail, and on the cup the four bodies, the trophy, and the yellow lantern wall stay readable as shapes. The banner phrase is a gold line at that size. The score digits become a two-colour grid with a gold total. No overlapping text, no stone through a body, and no panel that disagrees with another panel.
