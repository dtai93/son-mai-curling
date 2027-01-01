# FIX7B stage 2 wiring

Stage 1 added modules only. Muse is editing the files below on branch `3d`. After that work is merged onto `3d-fix7b-gb`, wire the new modules in this order. Do not change the module APIs.

World frame, already used by the renderer: sheet `x` is world X (hack toward the button), sheet `y` is world Z, up is Y. `createOverheadCam` keeps `camera.up` at `(0, 1, 0)`. The camera sits on the near side (+Z) and looks toward the far side (−Z), pitched down, so sheet +X runs to screen right and a standing player's head, torso and both legs all read. Pitch stays in the 65–72° band (aim view 60–70°). The 12-ft ring's screen ellipse (vertical diameter / horizontal diameter) stays at least 0.90.

## 1. Mount points in `game/index.html`

Inside `#stage`, keep `#sheet` and `#hud`. Add empty hosts:

- `#club-scoreboard` at the top edge, full width
- `#end-plan-ribbon` for the plan line
- `#weight-meter` for the zone meter
- `#rest-forecast` for the rest label

The scoreboard sets its own height to 88px (11% of an 800px frame). Team names are canvas plates: one `fillText` of the whole string `"HỒNG HẠC"` or `"BẠCH NGỌC"` in the game font stack (`Segoe UI`, `Segoe UI Variable`, Candara, `Trebuchet MS`). Do not draw those names with CSS `letter-spacing`; that splits the Vietnamese marks.

## 2. `game/src/main.js` `bootSonMai`

After `ensureV61State(box.state)`:

1. `createClubScoreboard(document.getElementById('club-scoreboard'))`
2. `createWeightZoneMeter(document.getElementById('weight-meter'), physicsSim)` where `physicsSim` is the module that exports `predictShotTrajectory`
3. `createEndPlanRibbon(document.getElementById('end-plan-ribbon'))`
4. Keep the three return values on one object the frame loop can see.

Do not call them before the match state exists. `update` runs from the frame loop, not from boot.

## 3. `game/src/render-3d-lacquer-arena-scene.js`

In `initContext`, after the scene and lights exist:

1. `createOverheadCam(THREE, SHEET, { aspect: 1280/800, viewWidth: 1280, viewHeight: 800, uiTop: 88/800, uiBottom: 0.09 })`
2. `createBrushFrostTrail(THREE, scene)`

`uiTop` and `uiBottom` are the fractions the scoreboard and the bottom HUD already cover. The solver puts the tee on the horizontal centre of the band between them.

In `renderFrame3D`, after `syncStoneMeshes`:

1. For each pooled stone mesh, `applyTopDownStoneReadability(THREE, mesh, stone.team)`. The helper removes a previous `top-down-readability` group, so calling it every frame is safe. Skip stones that are not alive. The lacquer disc uses `readableStoneRadius()` (true 0.29 m diameter at 1.15×). The gameplay mesh from `createStoneMesh` is about twice that, because `SHEET.stoneR` is stored as a radius near 0.29 m. Scale that mesh by `readableStoneRadius() / (SHEET.stoneR * SHEET.stoneScale)` and parent the readability group on an unscaled holder, or the top disc doubles the scale.
2. Pick the camera, then render with it. Every overhead frame keeps the sheet horizontal (delivery left to right) and the tee near 70% of the frame width:
   - `phase === 'aim'` or shot `aim`: `frameAim()` (pitch 67, hog line to back line). `frameSheetFromHog()` is the same span at pitch 68.
   - `phase === 'slide'` once the delivery has passed the hog, and while stones are settling: `frameHouse()` (pitch 70). The 12-ft ring is about 60% of the height between the scoreboard and the bottom HUD, the approach runs off to the left, and the neighbouring sheet stays outside the frame.
   - shot `cup`, or the match-over celebration: `frameCelebration()` (pitch 69, house fully in frame, open ice to the right of the rings for the trophy). The trophy sits in that open ice at >= 200 px tall and does not cover the 12-ft ring. Winners stand beside it with both legs visible.
3. Leave the C-key cycle in `broadcast-cameras-3d-follow-aim-house-pip-replay.js` (`CAMERA_CYCLE_ORDER` / `cameraRigFor`) able to select the other rigs. Add `'overhead'` to that cycle; when it is selected, use the overhead camera above instead of `cameraRigFor`.

