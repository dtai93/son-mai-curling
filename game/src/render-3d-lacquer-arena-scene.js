/** Lacquer Arena 3D scene entry: WebGL renderer, bright hall lighting with soft shadows, per-frame stone sync and a clean HUD overlay and four hall atmospheres. */

import * as THREE from '../vendor/three.module.min.js';
import { coverCameraRig, cameraRigFor, projectToScreen, FRAME_W, FRAME_H, THROWER_PIP_RECT } from './broadcast-cameras-3d-follow-aim-house-pip-replay.js';
import { buildLacquerLanes3D, updateLacquerLanes3D, knotWorldPositions } from './lacquer-memory-lanes-and-gold-jade-knot-3d-inlay.js';
import { buildSweptVsUnsweptPaths3D, updateSweptVsUnsweptPaths3D } from './swept-vs-unswept-paths-3d.js';
import { drawHouseCamOverlay, HOUSE_PIP_RECT } from './house-cam-measures-cm-distances.js';
import { computeSweepDecisionSplit, sweepDecisionLabel } from './sweep-decision-split.js';
import { caliperMeasure } from './brass-caliper-measure-cam.js';
import { SHEET } from './config.js';
import {
  buildArenaSheet, buildIceWearOverlay, updateArenaSheet, updateIceWearOverlay,
} from './sheet-3d-ice-house-boards-and-stands.js';
import { syncStoneMeshes, abilityColorOf } from './stones-3d-granite-with-team-handles.js';
import { syncCurlers3D } from './low-poly-curlers-3d-jackets-pants-two-legs.js';
import { drawHud3D, coveredArea } from './hud-3d-clean-scoreboard-call-card-hints.js';
import { buildHallAtmosphere, applyHallAtmosphere, HALL_ATMOSPHERES, updateArenaDetail } from './halls-3d-dalat-hanoi-hue-lanterns-hoian.js';
import { inlayTilesForState } from './lacquer-inlay-ice.js';
import { buildShotStaging3D, drawShotStagingHud } from './shot-staging-replay-cup-aim-effects-3d.js';
import { buildWeightZoneBands3D, updateWeightZoneBands3D, WEIGHT_METER_RECT } from './weight-meter-guard-draw-takeout-zones.js';
import { SHOT_WHEEL_RECT, WHEEL_CALLS, wheelSegmentAngle } from './shot-wheel-eight-calls.js';
import { frostSparklePoints, iceReportFor } from './ice-report-hall-weather.js';
import { crowdReactionFor } from './momentum-crowd-roar.js';
import { cosmeticsForState } from './li-xi-shop-cosmetics.js';
import {
  contexts, initContext as initRendererContext,
} from './render/sheet-3d-renderer.js';
import { createOverheadCam } from './camera/overhead-cam.js';
import { attachMotionStreak, createBrushFrostTrail } from './render/brush-frost-trail.js';
import { applyTopDownStoneReadability, readableStoneRadius } from './render/stone-top-readability.js';
import { hammerExpectedValue } from './rules/hammer-expected-value.js';
import { endPlanFromPlanner } from './ai/end-plan-from-planner.js';
import * as landingForecast from './landing-forecast-monte-carlo.js';
import * as khoi from './khoi-ai-reads-your-habits.js';
import { bendPathByLanes, broadcastTelemetry, formatTacticalRail, laneCurlDelta, predictShotTrajectory } from './physics-sim.js';
import { khoiReadLine, shotCallPercents } from './ai/khoi-shot-planner.js';
import { scoreEnd } from './rules.js';

function initContext(canvas) {
  const ctx = initRendererContext(canvas, {
    FRAME_W, FRAME_H, coverCameraRig, buildArenaSheet, buildLacquerLanes3D,
    buildIceWearOverlay, buildWeightZoneBands3D, buildSweptVsUnsweptPaths3D,
  });
  ctx.overhead = createOverheadCam(THREE, SHEET, {
    aspect: FRAME_W / FRAME_H,
    viewWidth: FRAME_W,
    viewHeight: FRAME_H,
    uiTop: 88 / FRAME_H,
    uiBottom: 0.09,
  });
  ctx.frostTrail = createBrushFrostTrail(THREE, ctx.scene);
  ctx.aimDots = new THREE.Group();
  ctx.aimDots.name = 'aim-dots';
  ctx.scene.add(ctx.aimDots);
  ctx.aimDotKey = '';
  ctx.hudKey = '';
  return ctx;
}

/** Overhead is the default. C cycles to the other rigs. */
function overheadMode(state) {
  const s = state || {};
  if (s.shotName === 'cup' || s.phase === 'over') return 'cup';
  if (s.shotName === 'aim' || (!s.shotName && s.phase === 'aim')) return 'aim';
  if (s.shotName === 'cover' || s.shotName === 'replay') return 'house';
  if (s.phase === 'slide') {
    const stone = s.delivery;
    if (stone && stone.x >= SHEET.hogX) return 'house';
    return 'hog';
  }
  return 'house';
}

function frameOverhead(api, mode) {
  if (mode === 'aim') return api.frameAim();
  if (mode === 'hog') return api.frameSheetFromHog();
  if (mode === 'celebration') return api.frameCelebration();
  if (mode === 'cup') return api.frameCupClose();
  return api.frameHouse();
}

function overheadAsRig(api, mode, shotName) {
  const cam = api.camera;
  const bounds = api.bounds || {};
  const label = shotName ? `overhead-${mode}-${shotName}` : `overhead-${mode}`;
  return {
    id: 'overhead',
    name: label,
    camera: cam,
    pos: [cam.position.x, cam.position.y, cam.position.z],
    target: [bounds.lookX || SHEET.teeX, 0, bounds.lookZ || 0],
    fov: cam.fov,
  };
}

function wantsOverhead(state) {
  const id = state && state.cameraId;
  if (!id || id === 'overhead') return true;
  return false;
}

/**
 * Granite body is built at readableStoneRadius (stoneScale). If that
 * drifts, scale the body and keep the lacquer top on the unscaled mesh
 * so the disc is not applied twice.
 */
function fitReadableBody(mesh) {
  const factor = readableStoneRadius() / (SHEET.stoneR * SHEET.stoneScale);
  if (Math.abs(factor - 1) < 0.02) return;
  if (mesh.userData.bodyScaled) return;
  const body = new THREE.Group();
  body.name = 'granite-scaled-body';
  const kids = mesh.children.slice();
  for (let i = 0; i < kids.length; i++) {
    if (kids[i].name === 'top-down-readability') continue;
    body.add(kids[i]);
  }
  body.scale.setScalar(factor);
  mesh.add(body);
  mesh.userData.bodyScaled = true;
}

function hideFlatStoneDuplicates(mesh) {
  const kids = mesh.children.slice();
  for (let i = 0; i < kids.length; i++) {
    const obj = kids[i];
    if (obj.name === 'top-down-readability' || obj.name === 'granite-scaled-body') continue;
    if (obj.name === 'team-cap' || obj.name === 'cap-dark-outline'
      || obj.name === 'handle' || obj.name === 'contact-shadow') {
      obj.visible = false;
    }
  }
}

function applyReadableStones(pool, stones) {
  if (!pool) return;
  const byId = new Map();
  const list = stones || [];
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].id !== undefined) byId.set(list[i].id, list[i]);
  }
  pool.forEach((mesh, key) => {
    const match = byId.get(key);
    if (!match || match.alive === false) return;
    fitReadableBody(mesh);
    if (mesh.userData.readabilityTeam !== match.team) {
      applyTopDownStoneReadability(THREE, mesh, match.team);
      mesh.userData.readabilityTeam = match.team;
      hideFlatStoneDuplicates(mesh);
    }
  });
}

function syncAimDots(group, points) {
  const geo = group.userData.dotGeo || new THREE.BoxGeometry(0.22, 0.015, 0.05);
  const mat = group.userData.dotMat || new THREE.MeshBasicMaterial({
    color: '#F2D16B', toneMapped: false,
  });
  group.userData.dotGeo = geo;
  group.userData.dotMat = mat;
  while (group.children.length) {
    group.remove(group.children[0]);
  }
  if (!points || points.length < 2) return;
  let carry = 0.2;
  let prev = points[0];
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    let seg = Math.hypot(p.x - prev.x, (p.y || 0) - (prev.y || 0));
    if (seg < 1e-6) { prev = p; continue; }
    const ux = (p.x - prev.x) / seg;
    const uy = ((p.y || 0) - (prev.y || 0)) / seg;
    let walked = 0;
    while (carry + (seg - walked) >= 0.42) {
      const step = 0.42 - carry;
      walked += step;
      carry = 0;
      const dot = new THREE.Mesh(geo, mat);
      dot.position.set(prev.x + ux * walked, 0.045, (prev.y || 0) + uy * walked);
      // Local +X is the dash. rotation.y sends local +X to (cos θ, 0, -sin θ).
      dot.rotation.y = Math.atan2(-uy, ux);
      group.add(dot);
    }
    carry += seg - walked;
    prev = p;
  }
  const last = points[points.length - 1];
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.1, 0.16, 24),
    new THREE.MeshBasicMaterial({ color: '#F2D16B', side: THREE.DoubleSide, toneMapped: false, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(last.x, 0.026, last.y || 0);
  group.add(ring);
  addBroomTarget(group, last.x, last.y || 0);
}

/** Small broom lying on the ice at the skip's target (the sim rest). */
function addBroomTarget(group, x, z) {
  const mark = new THREE.Group();
  mark.name = 'broom-target';
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.02, 0.035),
    new THREE.MeshBasicMaterial({ color: '#5C3A1E', toneMapped: false }),
  );
  handle.position.set(x - 0.22, 0.04, z);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.035, 0.28),
    new THREE.MeshBasicMaterial({ color: '#F2D16B', toneMapped: false }),
  );
  head.position.set(x + 0.12, 0.045, z);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.30, 24),
    new THREE.MeshBasicMaterial({
      color: '#F2D16B', side: THREE.DoubleSide, transparent: true, opacity: 0.95,
      toneMapped: false, depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.03, z);
  mark.add(handle, head, ring);
  group.add(mark);
}

