/** Radial shot wheel: eight calls — DRAW, GUARD, FREEZE, TAP-BACK,
 * PEEL, RAISE, DOUBLE, RUNBACK — as icon + one-word segments.
 * Picking a call is real gameplay: it reads the stones actually lying,
 * solves aim/weight/spin against the physics trajectory predictor for
 * that call's target (button, guard spot, shot rock, own guard...),
 * sets the target ring on the ice and recomputes the Monte-Carlo
 * landing forecast fan for the solved shot.
 */

import { SHEET, otherTeam } from './config.js';
import { predictShotTrajectory } from './physics-sim.js';
import { simulateLandingForecast } from './landing-forecast-monte-carlo.js';
import { syncWeightNeedle, weightZones, zoneForWeight } from './weight-meter-guard-draw-takeout-zones.js';

// Bottom edge at y734, clear of the 62px aim footer (FIX9 Part D).
export const SHOT_WHEEL_RECT = Object.freeze({ x: 10, y: 526, w: 208, h: 208 });

export const WHEEL_CALLS = Object.freeze([
  { id: 'draw', label: 'DRAW', icon: 'target', legacy: 'draw' },
  { id: 'guard', label: 'GUARD', icon: 'shield', legacy: 'guard' },
  { id: 'freeze', label: 'FREEZE', icon: 'snow', legacy: 'freeze' },
  { id: 'tap-back', label: 'TAP-BACK', icon: 'tap', legacy: 'takeout' },
  { id: 'peel', label: 'PEEL', icon: 'blast', legacy: 'takeout' },
  { id: 'raise', label: 'RAISE', icon: 'lift', legacy: 'raise' },
  { id: 'double', label: 'DOUBLE', icon: 'double', legacy: 'double' },
  { id: 'runback', label: 'RUNBACK', icon: 'runback', legacy: 'raise' },
]);

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const LEGACY_TO_WHEEL = {
  draw: 'draw', guard: 'guard', freeze: 'freeze', takeout: 'tap-back',
  hitroll: 'tap-back', double: 'double', raise: 'raise', come: 'draw',
};

export function wheelCallById(id) {
  return WHEEL_CALLS.find((call) => call.id === id) || WHEEL_CALLS[0];
}

/** Selected wheel call: explicit pick wins, else map the legacy call. */
export function selectedWheelCall(state) {
  if (state && WHEEL_CALLS.some((call) => call.id === state.wheelCallId)) {
    return wheelCallById(state.wheelCallId);
  }
  return wheelCallById(LEGACY_TO_WHEEL[state && state.callId] || 'draw');
}

function restingStones(state, team) {
  return ((state && state.stones) || []).filter((stone) => stone
    && stone.team === team && stone.alive !== false && !stone.moving && !stone.atHack
    && Number.isFinite(stone.x) && Number.isFinite(stone.y));
}

function closestToTee(stones) {
  let best = null;
  let bestD = Infinity;
  for (const stone of stones) {
    const d = Math.hypot(stone.x - SHEET.teeX, stone.y);
    if (d < bestD) { bestD = d; best = stone; }
  }
  return best;
}

function frontGuard(stones) {
  const front = SHEET.teeX - SHEET.houseR;
  const guards = stones.filter((stone) => stone.x >= SHEET.hogX - 0.5
    && stone.x <= front + 0.15
    && Math.hypot(stone.x - SHEET.teeX, stone.y) > SHEET.houseR);
  guards.sort((a, b) => Math.abs(a.y) - Math.abs(b.y));
  return guards[0] || null;
}

/**
 * The call's target on the ice, from the stones actually lying.
 * kind 'stop' = come to rest there; 'hit' = make contact there.
 */
