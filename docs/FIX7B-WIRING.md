# FIX7B stage 2 wiring

Stage 1 added modules only. Muse is editing the files below on branch `3d`. After that work is merged onto `3d-fix7b-gb`, wire the new modules in this order. Do not change the module APIs.

World frame, already used by the renderer: sheet `x` is world X (hack toward the button), sheet `y` is world Z, up is Y. `createOverheadCam` sets `camera.up` to `(1, 0, 0)` so sheet +X is screen up.

## 1. Mount points in `game/index.html`

Inside `#stage`, keep `#sheet` and `#hud`. Add empty hosts:

- `#club-scoreboard` at the top edge, full width
- `#end-plan-ribbon` for the plan line
- `#weight-meter` for the zone meter
- `#rest-forecast` for the rest label

The scoreboard sets its own height to 86px (10.75% of an 800px frame).

## 2. `game/src/main.js` `bootSonMai`

After `ensureV61State(box.state)`:

1. `createClubScoreboard(document.getElementById('club-scoreboard'))`
2. `createWeightZoneMeter(document.getElementById('weight-meter'), physicsSim)` where `physicsSim` is the module that exports `predictShotTrajectory`
3. `createEndPlanRibbon(document.getElementById('end-plan-ribbon'))`
4. Keep the three return values on one object the frame loop can see.

Do not call them before the match state exists. `update` runs from the frame loop, not from boot.

## 3. `game/src/render-3d-lacquer-arena-scene.js`

In `initContext`, after the scene and lights exist:

1. `createOverheadCam(THREE, SHEET, { aspect: 1280/800, viewWidth: 1280, viewHeight: 800 })`
2. `createBrushFrostTrail(THREE, scene)`

In `renderFrame3D`, after `syncStoneMeshes`:

1. For each pooled stone mesh, `applyTopDownStoneReadability(THREE, mesh, stone.team)`. The helper removes a previous `top-down-readability` group, so calling it every frame is safe. Skip stones that are not alive.
2. Pick the camera, then render with it:
   - `phase === 'aim'` or shot `aim`: `frameSheetFromHog()` (pitch stays >= 70, hog line to back line)
   - `phase === 'slide'` once the delivery has passed the hog, and while stones are settling: `frameHouse()` (pitch 80–90, full 12-ft ring plus the last 40% of the sheet)
   - shot `cup`, or the match-over celebration: `frameCelebration()` (house fully in frame, open ice on -Z for the trophy)
3. Leave the C-key cycle in `broadcast-cameras-3d-follow-aim-house-pip-replay.js` (`CAMERA_CYCLE_ORDER` / `cameraRigFor`) able to select the other rigs. Add `'overhead'` to that cycle; when it is selected, use the overhead camera above instead of `cameraRigFor`.

`frameHouse` is the default for the final approach and the settle. Chase and behind-the-thrower stay on the cycle.

## 4. `game/src/match-loop.js`

In `beginDelivery`, before the stone is released: `frostTrail.clear()`. The trail from the previous stone stays until this call.

In `stepMatch`, inside the `phase === 'slide'` block, after `stepWorld`: if `state.delivery` is alive, `frostTrail.record(state.delivery, !!state.sweeping)`. Sheet `y` is the lateral coordinate. The ribbon is about 0.6 of the rendered stone diameter and stays until the next `clear()`. Leave the material `toneMapped: false`: under the arena's ACES exposure the lit ice is brighter than a tone-mapped white, and the frost streak disappears.

## 5. Aim HUD each frame

From the same place that already refreshes the aim HUD (`renderFrame3D` when `phase === 'aim'`, or the aim branch of `stepMatch`):

1. `state.hammerExpected = hammerExpectedValue(state, landingForecast)`. Pass the `landing-forecast-monte-carlo.js` module. The number is the hammer team's expected points, the planner's `lying` values weighted by each plan's `winPct`. No fixed score.
2. `scoreboard.update(state)`. It reads `end`, `endScores` (`{hong, bach, blank, hammer}`), `totals`, `hammer`, `lastStone`, and `hammerExpected`.
3. `weightMeter.update(state)`. It reads `weight`, `aimY`, `spin`, `hallId`, `end`, `stonesThrown`. Zone edges are binary-searched with `predictShotTrajectory`. The label is `ZONE weight (weight*10) -> stops N cm from button`.
4. `planRibbon.update(endPlanFromPlanner(state, khoi))`. Pass `khoi-ai-reads-your-habits.js`. That call runs `evaluateGuardTarget`, `evaluateDrawTarget`, and `evaluateTakeoutTarget`. Cache the result until `stones`, `end`, or `stonesThrown` change. The ribbon shows at most 3 steps.

`LAST STONE` shows when `state.lastStone` is true or `state.end >= SHEET.ends`.

## 6. `game/src/finish-delivery-scoring.js` `finishDelivery`

The aim path already stores a forecast (`state.landingForecast` from `simulateLandingForecast`, or the active plan's `forecast`). After the delivery has stopped:

```js
const measured = measureRestVsForecast(
  state.landingForecast || state.planCards && state.planCards[0] && state.planCards[0].forecast,
  { x: delivery.x, y: delivery.y },
);
state.restForecastLabel = measured.label;
```

Paint `state.restForecastLabel` into `#rest-forecast`. The text is `rest N cm from forecast`, with N the rounded centimetre distance from the forecast ghost (`mean`, or `x`/`y`) to the real rest.

## 7. What not to reimplement

- Do not copy sheet metres, zone weights, or expected points into the HUD. The modules read `SHEET`, `predictShotTrajectory`, `simulatePlanOutcomes`, and Khói's evaluators.
- Do not replace `createBrushFrostTrail` with the old `state.trails` polyline. `recordBrushTrail` can keep feeding gameplay data; the visible ice streak is the frost ribbon.
- Call `applyTopDownStoneReadability` on the mesh `createStoneMesh` already built. It adds the lacquer top, white handle, dark ring, and contact shadow on top of that mesh.