`frameHouse` is the default for the final approach and the settle. Chase and behind-the-thrower stay on the cycle.

## 4. `game/src/match-loop.js`

In `beginDelivery`, before the stone is released: `frostTrail.clear()`. The trail from the previous stone stays until this call.

In `stepMatch`, inside the `phase === 'slide'` block, after `stepWorld`: if `state.delivery` is alive, `frostTrail.record(state.delivery, !!state.sweeping)`. Sheet `y` is the lateral coordinate. `frostRibbonWidth()` is 0.6 of the readable stone diameter (`0.29 * 1.15 * 0.6` m): one pale-cyan ribbon, no dark contour, translucent, with the scratch texture. It must stop at that stone's rest. A thin dashed ribbon in a contrasting colour can show the unswept path and must stop at the unswept rest. Leave the material `toneMapped: false`: under the arena's ACES exposure the lit ice is brighter than a tone-mapped white, and the frost streak disappears.

## 5. Aim HUD each frame

From the same place that already refreshes the aim HUD (`renderFrame3D` when `phase === 'aim'`, or the aim branch of `stepMatch`):

1. `state.hammerExpected = hammerExpectedValue(state, landingForecast)`. Pass the `landing-forecast-monte-carlo.js` module. The number is the hammer team's expected points this end. `lying` on each plan is the thrower's points; the helper flips the sign when the thrower is not the hammer, then weights by `winPct`. No fixed score. Paint it with `formatHammerEv` from the same module. A positive value is `+1.7 pts` (one decimal). A negative value is `· steal risk 1.2`, so the scoreboard line reads `HAMMER · steal risk 1.2`. That wording is the same fact as a no-sweep line in which the other team steals. The scoreboard already calls that formatter. The selftest fixture and the preview must both go through `hammerExpectedValue` on their own state; they are not the same house, so the digits differ.
2. `scoreboard.update(state)`. It reads `end`, `endScores` (`{hong, bach, blank, hammer}`), `totals`, `hammer`, `lastStone`, and `hammerExpected`.
3. `weightMeter.update(state)`. It reads `weight`, `aimY`, `spin`, `hallId`, `end`, `stonesThrown`. The coloured bands are still the five centre-line weight windows. The marker, the zone name and the distance come from one `predictShotTrajectory` of that aimed release (no sweep). A rest in the house is `DRAW · stops N cm from button`, and the marker sits inside the DRAW band at the same rest, not on the GUARD border. A rest that reaches the back board is `TAKEOUT · hits shot rock at N m/s` (speed from that same call). Peel uses the same sentence with the PEEL name.
4. `planRibbon.update(endPlanFromPlanner(state, khoi))`. Pass `khoi-ai-reads-your-habits.js`. That call runs `evaluateGuardTarget`, `evaluateDrawTarget`, and `evaluateTakeoutTarget`, then drops takeout steps on a draw-weight state and draw steps on a takeout-weight state so the ribbon cannot name a shot the sweep card contradicts. Cache the result until `stones`, `end`, or `stonesThrown` change. The ribbon shows at most 3 steps.

`LAST STONE` shows when `state.lastStone` is true or `state.end >= SHEET.ends`.

## 6. `game/src/finish-delivery-scoring.js` `finishDelivery`

Do not compare the stone to `simulateLandingForecast`. That call is a Monte Carlo mean (weight, line and sweep noise) and sits tens of centimetres off a deterministic rest. Build the forecast with `predictShotTrajectory` from the delivery's hog-line snapshot (`x`, `y`, `vx`, `vy`, `spin`) and the same sweep the stone actually had after the hog. A full-path `sweep: 1` predict from the hack does not match `stepWorld`, because `stepWorld` only sweeps once the stone has crossed the hog and then ramps `sweepHeat`. When the preview forces `sweepHeat` to 1 at the hog, the hog-snapshot predict lands within about 1 cm. Pass that last point to `measureRestVsForecast` with the same stone's rest:

```js
const measured = measureRestVsForecast(forecastRest, { x: delivery.x, y: delivery.y });
state.restForecastLabel = measured.label;
```