export function wheelCallTarget(state, id) {
  const thrower = (state && state.thrower) || 'hong';
  const own = restingStones(state, thrower);
  const rival = restingStones(state, otherTeam(thrower));
  const shotRock = closestToTee(rival);
  const ownGuard = frontGuard(own);
  const rivalGuard = frontGuard(rival);
  const tee = { x: SHEET.teeX, y: 0, stoneId: null };
  switch (id) {
    case 'guard':
      return { id, kind: 'stop', x: SHEET.hogX + 3.1, y: 0, stoneId: null, weight: [0.16, 0.34] };
    case 'freeze':
      return shotRock
        ? { id, kind: 'stop', x: shotRock.x - SHEET.stoneR * 2, y: shotRock.y, stoneId: shotRock.id, weight: [0.3, 0.52] }
        : { id, kind: 'stop', ...tee, weight: [0.3, 0.48] };
    case 'tap-back':
      return shotRock
        ? { id, kind: 'hit', x: shotRock.x, y: shotRock.y, stoneId: shotRock.id, weight: [0.5, 0.66] }
        : { id, kind: 'stop', ...tee, weight: [0.3, 0.48] };
    case 'peel': {
      const victim = rivalGuard || shotRock;
      return victim
        ? { id, kind: 'hit', x: victim.x, y: victim.y, stoneId: victim.id, weight: [0.86, 0.97] }
        : { id, kind: 'hit', x: SHEET.teeX, y: 0, stoneId: null, weight: [0.86, 0.97] };
    }
    case 'raise':
      return ownGuard
        ? { id, kind: 'hit', x: ownGuard.x, y: ownGuard.y, stoneId: ownGuard.id, weight: [0.44, 0.62] }
        : { id, kind: 'stop', ...tee, weight: [0.3, 0.48] };
    case 'double': {
      const sorted = rival.slice().sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y)
        - Math.hypot(b.x - SHEET.teeX, b.y));
      const first = sorted[0];
      const second = sorted[1];
      if (!first) return { id, kind: 'hit', ...tee, weight: [0.9, 0.98] };
      // Aim at the first rock, offset toward the second so the roll
      // carries into it — the double window.
      const offset = second ? clamp((second.y - first.y) * 0.35, -0.3, 0.3) : 0;
      return {
        id, kind: 'hit', x: first.x, y: first.y + offset,
        stoneId: first.id, secondStoneId: second ? second.id : null, weight: [0.9, 0.98],
      };
    }
    case 'runback':
      return ownGuard
        ? { id, kind: 'hit', x: ownGuard.x, y: ownGuard.y, stoneId: ownGuard.id, weight: [0.78, 0.94] }
        : { id, kind: 'hit', ...tee, weight: [0.78, 0.94] };
    case 'draw':
    default:
      return { id: 'draw', kind: 'stop', ...tee, weight: [0.3, 0.5] };
  }
}

function trajectory(state, aimY, weight, spin) {
  try {
    return predictShotTrajectory({
      x: SHEET.hackX, y: 0, aimY, weight, spin, sweep: 0,
      lanes: state && state.lanes,
      seed: state && state.seed,
      hall: state && (state.hallId || state.hall),
      hallId: state && state.hallId,
      end: state && state.end,
      stonesThrown: state && state.stonesThrown,
    }) || [];
  } catch (err) {
    void err;
    return [];
  }
}

function scoreShot(state, target, aimY, weight, spin) {
  const pts = trajectory(state, aimY, weight, spin);
  if (!pts.length) return Infinity;
  const stop = pts[pts.length - 1];
  if (target.kind === 'stop') {
    return Math.hypot(stop.x - target.x, stop.y - target.y);
  }
  // Contact: lateral miss as the stone crosses the target x, plus a
  // heavy penalty for dying short of it.
  let miss = Infinity;
  for (const pt of pts) {
    if (pt.x >= target.x - SHEET.stoneR) {
      miss = Math.abs(pt.y - target.y);
      break;
    }
  }
  if (!Number.isFinite(miss)) miss = 2 + (target.x - stop.x);
  return miss + Math.max(0, target.x - stop.x) * 0.5;
}

/** Grid-solve aim/weight/spin for the target on the real predictor. */
export function solveWheelShot(state, target) {
  const [wLo, wHi] = target.weight;
  let best = null;
  const consider = (aimY, weight, spin) => {
    const score = scoreShot(state, target, aimY, weight, spin);
    if (!best || score < best.score) best = { aimY, weight, spin, score };
  };
  for (const spin of [1, -1]) {
    for (let wi = 0; wi <= 4; wi++) {
      const weight = wLo + (wHi - wLo) * (wi / 4);
      for (let ai = 0; ai <= 16; ai++) consider(-1.6 + ai * 0.2, weight, spin);
    }
  }
  // Refine around the winner.
  for (let round = 0; round < 2; round++) {
    const aimStep = round === 0 ? 0.05 : 0.0125;
    const weightStep = round === 0 ? 0.02 : 0.005;
    const centre = { ...best };
    for (const da of [-2, -1, 0, 1, 2]) {
      for (const dw of [-2, -1, 0, 1, 2]) {
        consider(
          clamp(centre.aimY + da * aimStep, -1.7, 1.7),
          clamp(centre.weight + dw * weightStep, wLo, wHi),
          centre.spin,
        );
      }
    }
  }
  return best;
}