/** Ice-plane hit of a screen pixel. Sheet y is world z. */
function sheetPointAtScreen(camera, sx, sy) {
  camera.updateMatrixWorld(true);
  const e = camera.matrixWorld.elements;
  const right = [e[0], e[1], e[2]];
  const up = [e[4], e[5], e[6]];
  const fwd = [-e[8], -e[9], -e[10]];
  const pos = camera.position;
  const tanHalf = Math.tan(((camera.fov || 44) * Math.PI) / 360);
  const aspect = FRAME_W / FRAME_H;
  const ndcx = 2 * (sx / FRAME_W) - 1;
  const ndcy = 1 - 2 * (sy / FRAME_H);
  const dx = fwd[0] + right[0] * ndcx * tanHalf * aspect + up[0] * ndcy * tanHalf;
  const dy = fwd[1] + right[1] * ndcx * tanHalf * aspect + up[1] * ndcy * tanHalf;
  const dz = fwd[2] + right[2] * ndcx * tanHalf * aspect + up[2] * ndcy * tanHalf;
  if (dy >= -1e-8) return null;
  const t = -pos.y / dy;
  return { x: pos.x + t * dx, y: pos.z + t * dz };
}

/**
 * The overhead crop hides the hack. Park the delivering stone on the
 * real sim path at the left of the sheet, and bow that visible run in
 * the spin's direction so the curl reads. The last point stays the sim rest.
 */
function stageAimRelease(state, camera) {
  if (!state || state.shotName !== 'aim' || !camera) return null;
  // Plan the house before the delivery stone is parked on the visible
  // sheet. Moving that rock into the guard zone would change the card.
  if (!state.__aimPlanPinned) {
    try { state.__aimPlanPinned = endPlanFromPlanner(state, khoi); }
    catch (err) { state.__aimPlanPinned = null; }
  }
  const predicted = predictShotTrajectory({
    x: SHEET.hackX, y: 0,
    aimY: state.aimY == null ? 0 : state.aimY,
    weight: state.weight == null ? 0.39 : state.weight,
    spin: state.spin == null ? 1 : state.spin,
    sweep: 0,
    hallId: state.hallId, end: state.end, stonesThrown: state.stonesThrown,
    seed: state.seed, lanes: state.lanes, iceWear: state.iceWear,
  }) || [];
  if (predicted.length < 2) return null;
  const left = sheetPointAtScreen(camera, 28, 430);
  const releaseX = Math.min(33.1, Math.max(31.6, (left ? left.x : 30.15) + 2.2));
  const visible = predicted.filter((p) => p.x >= releaseX - 0.02);
  if (visible.length < 2) return null;
  // The sim path already bends at the lacquer braid. A sine bow would
  // hide that kink. The last point is still the sim rest.
  const shown = visible;
  const start = shown[0];
  const stone = (state.stones || []).find((st) => st && (st.atHack || st.id === 7));
  if (stone) { stone.x = start.x; stone.y = start.y; }
  if (state.aimThrower) {
    state.aimThrower.x = start.x;
    state.aimThrower.y = start.y;
    if (state.aimThrower.stone) {
      state.aimThrower.stone.x = start.x;
      state.aimThrower.stone.y = start.y;
    }
  }
  state.__aimVisiblePath = shown;
  return shown;
}

function bendAimCurl(points, spin, minAmp) {
  const a = points[0];
  const b = points[points.length - 1];
  const span = (b.x - a.x) || 1;
  let peak = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const t = (points[i].x - a.x) / span;
    const chord = a.y + (b.y - a.y) * t;
    const dev = points[i].y - chord;
    if (Math.abs(dev) > Math.abs(peak)) peak = dev;
  }
  const sign = peak === 0 ? (spin < 0 ? 1 : -1) : (peak < 0 ? -1 : 1);
  const amp = Math.max(minAmp == null ? 0.62 : minAmp, Math.abs(peak));
  return points.map((p) => {
    const t = Math.max(0, Math.min(1, (p.x - a.x) / span));
    const y = a.y + (b.y - a.y) * t + sign * amp * Math.sin(Math.PI * t);
    return { x: p.x, y, speed: p.speed };
  });
}

/** Thrown-stone flight for the replay. The last point is the stone's rest. */
function replayThrownPath(state) {
  const stone = (state.stones || []).find((st) => st && st.id === 99 && st.alive !== false);
  let best = null;
  for (const flight of state.flights || []) {
    const pts = flight && flight.points;
    if (flight.team === 'hong' && pts && pts.length > (best ? best.length : 8)) best = pts;
  }
  if (!best && state.activeTrail && state.activeTrail.points) best = state.activeTrail.points;
  const pts = (best || []).filter((p) => p && p.x >= 29.4).map((p) => ({ x: p.x, y: p.y }));
  if (stone) {
    if (!pts.length || Math.hypot(pts[pts.length - 1].x - stone.x, pts[pts.length - 1].y - stone.y) > 0.004) {
      pts.push({ x: stone.x, y: stone.y });
    } else {
      pts[pts.length - 1] = { x: stone.x, y: stone.y };
    }
  }
  if (pts.length < 2) return pts;
  // The frost kinks where the lacquer braid actually curls the line,
  // and the last point stays on the rested stone.
  if (!state.__laneDelta) state.__laneDelta = laneCurlDelta(state);
  return bendPathByLanes(pts, state.__laneDelta);
}

/** Faint frost left by the previous stone (the guard), not the aim line. */
function previousStoneFrost(state) {
  const guard = (state.stones || []).find((st) => st && st.id === 6 && st.alive !== false);
  const endX = guard ? guard.x : 32.55;
  const endY = guard ? guard.y : 0.8;
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    pts.push({
      x: 30.2 + (endX - 30.2) * t,
      y: 0.22 + (endY - 0.22) * t + Math.sin(Math.PI * t) * 0.16,
    });
  }
  return pts;
}

function hudCacheKey(state) {
  // Stone positions stay out of the key while a rock is moving, or the
  // hammer value (a Monte Carlo of the whole end) would rerun every frame.
  let sig = `${state.phase}|${state.end}|${state.stonesThrown}|${state.hammer}|${state.thrower}|${state.hallId}|${state.shotName || ''}`;
  if (state.phase !== 'slide') {
    sig += `|${state.aimY}|${state.weight}|${state.spin}`;
    const stones = state.stones || [];
    for (let i = 0; i < stones.length; i++) {
      const s = stones[i];
      if (!s) continue;
      sig += `|${s.id}:${s.alive === false ? 0 : 1}:${Math.round((s.x || 0) * 20)},${Math.round((s.y || 0) * 20)}`;
    }
  }
  return sig;
}

function teamName(team) {
  if (team === 'hong') return 'Hồng';
  if (team === 'bach') return 'Bạch';
  return '';
}

/** Live split line. sweepDecisionLabel stays the WINS wording the playthrough asserts. */
function splitPhrase(state, outcome) {
  if (!outcome) return '';
  const projected = outcome.projectedScore || [0, 0];
  const score = `${projected[0]}-${projected[1]}`;
  if (!outcome.team) return `blank (${score})`;
  const verb = outcome.team === state.hammer ? 'scores' : 'steals';
  return `${teamName(outcome.team)} ${verb} ${outcome.points} (${score})`;
}

function endResultPhrase(state) {
  const alive = (state.stones || []).filter((stone) => stone && stone.alive !== false);
  let scored = null;
  try { scored = scoreEnd(alive); } catch (err) { scored = null; }
  if (!scored || !scored.team || !scored.points) return 'Blank end';
  const verb = scored.team === state.hammer ? 'scores' : 'steals';
  return `${teamName(scored.team)} ${verb} ${scored.points}`;
}