Paint `state.restForecastLabel` into `#rest-forecast`. The text is `rest N cm from forecast`, with N the rounded centimetre distance. N should be a few centimetres. A number near 45 means the forecast was the noisy mean, or it was not run with the same sweep.

## 7. What not to reimplement

- Do not copy sheet metres, zone weights, or expected points into the HUD. The modules read `SHEET`, `predictShotTrajectory`, `simulatePlanOutcomes`, and Khói's evaluators.
- Do not replace `createBrushFrostTrail` with the old `state.trails` polyline. `recordBrushTrail` can keep feeding gameplay data; the visible ice streak is the frost ribbon.
- Call `applyTopDownStoneReadability` on the mesh `createStoneMesh` already built. It adds the lacquer top, a team-coloured handle (a bar with a rounded grip, not a white dash), dark ring, and contact shadow on top of that mesh.

## 8. Stage 1C preview scene (for the Stage 2 shot staging)

The preview searches with `tools/fix7b-scenario-search.mjs` (`findCoverScenario`). It rolls the real `stepWorld` loop. The kept release, on Hà Nội ice, end 7, stones thrown 12, seed 1:

- Release: Hồng, `aimY -1.1`, `weight 0.4225`, `spin 1` (out-turn). Free-stone rest is 38 cm from the button. That is the weight meter's draw.
- Laid stones, centres, metres from the hack end (`teeX` is 36.02):
  - Bạch `(34.67, 1.25)`, `(36.37, 0.04)`, `(37.47, 1.05)`
  - Hồng `(36.17, 0.75)`, `(34.97, -1.20)`, `(37.52, -1.15)`
- No sweep: the draw stops at `(35.625, -0.022)`. Bạch stays shot. `Bạch steals 1 (6-4)` from a 6–3 score.
- Sweep hard, only after the hog, `sweepHeat` forced to 1: the same stone runs into the Bạch at `(36.37, 0.04)` and rests at `(36.050, -0.511)`. Hồng's stone at `(36.17, 0.75)` is second. `Hồng scores 2 (8-3)`.
- Stage 2 should spawn this layout and this release. Draw both rests: the swept stone solid, the unswept stone as the ghost. They are 0.65 m apart, clear of the other rocks.

Aim line: dotted gold dashes along that no-sweep integrator path, from the hog (the left / hack side of the aim frame) to a small ring on the rest in the house. The path curls from about `y = -0.41` back toward the centre. It stays inside the side lines.

Rink edges: the preview calls `buildHallAtmosphere('ha-noi')` read-only and clones that module's `lacquer-walkway-back` onto the two cream walkway strips. If that import throws, leave the group unbuilt and keep the `hall` note on `window.__fix7b` (`hook: …`). Do not reimplement the hall. The "8 SKIPS · 5 HALLS" line (five halls in `data-skips.js`) is an HTML plate, bright gold `#FFE28A` on lacquer `#9A221C`, 28 px at 1280×800, so it still reads when the frame is shown at 768×480.

Celebration trophy: Stage 2 mounts the real trophy model beside the house, not on the rings, at least 200 px tall, with the winners standing and both legs in frame. From `frameCelebration` a natural 1.1 m cup is only about 40 px tall, and the open ice right of the 12-ft is about 1.5 m wide, so a natural-proportion 200 px cup does not fit this wide shot. The preview marker is a size proof only: scale `(0.85, 3.8, 0.85)` at `(teeX + houseR + 0.20, 0, 1.57)`, on the near-side ice about a metre clear of the skip (the skip module stands at `teeX + houseR + 0.5`). The mesh crown is local y 1.20 (the bowl, above the 1.1 m lip). The capture projects that box and fails unless the whole marker is at least 200 px tall, its top is below the banner (screen y > 160), its left edge clears the 12-ft ring, and it stays inside the frame. Stage 2 should use the closer cup camera for the real model at natural proportions, with the winners standing beside it and both legs visible; do not copy the preview stretch. The full `buildHallAtmosphere('ha-noi')` group is constructed and its `lacquer-walkway-back` mesh is copied onto both cream edges. The rest of that group stays out of the overhead frame, because the truss crosses the sheet.