/**
 * Pick a wheel call: sets target, solved aim/weight/spin, needle zone
 * and the forecast fan. Returns the applied shot for asserts/HUD.
 */
export function applyShotWheelCall(state, id) {
  if (!state || state.phase !== 'aim') return null;
  const call = wheelCallById(id);
  const target = wheelCallTarget(state, call.id);
  const solved = solveWheelShot(state, target);
  state.wheelCallId = call.id;
  state.callId = call.legacy;
  state.selectedPlanId = call.legacy;
  state.callTarget = {
    id: call.id, kind: target.kind, x: target.x, y: target.y,
    stoneId: target.stoneId != null ? target.stoneId : null,
  };
  state.aimY = solved.aimY;
  state.weight = solved.weight;
  state.spin = solved.spin;
  syncWeightNeedle(state);
  const forecast = simulateLandingForecast(state, {
    seed: state.seed != null ? state.seed : 7,
  });
  state.landingForecast = forecast;
  state.forecastFan = {
    callId: call.id,
    target: { ...state.callTarget },
    mean: forecast.mean,
    inHousePct: forecast.inHousePct,
    shotRockPct: forecast.shotRockPct,
    label: forecast.label,
  };
  state.message = `${call.label}.`;
  return {
    id: call.id, label: call.label, legacy: call.legacy,
    target: { ...state.callTarget },
    aimY: state.aimY, weight: state.weight, spin: state.spin,
    zone: zoneForWeight(state.weight, weightZones(state)).id,
    solveScore: solved.score,
    forecast: state.forecastFan,
  };
}

/** Segment centre angle (radians, canvas) for wheel index i. */
export function wheelSegmentAngle(index) {
  return -Math.PI / 2 + (index / WHEEL_CALLS.length) * Math.PI * 2;
}

/** Hit-test a screen point against the wheel; call id or null. */
export function wheelCallAtPoint(x, y, rect = SHOT_WHEEL_RECT) {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > rect.w / 2 || dist < rect.w * 0.19) return null;
  let angle = Math.atan2(dy, dx) + Math.PI / 2;
  if (angle < 0) angle += Math.PI * 2;
  const index = Math.round(angle / (Math.PI * 2 / WHEEL_CALLS.length)) % WHEEL_CALLS.length;
  return WHEEL_CALLS[index].id;
}