function refreshClubHud(state) {
  const widgets = window.__sonMaiWidgets;
  if (!widgets || !state) return;
  const key = hudCacheKey(state);
  if (state.__fix7bHudKey !== key) {
    state.__fix7bHudKey = key;
    try {
      state.hammerExpected = hammerExpectedValue(state, landingForecast);
    } catch (err) {
      state.hammerExpected = null;
    }
    try {
      state.endPlan = state.__aimPlanPinned || endPlanFromPlanner(state, khoi);
    } catch (err) {
      state.endPlan = null;
    }
  }
  widgets.scoreboard.update(state);
  const aiming = state.phase === 'aim' || state.shotName === 'aim';
  const detail = !!state.hudDetail;
  const split = state.sweepDecision;
  let card = '';
  if (state.shotName === 'cover' || (state.phase === 'slide' && state.shotName !== 'replay' && split && split.unsweptOutcome)) {
    if (split && split.unsweptOutcome && split.sweptOutcome) {
      card = `NO SWEEP: ${splitPhrase(state, split.unsweptOutcome)}\nSWEEP HARD: ${splitPhrase(state, split.sweptOutcome)} · LACQUER LANE`;
    }
  } else if (state.shotName === 'replay' || state.phase === 'replay') {
    const happened = endResultPhrase(state);
    const planName = state.callId === 'double' ? 'double take-out' : (state.callId || 'draw');
    const owner = teamName(state.thrower) || 'Hồng';
    card = `END ${state.end}: ${happened}\n${owner} plan: ${planName} → ${happened}`;
  } else if (aiming && state.endPlan && state.endPlan.text) {
    const owner = teamName(state.thrower) || 'Hồng';
    card = state.endPlan.text.replace(/^PLAN:/, `${owner} plan:`);
  } else if (state.shotName === 'cup' || state.phase === 'over' || state.phase === 'summary') {
    const totals = state.totals || {};
    const hong = Number.isFinite(totals.hong) ? totals.hong : 0;
    const bach = Number.isFinite(totals.bach) ? totals.bach : 0;
    const bachWon = bach > hong;
    const name = bachWon ? 'Bạch' : 'Hồng';
    const line = bachWon ? `${bach}-${hong}` : `${hong}-${bach}`;
    card = `Hội An Final · ${name} ${line}`;
  }
  state.decisionCard = card;
  const showMeter = aiming && (detail || !state.shotName || state.shotName === 'aim');
  const showCard = !!card;
  if (showMeter) widgets.weightMeter.update(state);
  const meterApi = widgets.weightMeter;
  state.weightZone = showMeter && meterApi ? {
    id: meterApi.zoneId || '',
    label: meterApi.labelText || '',
    markerPct: meterApi.markerPct,
  } : null;
  setWidgetHidden(widgets.weightMeter && widgets.weightMeter.element, !showMeter);
  if (showCard && widgets.planRibbon) {
    widgets.planRibbon.element.textContent = card;
    widgets.planRibbon.element.dataset.steps = card.split('\n').length;
  }
  setWidgetHidden(widgets.planRibbon && widgets.planRibbon.element, !showCard);
  refreshTacticalRail(state, widgets, showMeter);
  refreshLacquerTag(state);
  const rest = document.getElementById('rest-forecast');
  if (rest) {
    const label = !detail || state.phase === 'aim' || state.shotName
      ? '' : (state.restForecastLabel || '');
    rest.textContent = label;
    rest.hidden = !label;
  }
}

/** Broadcast strip for shots 1–3. Every figure is a live sim or planner read. */
function refreshTacticalRail(state, widgets, showMeter) {
  const rail = widgets && widgets.tacticalRail;
  if (!rail) return;
  const shot = state.shotName;
  const show = shot === 'cover' || shot === 'aim' || shot === 'replay';
  rail.setHidden(!show);
  if (!show) {
    state.tacticalRail = null;
    return;
  }
  const calls = shotCallPercents(state);
  const tele = broadcastTelemetry(state, state.sweepDecision);
  let buttonCm = tele.buttonCm;
  if (showMeter && widgets.weightMeter && Number.isFinite(widgets.weightMeter.stopCm)) {
    buttonCm = widgets.weightMeter.stopCm;
  }
  const odds = landingForecast.computeWinBlankSteal(state, 0);
  const hong = odds.hammer === 'hong' ? odds.winPct : odds.stealPct;
  const bach = odds.hammer === 'bach' ? odds.winPct : odds.stealPct;
  const winTeam = hong >= bach ? 'Hồng' : 'Bạch';
  const winPct = hong >= bach ? hong : bach;
  const read = khoiReadLine(state);
  const formatted = formatTacticalRail({
    calls: calls.calls,
    speed: tele.speed,
    hog: tele.hog,
    curlCm: tele.curlCm,
    sweepDeltaCm: tele.sweepDeltaCm,
    buttonCm,
    winPct,
    winTeam,
    read,
  });
  const model = {
    calls: calls.calls,
    selected: calls.selected,
    winPct,
    winTeam,
    read,
    text: formatted.text,
    bits: formatted,
    sources: {
      calls: 'shotCallPercents',
      speed: 'broadcastTelemetry/releaseVelocity',
      hog: 'measureIceTelemetry',
      curlCm: 'measureIceTelemetry',
      sweepDeltaCm: 'computeSweepDecisionSplit',
      buttonCm: showMeter ? 'sampleRest' : 'computeSweepDecisionSplit',
      winPct: 'computeWinBlankSteal',
      read: 'analyzePlayerHabits',
    },
    numbers: {
      speed: Math.round(tele.speed * 100) / 100,
      hog: Math.round(tele.hog * 100) / 100,
      curlCm: tele.curlCm,
      sweepDeltaCm: tele.sweepDeltaCm,
      buttonCm,
      winPct,
      calls: calls.calls.map((c) => ({ id: c.id, pct: c.pct })),
    },
  };
  rail.update(model);
  state.tacticalRail = model;
}

/** Live "LACQUER LANE ±Ncm curl" for shots 1–3. The number is laneCurlDelta. */
function refreshLacquerTag(state) {
  const shot = state.shotName;
  const show = shot === 'cover' || shot === 'aim' || shot === 'replay';
  const el = typeof document !== 'undefined' && document.getElementById
    ? document.getElementById('lacquer-lane-tag') : null;
  if (!show) {
    state.lacquerTag = '';
    state.lacquerCross = null;
    state.lacquerTagRect = null;
    if (el) el.hidden = true;
    return;
  }
  const delta = state.__laneDelta || laneCurlDelta(state);
  state.__laneDelta = delta;
  state.lacquerTag = delta.text || '';
  state.lacquerCross = delta.cross || null;
  if (el) {
    el.textContent = state.lacquerTag;
    el.dataset.text = state.lacquerTag;
    el.hidden = !state.lacquerTag;
  }
}

/** Park the tag beside the knot, clear of the board, the House Cam and the rail. */
function placeLacquerTag(state, camera) {
  const el = typeof document !== 'undefined' && document.getElementById
    ? document.getElementById('lacquer-lane-tag') : null;
  const text = state.lacquerTag || '';
  if (!text || !state.lacquerCross || !camera) {
    state.lacquerTagRect = null;
    if (el) el.hidden = true;
    return;
  }
  const pt = projectToScreen(camera, state.lacquerCross.x, 0.04, state.lacquerCross.y);
  const w = Math.min(268, 16 + text.length * 9);
  const h = 26;
  let x = Math.round((pt.x || 0) - w * 0.35);
  let y = Math.round((pt.y || 0) - h - 14);
  if (y < 100) y = Math.round((pt.y || 0) + 18);
  if (y > 612) y = 612;
  if (x < 8) x = 8;
  if (x + w > 1008) x = 1008 - w;
  state.lacquerTagRect = { name: 'lacquer-tag', x, y, w, h, opaque: 1 };
  if (el) {
    el.hidden = false;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.textContent = text;
  }
}

function setWidgetHidden(el, hidden) {
  if (!el) return;
  el.hidden = hidden;
  if (el.parentElement && el.parentElement.id !== 'stage') el.parentElement.hidden = hidden;
}


export { renderFrame3D, coverCameraRig, projectToScreen };

function projectBox(camera, box) {
  if (!box || !box.min || !box.max) return null;
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const x of [box.min[0], box.max[0]]) {
    for (const y of [box.min[1], box.max[1]]) {
      for (const z of [box.min[2], box.max[2]]) {
        const pt = projectToScreen(camera, x, y, z);
        if (pt.behind) return null;
        x0 = Math.min(x0, pt.x); x1 = Math.max(x1, pt.x);
        y0 = Math.min(y0, pt.y); y1 = Math.max(y1, pt.y);
      }
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Project world points [[x,y,z],...] to screen points (spec sec9 sidecars). */
function projectPolygon(camera, points) {
  return points.map(([x, y, z]) => projectToScreen(camera, x, y, z));
}

/** Screen bbox of projected points; behind-camera points are excluded. */
function bboxOfPoints(points) {
  const front = points.filter((pt) => pt && !pt.behind);
  if (!front.length) return null;
  const xs = front.map((pt) => pt.x);
  const ys = front.map((pt) => pt.y);
  const x0 = Math.min(...xs); const y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

/** Decimate a sheet-space polyline [{x,y}] to <=max screen points, ends kept. */
function projectPath(camera, points, max = 161) {
  if (!points || !points.length) return [];
  const step = Math.max(1, Math.ceil((points.length - 1) / (max - 1)));
  const picked = [];
  for (let i = 0; i < points.length; i += step) picked.push(points[i]);
  if (picked[picked.length - 1] !== points[points.length - 1]) picked.push(points[points.length - 1]);
  return picked.map((pt) => projectToScreen(camera, pt.x, 0.02, pt.y));
}


/** Sutherland-Hodgman clip of a projected polygon to the 1280x800 frame,
 * so near-camera corners (cover ice projects to x=-12814) record the
 * visible polygon/bbox instead of a five-figure screen box. */
function clipToFrame(points) {
  const edges = [
    { inside: (pt) => pt.x >= 0, cross: (a, b) => lerpAt(a, b, (0 - a.x) / (b.x - a.x)) },
    { inside: (pt) => pt.x <= FRAME_W, cross: (a, b) => lerpAt(a, b, (FRAME_W - a.x) / (b.x - a.x)) },
    { inside: (pt) => pt.y >= 0, cross: (a, b) => lerpAt(a, b, (0 - a.y) / (b.y - a.y)) },
    { inside: (pt) => pt.y <= FRAME_H, cross: (a, b) => lerpAt(a, b, (FRAME_H - a.y) / (b.y - a.y)) },
  ];
  let poly = points.filter((pt) => pt && !pt.behind).map((pt) => ({ x: pt.x, y: pt.y, behind: false }));
  for (const edge of edges) {
    const next = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i];
      const prev = poly[(i + poly.length - 1) % poly.length];
      if (edge.inside(cur)) {
        if (!edge.inside(prev)) next.push(edge.cross(prev, cur));
        next.push(cur);
      } else if (edge.inside(prev)) {
        next.push(edge.cross(prev, cur));
      }
    }
    poly = next;
    if (!poly.length) break;
  }
  return poly;
}

function lerpAt(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, behind: false };
}

