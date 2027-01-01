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