function drawIcon(g, icon, x, y, size, color) {
  g.save();
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = Math.max(2, size * 0.12);
  g.lineCap = 'round';
  const s = size / 2;
  if (icon === 'target') {
    for (const r of [s, s * 0.62, s * 0.28]) {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    }
    g.beginPath(); g.arc(x, y, s * 0.14, 0, Math.PI * 2); g.fill();
  } else if (icon === 'shield') {
    g.beginPath();
    g.moveTo(x, y - s);
    g.lineTo(x + s * 0.85, y - s * 0.55);
    g.lineTo(x + s * 0.85, y + s * 0.25);
    g.quadraticCurveTo(x + s * 0.85, y + s * 0.9, x, y + s);
    g.quadraticCurveTo(x - s * 0.85, y + s * 0.9, x - s * 0.85, y + s * 0.25);
    g.lineTo(x - s * 0.85, y - s * 0.55);
    g.closePath(); g.stroke();
  } else if (icon === 'snow') {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      g.beginPath();
      g.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
      g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
      g.stroke();
    }
  } else if (icon === 'tap') {
    g.beginPath(); g.arc(x - s * 0.45, y, s * 0.55, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x + s * 0.62, y, s * 0.42, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.moveTo(x - s * 0.05, y - s * 0.75); g.lineTo(x + s * 0.35, y - s * 0.75);
    g.stroke();
  } else if (icon === 'blast') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.3);
      g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
      g.stroke();
    }
    g.beginPath(); g.arc(x, y, s * 0.24, 0, Math.PI * 2); g.fill();
  } else if (icon === 'lift') {
    g.beginPath(); g.arc(x, y + s * 0.45, s * 0.5, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    g.moveTo(x, y + s * 0.1); g.lineTo(x, y - s * 0.95);
    g.moveTo(x - s * 0.45, y - s * 0.5); g.lineTo(x, y - s * 0.95);
    g.lineTo(x + s * 0.45, y - s * 0.5);
    g.stroke();
  } else if (icon === 'double') {
    g.beginPath(); g.arc(x - s * 0.5, y, s * 0.52, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x + s * 0.55, y, s * 0.52, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    g.moveTo(x - s * 0.5, y - s * 0.85); g.lineTo(x + s * 0.55, y - s * 0.85);
    g.stroke();
  } else { // runback: own stone driven forward into the house ring
    g.beginPath(); g.arc(x + s * 0.45, y, s * 0.62, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x - s * 0.68, y, s * 0.34, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.moveTo(x - s * 0.3, y); g.lineTo(x + s * 0.3, y);
    g.moveTo(x + s * 0.05, y - s * 0.28); g.lineTo(x + s * 0.32, y);
    g.lineTo(x + s * 0.05, y + s * 0.28);
    g.stroke();
  }
  g.restore();
}

/**
 * Draw the radial wheel (icon + 1-word label per segment, selected call
 * big in the hub). Returns the layout record; labels via `record`.
 */
export function drawShotWheel(g, state, record) {
  const rect = { ...SHOT_WHEEL_RECT };
  const selected = selectedWheelCall(state);
  const info = {
    rect, diameter: rect.w, selected: selected.id,
    calls: WHEEL_CALLS.map((call) => call.id),
    labels: WHEEL_CALLS.map((call) => call.label),
    target: state && state.callTarget
      ? { ...state.callTarget } : null,
  };
  if (!g) return info;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const radius = rect.w / 2;
  const hubR = radius * 0.34;
  g.save();
  try {
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.fillStyle = 'rgba(58,16,12,0.94)';
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#C9A227';
    g.stroke();
    const step = Math.PI * 2 / WHEEL_CALLS.length;
    WHEEL_CALLS.forEach((call, i) => {
      const mid = wheelSegmentAngle(i);
      const isSelected = call.id === selected.id;
      g.beginPath();
      g.moveTo(cx + Math.cos(mid - step / 2) * hubR, cy + Math.sin(mid - step / 2) * hubR);
      g.arc(cx, cy, radius - 3, mid - step / 2, mid + step / 2);
      g.arc(cx, cy, hubR, mid + step / 2, mid - step / 2, true);
      g.closePath();
      g.fillStyle = isSelected ? 'rgba(201,162,39,0.92)' : 'rgba(255,248,236,0.10)';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = 'rgba(201,162,39,0.65)';
      g.stroke();
      const iconR = radius * 0.84;
      const ix = cx + Math.cos(mid) * iconR;
      const iy = cy + Math.sin(mid) * iconR;
      drawIcon(g, call.icon, ix, iy - 10, isSelected ? 28 : 24,
        isSelected ? '#2B1B12' : '#F2D16B');
      const labelR = radius * 0.68;
      const lx = cx + Math.cos(mid) * labelR;
      const ly = cy + Math.sin(mid) * labelR + 14;
      g.font = '800 14px "Arial Narrow", system-ui, Arial, sans-serif';
      const labelW = g.measureText(call.label).width;
      const size = labelW > 76 ? Math.max(11, 14 * 76 / labelW) : 14;
      g.font = `800 ${size}px "Arial Narrow", system-ui, Arial, sans-serif`;
      g.fillStyle = isSelected ? '#2B1B12' : '#FFF8EC';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(call.label, lx, ly);
      if (record) {
        record({
          text: call.label, x: lx, y: ly + size / 2, size,
          w: g.measureText(call.label).width, align: 'center', maxW: 84,
        });
      }
    });
    // Hub: selected call big icon + name only.
    g.beginPath();
    g.arc(cx, cy, hubR, 0, Math.PI * 2);
    g.fillStyle = '#7A1712';
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#F2D16B';
    g.stroke();
    drawIcon(g, selected.icon, cx, cy - 14, 38, '#F2D16B');
    g.font = '800 17px system-ui, Arial, sans-serif';
    const hubW = g.measureText(selected.label).width;
    const hubSize = hubW > hubR * 2 - 8 ? Math.max(12, 17 * (hubR * 2 - 8) / hubW) : 17;
    g.font = `800 ${hubSize}px system-ui, Arial, sans-serif`;
    g.fillStyle = '#FFF8EC';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(selected.label, cx, cy + 20);
    if (record) {
      record({
        text: selected.label, x: cx, y: cy + 20 + hubSize / 2, size: hubSize,
        w: g.measureText(selected.label).width, align: 'center', maxW: hubR * 2,
      });
    }
  } finally {
    g.restore();
  }
  return info;
}