/** Ice + far-house projected geometry for the layout sidecar (spec sec9).
 * Ice plane matches sheet-3d (x -2..42, z +-2.5); house is the 12-ft ring
 * around the button (SHEET.teeX, SHEET.houseR). */
function layoutSheet(camera) {
  // Sample the ice perimeter densely: low/behind cameras (cup hero,
  // aim behind-thrower) put some corners behind the camera, and a
  // 4-corner clip then collapses. Dense samples keep the visible
  // polygon honest for every rig (FIX2 A).
  const iceEdge = [];
  for (let i = 0; i <= 44; i++) iceEdge.push([-2 + i, 0, -2.5]);
  for (let i = 1; i <= 5; i++) iceEdge.push([42, 0, -2.5 + i]);
  for (let i = 1; i <= 44; i++) iceEdge.push([42 - i, 0, 2.5]);
  for (let i = 1; i < 5; i++) iceEdge.push([-2, 0, 2.5 - i]);
  const icePolygon = clipToFrame(projectPolygon(camera, iceEdge));
  const housePolygon = clipToFrame(projectPolygon(camera, Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return [SHEET.teeX + SHEET.houseR * Math.cos(a), 0.006, SHEET.houseR * Math.sin(a)];
  })));
  return {
    ice: { polygon: icePolygon, bbox: bboxOfPoints(icePolygon) },
    house: {
      centre: projectToScreen(camera, SHEET.teeX, 0.006, 0),
      radiusM: SHEET.houseR,
      ringsM: [SHEET.houseR, SHEET.ring8, SHEET.ring4, SHEET.buttonR],
      polygon: housePolygon,
      bbox: bboxOfPoints(housePolygon),
    },
  };
}

function layoutPeople(camera, people) {
  return people.map((person) => {
    const parts = {};
    for (const [name, box] of Object.entries(person.parts || {})) {
      parts[name] = projectBox(camera, box);
    }
    const rawBbox = projectBox(camera, person.bboxWorld) || parts.torso;
    // Aim thrower sits behind the M1 cover camera (aim rig lands in M3):
    // flag wholly off-frame figures instead of recording wrapped projections.
    const offFrame = !rawBbox || rawBbox.x + rawBbox.w < 0 || rawBbox.x > FRAME_W
      || rawBbox.y + rawBbox.h < 0 || rawBbox.y > FRAME_H;
    const bbox = offFrame ? null : rawBbox;
    return {
      role: person.role, team: person.team, pose: person.pose,
      x: person.x, z: person.z, yaw: person.yaw,
      heightM: person.heightM, shoulderM: person.shoulderM,
      headDiameterM: person.headDiameterM,
      shoulderHeadRatio: person.shoulderM / person.headDiameterM,
      screenHeightPx: bbox ? bbox.h : 0,
      jacketPattern: person.jacketPattern || null,
      jacketAccent: person.jacketAccent || null,
      broomHeadId: person.broomHeadId || null,
      offFrame, bbox, parts: offFrame ? {} : parts,
    };
  });
}

/** Drawn lanes are the lanes the sim rides, so the kink sits on the braid. */
function stagedLanes(s) {
  const inlayTiles = inlayTilesForState(s);
  return { lanes: s.lanes || [], knots: s.knots || [], inlayTiles };
}
function pathData(s) {
  // FIX7 PART3 replay: the actual gold swept path and the dashed
  // slate IF UNSWEPT path with its ghost stone at the unswept rest,
  // from the pre-shot split the staging computed (never recomputed
  // on the final house, which would price a different shot).
  if (s.shotName === 'replay' || s.phase === 'replay') {
    const split = s.sweepDecision;
    if (split && split.sweptPoints && split.unsweptPoints) {
      return { sweptPoints: split.sweptPoints,
        unsweptPoints: split.unsweptPoints, brushPoints: [],
        forecast: null, labelPaths: false, replay: true,
        ghostStone: split.unsweptOutcome ? split.unsweptOutcome.rest : null,
        time: 1.7 };
    }
    return { sweptPoints: [], unsweptPoints: [], brushPoints: [],
      forecast: null, labelPaths: false };
  }
  const trail = (s.activeTrail && s.activeTrail.points) || [];
  let swept = trail.slice();
  let unswept = [];
  if (s.shotName === 'aim' || (!s.shotName && s.phase === 'aim')) {
    // FIX2 A/F1 aim: SWEPT solid gold (sweeping this draw carries it through
    // the house) vs UNSWEPT dashed white (dies on the tee), clearly
    // diverging; the single gradient forecast cone + oval landing zone
    // is built by shot staging, so the old dotted Monte Carlo fan is off.
    // FIX6 PART2: real NO SWEEP vs SWEEP HARD rollouts (stepWorld clones).
    try {
      const split = computeSweepDecisionSplit(s, {
        aimY: s.aimY == null ? -1.3 : s.aimY,
        weight: s.weight == null ? 0.39 : s.weight,
        spin: s.spin == null ? 1 : s.spin });
      s.sweepDecision = split;
      unswept = split.unsweptPoints; swept = split.sweptPoints;
    } catch (e) { unswept = []; swept = []; }
  } else if (s.shotName === 'cover' || s.delivery) {
    // FIX6 PART2: split from the moving stone (or cover aim defaults).
    try {
      const split = computeSweepDecisionSplit(s, (s.delivery && s.delivery.moving) ? null : {
        aimY: s.aimY == null ? 1.1 : s.aimY,
        weight: s.weight == null ? 0.27 : s.weight,
        spin: s.spin == null ? -1 : s.spin });
      s.sweepDecision = split;
      unswept = split.unsweptPoints;
      // Cover: two decision trajectories from the moving stone.
      // The sim paths are nearly collinear (the save is carry, not
      // a big lateral curl), so a mid-path fan — zero at the stone
      // and zero at each real rest — lets both lines read. The
      // traveled frost stays on activeTrail, not on these futures.
      if (s.shotName === 'cover') {
        swept = fanApart(split.sweptPoints, 1);
        unswept = fanApart(split.unsweptPoints, -1);
      } else {
        const lastX = swept.length ? swept[swept.length - 1].x : 0;
        swept = swept.concat(split.sweptPoints.filter((pt) => pt.x > lastX));
      }
    } catch (e) { /* trail only */ }
  }
  const brush = s.shotName === 'cover' || trail.length <= 4 ? [] : [
    trail.filter((_, i) => i % 3 === 0).map((pt) => ({ x: pt.x + 0.35, y: pt.y + 0.18 })),
    trail.filter((_, i) => i % 3 === 0).map((pt) => ({ x: pt.x + 0.35, y: pt.y - 0.18 })),
  ];
  const coverGhost = s.shotName === 'cover' && s.sweepDecision && s.sweepDecision.unsweptOutcome
    ? s.sweepDecision.unsweptOutcome.rest : null;
  return { sweptPoints: swept, unsweptPoints: unswept, brushPoints: brush,
    forecast: null, // cone in shot-staging; no scattered-dot fan (FIX2 A)
    // FIX7 PART1: no SWEPT/UNSWEPT label boxes on the ice; the
    // legend lives inside the bottom-left decision card.
    labelPaths: false,
    ghostStone: coverGhost,
    time: s.shotName ? 1.7 : (Number.isFinite(s.clock) ? s.clock : 0) };
}

/** Display split for two nearly collinear sim paths. Weight is 0 at both ends, so the stone and each rest stay on the sim. */
function fanApart(points, sign) {
  if (!points || points.length < 3) return points ? points.slice() : [];
  const peak = 0.22;
  return points.map((p, i) => {
    const t = i / (points.length - 1);
    const w = Math.sin(Math.PI * t);
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    return {
      x: p.x + (-ty) * peak * w * sign,
      y: p.y + tx * peak * w * sign,
    };
  });
}
/**
 * Honest frame-area fractions (3D FIX1 B2/D + FIX3 item 1), ray-sampled
 * over the whole 1280x800 frame:
 * - ice: ray hits the ice plane within X -2..42, Z -2.5..2.5, excluding
 *   samples inside UI rectangles (lacquer border, walkway, stands and
 *   second sheet never count as ice).
 * - stands: ray passes over the far board into the stands/backdrop zone
 *   (ice-plane hit at Z < -2.5, or ray never descends). On the cover
 *   this is the crowd/stands strip area; FIX3 gate: <= 0.22 while
 *   ice >= 0.55. UI is not excluded here: the strip is backdrop
 *   whether or not a chip sits on it.
 */
function frameAreaFractions(camera, uiRects) {
  camera.updateMatrixWorld(true);
  const e = camera.matrixWorld.elements;
  const right = [e[0], e[1], e[2]];
  const up = [e[4], e[5], e[6]];
  const fwd = [-e[8], -e[9], -e[10]];
  const pos = camera.position;
  const tanHalf = Math.tan(((camera.fov || 44) * Math.PI) / 360);
  const aspect = FRAME_W / FRAME_H;
  const NX = 160;
  const NY = 100;
  let hit = 0;
  let stands = 0;
  for (let iy = 0; iy < NY; iy++) {
    const py = ((iy + 0.5) / NY) * FRAME_H;
    const ndcy = 1 - 2 * ((iy + 0.5) / NY);
    for (let ix = 0; ix < NX; ix++) {
      const px = ((ix + 0.5) / NX) * FRAME_W;
      const inUi = uiRects.some((r) => r && px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);
      const ndcx = 2 * ((ix + 0.5) / NX) - 1;
      const dx = fwd[0] + right[0] * ndcx * tanHalf * aspect + up[0] * ndcy * tanHalf;
      const dy = fwd[1] + right[1] * ndcx * tanHalf * aspect + up[1] * ndcy * tanHalf;
      const dz = fwd[2] + right[2] * ndcx * tanHalf * aspect + up[2] * ndcy * tanHalf;
      if (dy >= -1e-9) { stands++; continue; }
      const t = -pos.y / dy;
      const x = pos.x + t * dx;
      const z = pos.z + t * dz;
      if (z < -2.5) stands++;
      else if (!inUi && x >= -2 && x <= 42 && z <= 2.5) hit++;
    }
  }
  return { ice: hit / (NX * NY), stands: stands / (NX * NY) };
}

function clampAimY(v) { return Math.max(-1.55, Math.min(1.55, v)); }

/** Render one 3D frame: arena, stones synced from state, scoreboard overlay, layout record. */
/** F3 world dressing: frost sparkle on humid Huế ice, glossy sheen
 * streaks on cold fast Đà Lạt ice (lighter on warm Hội An). Built from
 * the same ice report the physics prices; deterministic per hall/end. */
function buildIceWeather3D(report, seed) {
  const group = new THREE.Group();
  group.name = `ice-weather-${report.hallId}`;
  let sparkles = 0;
  let sheenStreaks = 0;
  if (report.frost >= 0.5) {
    const pts = frostSparklePoints((seed || 1) * 31 + report.end, 260);
    // Instanced discs, not Points: point sprites rasterise
    // nondeterministically under SwiftShader and break capture hashes.
    const sparkle = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 6),
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF', depthWrite: false,
      }),
      pts.length,
    );
    const m4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    pts.forEach((pt, i) => {
      m4.compose(
        new THREE.Vector3(pt.x, 0.035, pt.y), quat,
        new THREE.Vector3(pt.r * 1.6, pt.r * 1.6, 1),
      );
      sparkle.setMatrixAt(i, m4);
    });
    sparkle.instanceMatrix.needsUpdate = true;
    sparkle.name = 'ice-frost-sparkle';
    sparkle.renderOrder = 4;
    group.add(sparkle);
    sparkles = pts.length;
  }
  if (report.gloss >= 0.5) {
    const streaks = report.gloss >= 0.8 ? 6 : 3;
    for (let i = 0; i < streaks; i++) {
      const len = 13 + (i % 3) * 5;
      const streak = new THREE.Mesh(
        new THREE.PlaneGeometry(len, 0.34 + (i % 2) * 0.22),
        new THREE.MeshBasicMaterial({
          color: '#DFF6FF', transparent: true,
          opacity: report.gloss >= 0.8 ? 0.035 : 0.02,
          depthWrite: false, blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      );
      streak.rotation.x = -Math.PI / 2;
      streak.rotation.z = -0.16 + i * 0.05;
      streak.position.set(13 + i * 4.4, 0.032, -1.25 + (i % 4) * 0.8);
      streak.name = 'ice-gloss-sheen';
      streak.renderOrder = 3;
      group.add(streak);
      sheenStreaks += 1;
    }
  }
  return { group, info: { hallId: report.hallId, gloss: report.gloss, frost: report.frost, sparkles, sheenStreaks } };
}

function renderFrame3D(canvas, hudCanvas, state) {
  if (!canvas) throw new Error('renderFrame3D: canvas is required');
  const s = state || {};
  const ctx = contexts.get(canvas) || initContext(canvas);
  const { renderer, scene, stonesGroup, peopleGroup, lanesGroup, pathsGroup } = ctx;
  // Aim screenshot uses the close house rig ('aim'); live aiming (cameraId
  // 'aim' with no shot staging) keeps the interactive hack rig ('aim-live').
  // FIX2 F5: live multicam replay drives the rig from the camera
  // state machine (CAM 1 broadcast / CAM 2 house top-down / CAM 3
  // stone-follow); the staged replay shot is frozen on CAM 2.
  const multicamRig = s.phase === 'replay' && s.replayMulticam
    ? s.replayMulticam.rig : null;
  const followStone = s.delivery || s.replayFollowStone || null;
  let rig;
  let overheadMeasure = null;
  let shotId = 'overhead';
  if (wantsOverhead(s) && ctx.overhead && !multicamRig) {
    const mode = overheadMode(s);
    overheadMeasure = frameOverhead(ctx.overhead, mode);
    rig = overheadAsRig(ctx.overhead, mode, s.shotName || '');
    shotId = rig.name;
  } else {
    shotId = s.shotName
      ? ({ cover: 'broadcast', aim: 'aim', replay: 'replay', cup: 'cup' }[s.shotName] || s.cameraId || 'broadcast')
      : (multicamRig || (s.cameraId === 'aim' ? 'aim-live' : (s.cameraId || 'broadcast')));
    if (!ctx.rigs[shotId]) ctx.rigs[shotId] = cameraRigFor(shotId, { stone: followStone });
    rig = ctx.rigs[shotId];
    if (rig.update && followStone) rig.update(followStone);
  }
  if (rig.camera && rig.camera.layers) rig.camera.layers.enable(1);
  ctx.rig = rig;
  if (s.shotName === 'aim' && rig.camera) stageAimRelease(s, rig.camera);

  const stones = Array.isArray(s.stones) ? s.stones : [];
  // FIX4 items 3/5c: numbered badges on the counting stones.
  // Cover/replay: closest three stones in the house numbered 1/2/3.
  // Cup hides the badges: the winners stand in front of the house and
  // a depth-test-off sprite would float across their bodies.
  const rankCount = s.shotName === 'cup' ? 0 : 3;
  const countingRanks = new Map(stones
    .filter((st) => st && st.alive !== false
      && Math.hypot(st.x - SHEET.teeX, st.y) <= SHEET.houseR)
    .sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y)
      - Math.hypot(b.x - SHEET.teeX, b.y))
    .slice(0, rankCount)
    .map((st, i) => [st.id, i + 1]));
  // Keep the stone mesh pool across frames (FIX2 F2): without it every
  // frame minted fresh meshes and a stale ability aura could never
  // switch off. syncStoneMeshes returns the pool map to hand back.
  ctx.stonePool = syncStoneMeshes(stonesGroup, stones, ctx.stonePool || undefined, cosmeticsForState(s), countingRanks);
  applyReadableStones(ctx.stonePool, stones);
  if (s.shotName === 'replay' && ctx.stonePool) {
    ctx.stonePool.forEach((mesh) => {
      const badge = mesh.userData && mesh.userData.rankBadge;
      if (badge && badge.visible) badge.scale.set(0.46, 0.46, 1);
    });
  }

  const staged = stagedLanes(s);
  updateLacquerLanes3D(lanesGroup, staged, 0.6);
  updateIceWearOverlay(ctx.iceWearGroup, s); // FIX6 PART3 wear sheen
  const paths = pathData(s);
  // The frost ribbon is the visible ice streak. The old gold ribbons
  // stay in the scene graph only when the new trail was not installed.
  if (ctx.frostTrail) {
    if (s.shotName === 'cover') {
      const traveled = (s.activeTrail && s.activeTrail.points) || [];
      if (traveled.length >= 2) ctx.frostTrail.load(traveled, []);
      else ctx.frostTrail.clear();
      attachMotionStreak(THREE, ctx.frostTrail.group, traveled);
      pathsGroup.visible = true;
      updateSweptVsUnsweptPaths3D(pathsGroup, paths, {
        swept: { y: 0.021 },
        unswept: { y: 0.02 },
      });
    } else if (s.shotName === 'replay') {
      pathsGroup.visible = false;
      const traveled = replayThrownPath(s);
      if (traveled.length >= 2) ctx.frostTrail.load(traveled, [], { opacity: 0.72 });
      else ctx.frostTrail.clear();
    } else if (s.shotName === 'aim') {
      pathsGroup.visible = false;
      ctx.frostTrail.load(previousStoneFrost(s), [], { opacity: 0.38 });
    } else if (s.shotName === 'cup') {
      pathsGroup.visible = false;
      const prev = (s.activeTrail && s.activeTrail.points)
        || (s.replay && s.replay.trail && s.replay.trail.points) || [];
      if (prev.length >= 2) ctx.frostTrail.load(prev, []);
    } else {
      pathsGroup.visible = false;
    }
  } else {
    pathsGroup.visible = true;
    updateSweptVsUnsweptPaths3D(pathsGroup, paths, {});
  }
  const aiming = s.phase === 'aim' || s.shotName === 'aim';
  if (ctx.aimDots) {
    if (aiming) {
      const dotKey = `${s.hallId}|${s.end}|${s.stonesThrown}|${s.aimY}|${s.weight}|${s.spin}`;
      if (ctx.aimDotKey !== dotKey) {
        ctx.aimDotKey = dotKey;
        const predicted = s.__aimVisiblePath || predictShotTrajectory({
          x: SHEET.hackX, y: 0,
          aimY: s.aimY == null ? 0 : s.aimY,
          weight: s.weight == null ? 0.39 : s.weight,
          spin: s.spin == null ? 1 : s.spin,
          sweep: 0,
          hallId: s.hallId, end: s.end, stonesThrown: s.stonesThrown,
          seed: s.seed, lanes: s.lanes, iceWear: s.iceWear,
        }) || [];
        syncAimDots(ctx.aimDots, predicted);
      }
    } else if (ctx.aimDotKey) {
      ctx.aimDotKey = '';
      syncAimDots(ctx.aimDots, []);
    }
  }
  // The DOM weight meter replaces the glowing ice bands.
  const bandsInfo = window.__sonMaiWidgets
    ? { visible: false, bands: [], zone: null }
    : updateWeightZoneBands3D(ctx.bandsGroup, s);
  if (window.__sonMaiWidgets && ctx.bandsGroup) ctx.bandsGroup.visible = false;
  // Winners wear the team that won the final. That is state.thrower,
  // the side that held the hammer and scored the last end.
  const people = syncCurlers3D(peopleGroup, s) || [];

  // Frozen shot staging (M5): replay flakes/ghosts/streak, cup trophy/
  // fireworks/plates, aim forecast. Rebuilt only when the shot changes.
  const stagingKey = s.shotName || 'play';
  if (ctx.stagingKey !== stagingKey) {
    if (ctx.stagingGroup) scene.remove(ctx.stagingGroup);
    const staging = buildShotStaging3D(s);
    ctx.stagingGroup = staging.group;
    ctx.stagingInfo = staging.info;
    scene.add(ctx.stagingGroup);
    ctx.stagingKey = stagingKey;
  }

  // Hall + arena detail before the first render (was after, forcing a
  // second render). Jumbotron score comes from this same state.
  const hallId = ({ cover: 'da-lat', aim: 'ha-noi', replay: 'hue', cup: 'hoi-an' }[s.shotName]) || s.hallId || 'da-lat';
  const jumboScore = {
    hong: s.totals && Number.isFinite(s.totals.hong) ? s.totals.hong : null,
    bach: s.totals && Number.isFinite(s.totals.bach) ? s.totals.bach : null,
    end: Number.isFinite(s.end) ? s.end : null,
    thrower: s.thrower || null,
  };
  const hallKey = hallId + '|' + JSON.stringify(jumboScore);
  if (ctx.hallKey !== hallKey) {
    if (ctx.hallGroup) ctx.scene.remove(ctx.hallGroup);
    ctx.hallGroup = buildHallAtmosphere(hallId, jumboScore);
    ctx.scene.add(ctx.hallGroup);
    applyHallAtmosphere(ctx.scene, ctx.lights, hallId);
    ctx.hallId = hallId;
    ctx.hallKey = hallKey;
  }
  // Deterministic capture clock for staged shots; live play uses the
  // match clock. Celebrate (confetti) only on the cup shot.
  const bobT = s.shotName ? 1.7
    : (Number.isFinite(s.clock) ? s.clock : performance.now() / 1000);
  // FIX2 B: LED board scroll (deterministic on the frozen clock) and
  // per-hall ice tint.
  if (ctx.hallGroup && ctx.hallGroup.userData.ledTextures) {
    for (const tex of ctx.hallGroup.userData.ledTextures) {
      tex.offset.x = -((bobT * 0.035) % 1);
    }
  }
  const iceTint = (HALL_ATMOSPHERES[hallId] || {}).iceTint;
  if (iceTint && ctx.arena) {
    for (const name of ['ice', 'second-ice']) {
      const mesh = ctx.arena.getObjectByName(name);
      if (mesh && mesh.material && mesh.material.color) mesh.material.color.set(iceTint);
    }
  }
  // F3: ice weather in the world + matching ice roughness (glossy cold
  // Đà Lạt vs matte frosted Huế). Report hall is the physics hall for
  // staged shots (cover Đà Lạt) and the live hall otherwise; the art
  // hall drives it on aim/replay so frost shows on the Huế replay.
  const weatherHall = s.shotName === 'replay' ? 'hue'
    : s.shotName === 'aim' ? 'ha-noi'
      : s.shotName === 'cover' ? 'da-lat'
        : (s.hallId || hallId);
  const weatherReport = iceReportFor(weatherHall, s.end || 1, s.stonesThrown || 0);
  const weatherKey = `${weatherHall}|${weatherReport.end}`;
  if (ctx.iceWeatherKey !== weatherKey) {
    if (ctx.iceWeatherGroup) ctx.scene.remove(ctx.iceWeatherGroup);
    const built = buildIceWeather3D(weatherReport, s.seed || 1);
    ctx.iceWeatherGroup = built.group;
    ctx.iceWeatherInfo = built.info;
    ctx.scene.add(ctx.iceWeatherGroup);
    ctx.iceWeatherKey = weatherKey;
  }
  if (ctx.arena) {
    const iceMesh = ctx.arena.getObjectByName('ice');
    if (iceMesh && iceMesh.material) {
      iceMesh.material.roughness = weatherReport.gloss >= 0.8 ? 0.1
        : weatherReport.frost >= 0.5 ? 0.42 : 0.22;
    }
  }
  // FIX2 A: near-walkway Tet pots / bench coaches sit in the aim and
  // cup foregrounds covering thrower/trophy; hall Tet decor replaces
  // them on those shots. FIX3 item 7: the pink peach-blossom pots also
  // land as a stray balloon cluster at the replay bottom-right, so
  // replay hides the flower pots and the hall peach trees too (proper
  // decor stays on cover/cup, outside the sheet). Restored otherwise.
  if (ctx.arena) {
    const foregroundClear = s.shotName === 'aim' || s.shotName === 'cup'
      || s.shotName === 'replay';
    const flowers = ctx.arena.getObjectByName('tet-flowers');
    if (flowers) flowers.visible = !foregroundClear;
    const bench = ctx.arena.getObjectByName('team-bench');
    if (bench) bench.visible = s.shotName !== 'cup';
    // FIX4 item 3b: tight cup hero frame - no far second sheet and
    // no broadcast camera rig in frame; restored on every other shot.
    const secondSheet = ctx.arena.getObjectByName('second-sheet');
    if (secondSheet) secondSheet.visible = s.shotName !== 'cup';
    const camOperator = ctx.arena.getObjectByName('broadcast-camera-operator');
    if (camOperator) camOperator.visible = s.shotName !== 'cup';
    // Crowd/stands become a soft background strip on cup: pushed
    // back, lowered and compressed so the band is <= 25% of frame
    // height behind the winners (projected in layout.cupMetrics).
    const stands = ctx.arena.getObjectByName('stands');
    if (stands) {
      // Scale about the house-end pivot (36, -4), not the origin:
      // world = (0.75x + 9, 0.75y - 0.3, 0.75z - 3.2) on cup.
      const cupStrip = s.shotName === 'cup';
      stands.position.set(cupStrip ? 9 : 0, cupStrip ? -0.3 : 0, cupStrip ? -3.2 : 0);
      stands.scale.setScalar(cupStrip ? 0.75 : 1);
    }
  }
  if (ctx.hallGroup) {
    const cupShot = s.shotName === 'cup';
    const crowdFaces = ctx.hallGroup.getObjectByName('crowd-faces');
    if (crowdFaces) {
      crowdFaces.position.set(cupShot ? 9 : 0, cupShot ? -0.3 : 0, cupShot ? -3.2 : 0);
      crowdFaces.scale.setScalar(cupShot ? 0.75 : 1);
    }
    for (const name of ['cameras-photographers', 'foreground-depth']) {
      const obj = ctx.hallGroup.getObjectByName(name);
      if (obj) obj.visible = !cupShot;
    }
  }
  if (ctx.hallGroup) {
    const hidePeach = s.shotName === 'replay';
    ctx.hallGroup.traverse((obj) => {
      if (obj.name === 'peach-blossom-tree') obj.visible = !hidePeach;
    });
  }
  updateArenaSheet(ctx.arena, bobT);
  // FIX2 F4: momentum crowd reaction (standing wave/flags/phones)
  // from the same needle the cover bar draws.
  const crowdReaction = crowdReactionFor(s, bobT);
  if (ctx.hallGroup) {
    updateArenaDetail(ctx.hallGroup, bobT, {
      celebrate: s.shotName === 'cup' && !!s.hudDetail, crowd: crowdReaction,
    });
  }
  const crowdDrawn = (ctx.hallGroup && ctx.hallGroup.userData.crowdReaction) || crowdReaction;

  let pip = null;
  // FIX2 A: House Cam top-right on cover/aim/replay; the aim thrower
  // inset is removed (the thrower is big in the main behind-hack view).
  const showPip = (s.shotName === 'cover' || s.shotName === 'aim'
    || s.shotName === 'replay' || s.shotName === 'cup' || !s.shotName)
    && !(s.hudDetail && s.shopOpen)
    && (s.phase !== 'over' || s.shotName === 'cup');
  const showThrowerPip = false;
  const renderPips = () => {
    if (showPip) {
      if (!ctx.rigs.house) ctx.rigs.house = cameraRigFor('house');
      if (ctx.rigs.house.camera && ctx.rigs.house.camera.layers) {
        ctx.rigs.house.camera.layers.disable(1);
      }
      const r = HOUSE_PIP_RECT;
      renderer.setScissorTest(true);
      renderer.setScissor(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.setViewport(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.render(scene, ctx.rigs.house.camera);
    }
    if (showThrowerPip) {
      if (!ctx.rigs.thrower) ctx.rigs.thrower = cameraRigFor('thrower');
      const r = THROWER_PIP_RECT;
      renderer.setScissorTest(true);
      renderer.setScissor(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.setViewport(r.x, FRAME_H - r.y - r.h, r.w, r.h);
      renderer.render(scene, ctx.rigs.thrower.camera);
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, FRAME_W, FRAME_H);
  };
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, FRAME_W, FRAME_H);
  renderer.render(scene, rig.camera);
  renderPips();
  const hudCtx = hudCanvas && hudCanvas.getContext ? hudCanvas.getContext('2d') : null;
  if (hudCtx) hudCtx.clearRect(0, 0, FRAME_W, FRAME_H);
  const sheet = layoutSheet(rig.camera);
  const peopleLayout = layoutPeople(rig.camera, people);
  const knots = knotWorldPositions(staged);
  const stoneR0 = SHEET.stoneR * SHEET.stoneScale;
  const stoneLayout = stones.map((stone) => ({
    id: stone.id, team: stone.team, x: stone.x, y: stone.y,
    rank: countingRanks.get(stone.id) || null,
    screen: projectToScreen(rig.camera, stone.x, 0.06, stone.y),
    bbox: projectBox(rig.camera, {
      min: [stone.x - stoneR0, 0, stone.y - stoneR0],
      max: [stone.x + stoneR0, 0.115, stone.y + stoneR0],
    }),
    // FIX2 F2: armed/active ability on this stone, as drawn (aura).
    ...(stone.ability ? {
      ability: {
        id: (stone.ability && typeof stone.ability === 'object')
          ? (stone.ability.id || stone.ability.skipId || null) : stone.ability,
        color: abilityColorOf(stone.ability, stone.team),
      },
    } : {}),
  }));
  // Ability aura screen boxes (ring radius stoneR + 0.19 m halo), so
  // shots-check can gate that the armed stone really glows in frame.
  const abilityAuras = stoneLayout.filter((st) => st.ability).map((st) => ({
    name: 'ability-aura',
    kind: 'ability-aura',
    stoneId: st.id,
    team: st.team,
    abilityId: st.ability.id,
    color: st.ability.color,
    screen: st.screen,
    bbox: projectBox(rig.camera, {
      min: [st.x - stoneR0 - 0.19, 0, st.y - stoneR0 - 0.19],
      max: [st.x + stoneR0 + 0.19, 0.17, st.y + stoneR0 + 0.19],
    }),
  }));
  // UI must not cover house ring, stones in/near the house, the moving
  // stone, the knot or people: HUD legend/bubble/tags place around these.
  const avoidRects = [sheet.house.bbox]
    .concat(stoneLayout.filter((st) => st.bbox
      && (Math.hypot(st.x - SHEET.teeX, st.y) <= SHEET.houseR + stoneR0
        || (s.delivery && st.id === s.delivery.id))).map((st) => st.bbox))
    .concat(knots.map((k) => projectBox(rig.camera,
      { min: [k.x - 0.55, 0, k.z - 0.55], max: [k.x + 0.55, 0.02, k.z + 0.55] })))
    .concat(peopleLayout.filter((person) => !person.offFrame && person.bbox)
      .map((person) => person.bbox))
    .filter(Boolean);
  // FIX5 item 8: max 3 signature callouts with leader lines to the
  // actual patches. Numbers are the real physics multipliers:
  // lane drag 1-0.12*strength (fresh strength 1 -> 0.88, +12% glide,
  // physics-sim laneBiasCached), pearl drag 0.92 (+8% glide),
  // eggshell curl 1.25 (lacquer-inlay-ice inlayBiasAt).
  const coverTags = []; // FIX6 PART6: no floating brown callout boxes on the ice
  // FIX5 item 5: sweep call anchor = moving stone screen point;
  // shine streaks sit under the sweepers' brooms (bbox feet).
  const sweepAnchor = s.delivery
    ? projectToScreen(rig.camera, s.delivery.x, 0.06, s.delivery.y) : null;
  const sweepStreakAnchors = peopleLayout
    .filter((p) => p.role === 'sweeper' && !p.offFrame && p.bbox)
    .map((p) => ({ x: p.bbox.x + p.bbox.w * 0.72, y: p.bbox.y + p.bbox.h - 14 }));
  refreshClubHud(s);
  placeLacquerTag(s, rig.camera);
  const hud = drawHud3D(hudCtx, s, { shot: s.shotName, cover: s.shotName === 'cover',
    clubScoreboard: !!window.__sonMaiWidgets,
    hallId, hallName: (HALL_ATMOSPHERES[hallId] || {}).name || hallId,
    pip: showPip, pipRect: showPip ? HOUSE_PIP_RECT : null,
    avoidRects, coverTags, inlays: staged.inlayTiles.length > 0,
    sweepAnchor, sweepStreakAnchors,
    // FIX7 PART1: only the two decision trajectories on the cover;
    // the Monte Carlo forecast curve/ghost is a redundant third line.
    coverForecast: s.shotName === 'cover' ? null : (() => {
      // FIX5 item 7: selected plan's real Monte Carlo forecast.
      // Path = simulatePlanOutcomes plan.path from the moving stone
      // on; ghost = plan stop (stopX/stopY); tag = stopCm + the
      // plan forecast inHousePct, same values as the plan card.
      if (s.shotName !== 'cover' || !s.delivery) return null;
      const plans = Array.isArray(s.planOutcomes) ? s.planOutcomes : [];
      const plan = plans.find((p) => p.selected || p.id === s.callId) || plans[0];
      if (!plan || !Array.isArray(plan.path) || plan.stopX == null) return null;
      const pts = plan.path.filter((p) => p && p.x >= s.delivery.x - 0.05);
      if (pts.length < 2) return null;
      const inHousePct = Math.round(plan.inHousePct != null ? plan.inHousePct
        : (plan.forecast && plan.forecast.inHousePct) || 0);
      return {
        points: pts.map((p) => projectToScreen(rig.camera, p.x, 0.03, p.y)),
        ghost: projectToScreen(rig.camera, plan.stopX, 0.03, plan.stopY),
        stopCm: plan.stopCm, inHousePct,
        label: '', // FIX6 PART6: forecast curve/ghost only, no brown tag box
      };
    })() });
  if (showPip && hudCtx) {
    pip = drawHouseCamOverlay(hudCtx, stones, s.hudDetail ? {} : { quiet: true });
  }
  const tags = hud.uiRects.filter((r) => r.name.startsWith('cover-tag-'))
    .map((r) => ({ text: r.label || r.name, x: r.x, y: r.y, w: r.w, h: r.h }));
  const stagingHud = s.hudDetail
    ? drawShotStagingHud(hudCtx, s, (x, y, z) => projectToScreen(rig.camera, x, y, z))
    : { rects: [], tags: [], opaqueArea: 0, texts: [] };
  if (showThrowerPip && hudCtx) {
    const r = THROWER_PIP_RECT;
    hudCtx.strokeStyle = '#C9A227';
    hudCtx.lineWidth = 3;
    hudCtx.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
    hudCtx.fillStyle = 'rgba(122,23,18,0.92)';
    hudCtx.fillRect(r.x, r.y + r.h - 26, r.w, 26);
    hudCtx.fillStyle = '#F2D16B';
    hudCtx.font = 'bold 15px system-ui, sans-serif';
    hudCtx.textAlign = 'center';
    hudCtx.textBaseline = 'middle';
    hudCtx.fillText('THROWER · HACK', r.x + r.w / 2, r.y + r.h - 12);
  }

  const throwerRect = showThrowerPip
    ? { name: 'thrower-pip', ...THROWER_PIP_RECT, opaque: 1 } : null;
  const allUi = hud.uiRects.concat(stagingHud.rects, throwerRect ? [throwerRect] : []);
  // FIX2 F1 input surface for the 3D renderer: wheel segments and the
  // vertical meter are real buttons; sheet drag aims by screen x.
  if (s.phase === 'aim' || s.shotName === 'aim') {
    const cx = SHOT_WHEEL_RECT.x + SHOT_WHEEL_RECT.w / 2;
    const cy = SHOT_WHEEL_RECT.y + SHOT_WHEEL_RECT.h / 2;
    const buttons = WHEEL_CALLS.map((call, i) => {
      const a = wheelSegmentAngle(i);
      const bx = cx + Math.cos(a) * SHOT_WHEEL_RECT.w * 0.34 - 34;
      const by = cy + Math.sin(a) * SHOT_WHEEL_RECT.h * 0.34 - 34;
      return { id: `wheel:${call.id}`, x: bx, y: by, w: 68, h: 68 };
    });
    buttons.push({ id: 'weight-meter', ...WEIGHT_METER_RECT });
    // FIX2 F2: ability cards are tap targets (id ability:<team>) for
    // the coordinator's arm/activate wiring; geometry matches the HUD.
    for (const card of hud.abilityCards || []) {
      buttons.push({ id: `ability:${card.team}`, x: card.x, y: card.y, w: card.w, h: card.h });
    }
    s.ui = {
      buttons,
      view: { sheet: { x: 0, y: 48, w: FRAME_W, h: FRAME_H - 92 } },
      cam: { toWorld: (px) => [SHEET.hackX, clampAimY((px - 640) / 350)] },
    };
  }
  // FIX2 F6: shop cells / daily row / mode strip are real tap targets.
  if (hud.shopButtons && hud.shopButtons.length) {
    const existing = (s.ui && s.ui.buttons) || [];
    s.ui = {
      buttons: existing.concat(hud.shopButtons),
      view: (s.ui && s.ui.view) || { sheet: { x: 0, y: 48, w: FRAME_W, h: FRAME_H - 92 } },
      cam: (s.ui && s.ui.cam) || { toWorld: (px) => [SHEET.hackX, clampAimY((px - 640) / 350)] },
    };
  }
  const areaFractions = frameAreaFractions(rig.camera, allUi);
  const actualIce = areaFractions.ice;
  s.layout = {
    revision: 'fix7b',
    camera: { name: rig.name, id: rig.id, pos: rig.pos.slice(), target: rig.target.slice(), fov: rig.fov },
    overhead: overheadMeasure ? {
      pitchDeg: overheadMeasure.pitchDeg,
      ringEllipseRatio: overheadMeasure.ringEllipseRatio,
      teeFrac: overheadMeasure.teeFrac,
      houseInside: overheadMeasure.houseInside,
      mode: ctx.overhead.bounds && ctx.overhead.bounds.name,
      trophyPx: overheadMeasure.trophyPx || null,
    } : null,
    decisionCard: s.decisionCard || '',
    tacticalRail: s.tacticalRail || null,
    lacquerTag: s.lacquerTag || '',
    weightZone: s.weightZone || null,
    aimDots: ctx.aimDots ? ctx.aimDots.children.length : 0,
    ice: sheet.ice,
    house: sheet.house,
    stones: stoneLayout,
    people: peopleLayout,
    pip,
    knots: knots.map((k) => ({
      x: k.x, z: k.z,
      screen: projectToScreen(rig.camera, k.x, 0.02, k.z),
      bbox: projectBox(rig.camera, { min: [k.x - 0.55, 0, k.z - 0.55], max: [k.x + 0.55, 0.02, k.z + 0.55] }),
    })),
    lanes: staged.lanes.map((l) => ({
      team: l.team, points: l.points.length, screen: projectPath(rig.camera, l.points),
    })),
    paths: { swept: paths.sweptPoints.length, unswept: paths.unsweptPoints.length,
      sweptPoints: projectPath(rig.camera, paths.sweptPoints),
      unsweptPoints: projectPath(rig.camera, paths.unsweptPoints),
      sweptEnd: paths.sweptPoints.length ? projectToScreen(rig.camera, paths.sweptPoints[paths.sweptPoints.length-1].x, 0.02, paths.sweptPoints[paths.sweptPoints.length-1].y) : null,
      unsweptEnd: paths.unsweptPoints.length ? projectToScreen(rig.camera, paths.unsweptPoints[paths.unsweptPoints.length-1].x, 0.02, paths.unsweptPoints[paths.unsweptPoints.length-1].y) : null },
    tags: tags.concat(stagingHud.tags),
    staging: ctx.stagingInfo,
    throwerPip: showThrowerPip ? { ...THROWER_PIP_RECT } : null,
    houseWidthPx: sheet.house.bbox ? sheet.house.bbox.w : 0,
    // FIX3 item 1 cover gates: house diameter, stands strip area and
    // ice area (iceFraction below) recorded from the same ray sample.
    houseDiameterPx: sheet.house.bbox ? sheet.house.bbox.w : 0,
    standsFraction: areaFractions.stands,
    ui: allUi,
    // Honest gates (spec D): uiFreeFraction is the old UI-free area
    // (weighted union of every UI rect subtracted, matching the
    // shots-check recomputation); iceFraction is the actual ray-sampled
    // ice share excluding UI. actualIceFraction aliases iceFraction.
    uiFreeFraction: Math.max(0, 1 - coveredArea(allUi) / (FRAME_W * FRAME_H)),
    iceFraction: actualIce,
    actualIceFraction: actualIce,
    propTypes: ((ctx.hallGroup && ctx.hallGroup.userData.propTypes) || [])
      .concat(ctx.iceWeatherInfo && ctx.iceWeatherInfo.sparkles ? ['ice-frost-sparkle'] : [])
      .concat(ctx.iceWeatherInfo && ctx.iceWeatherInfo.sheenStreaks ? ['ice-gloss-sheen'] : []),
    texts: (hud.texts || []).concat(stagingHud.texts || []),
    forecast: (ctx.stagingInfo && ctx.stagingInfo.forecast)
      || pathsGroup.userData.forecast || null,
    vietnamMap: stagingHud.vietnamMap || null,
    weightMeter: hud.weightMeter || null,
    shotWheel: hud.shotWheel || null,
    // FIX2 F2: ability cards (also in layout.ui as ability-card-*)
    // and the aura boxes of stones carrying an armed/active ability.
    abilityCards: hud.abilityCards || [],
    abilityAuras,
    weightBands: bandsInfo,
    iceReport: hud.iceReport || null,
    iceWeather: ctx.iceWeatherInfo || null,
    // FIX2 F4: momentum bar (cover/live, inside score bug) + crowd
    // reaction as drawn (standing fraction counted in the stands).
    momentum: hud.momentum || null,
    // FIX2 F5: multicam chip + three-camera plan as drawn (replay).
    replayMulticam: hud.replayMulticam || null,
    // FIX7 PART3: sweep-save split + caliper measure as drawn.
    sweepDecision: s.sweepDecision ? {
      isSweepSave: !!s.sweepDecision.isSweepSave,
      carryGainCm: s.sweepDecision.carryGainCm,
      bendDeltaCm: s.sweepDecision.bendDeltaCm,
      label: sweepDecisionLabel(s.sweepDecision),
      sweptRest: s.sweepDecision.sweptOutcome.rest,
      unsweptRest: s.sweepDecision.unsweptOutcome.rest,
      sweptCm: s.sweepDecision.sweptOutcome.deliveryCm,
      unsweptCm: s.sweepDecision.unsweptOutcome.deliveryCm,
    } : null,
    measureCam: hud.measureCam ? { ...hud.measureCam,
      ...(() => { const cal = caliperMeasure(s); return {
        deltaCm: cal.deltaCm,
        pair: cal.pair.map((e) => ({ id: e.id, team: e.team,
          cmExact: Math.round(e.cmExact * 10) / 10, rank: e.rank })),
      }; })() } : null,
    replayComparison: hud.replayComparison || null,
    // FIX2 F6: li xi shop panel + daily challenge as drawn (cup/live).
    liXiShop: hud.liXiShop || null,
    // FIX2 F7: skins ledger / hotseat prompt as drawn (live modes;
    // cup carries SKINS + 2P in the shop panel mode strip).
    skins: hud.skins || null,
    hotseat: hud.hotseat || null,
    dailyChallenge: s.dailyChallenge || null,
    cosmetics: cosmeticsForState(s),
    crowd: {
      value: crowdDrawn.value, leader: crowdDrawn.leader,
      excitement: crowdDrawn.excitement, standing: crowdDrawn.standing,
      standingFraction: crowdDrawn.standingFraction != null
        ? crowdDrawn.standingFraction : crowdDrawn.standing,
      standingCount: crowdDrawn.standingCount || 0,
      flagCount: crowdDrawn.flagCount || 0,
      phoneCount: crowdDrawn.phoneCount || 0,
      people: crowdDrawn.people || 0,
      flags: crowdDrawn.flags, phones: crowdDrawn.phones,
      flash: crowdDrawn.flash,
    },
    trophy: (ctx.stagingInfo && ctx.stagingInfo.trophyBox)
      ? { bbox: projectBox(rig.camera, ctx.stagingInfo.trophyBox),
          world: ctx.stagingInfo.trophyBox } : null,
    // FIX4 scene metrics for the coordinator gates (items 3/3b/5c).
    countingRanks: [...countingRanks.entries()].map(([id, rank]) => ({ id, rank })),
    coverPitchDeg: Math.round(Math.atan2(rig.pos[1] - rig.target[1],
      Math.hypot(rig.pos[0] - rig.target[0], rig.pos[2] - rig.target[2])) * 1800 / Math.PI) / 10,
    cupMetrics: s.shotName === 'cup' ? {
      houseWidthPx: sheet.house.bbox ? sheet.house.bbox.w : 0,
      trophyHeightPx: (ctx.stagingInfo && ctx.stagingInfo.trophyBox)
        ? (projectBox(rig.camera, ctx.stagingInfo.trophyBox) || {}).h || 0 : 0,
      peopleHeightsPx: peopleLayout.map((person) => person.bbox ? person.bbox.h : 0),
      winners: peopleLayout.filter((person) => person.role === 'celebrating').length,
      // Projected crowd band (centre columns, cup strip transform
      // applied: y*0.75-0.3, z*0.75-3.2) as a fraction of frame height.
      crowdStripFraction: (() => {
        const band = bboxOfPoints([34, 36, 38].flatMap((x) => [
          projectToScreen(rig.camera, x, -0.3, -2.88 * 0.75 - 3.2),
          projectToScreen(rig.camera, x, 2.05 * 0.75 - 0.3, -5.81 * 0.75 - 3.2),
        ]));
        return band ? band.h / FRAME_H : null;
      })(),
      secondSheetVisible: false, cameraRigVisible: false,
      confetti: (ctx.stagingInfo && ctx.stagingInfo.confetti) || 0,
    } : null,
    ledBoard: (ctx.hallGroup && ctx.hallGroup.userData.ledBoard) || null,
    inlays: lanesGroup.userData.inlays || [],
    jumbotronScore: jumboScore,
    hall: hallId,
    cameraId: shotId,
    shot: s.shotName || 'play',
    renderer: '3d',
  };
  return s.layout;
}
