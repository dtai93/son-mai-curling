/** Physics-simulated 3-plan forecast: every card is a real trajectory run on the living lacquer lanes, priced from the actual house. */

import { RIVAL_SKIPS } from './data-skips.js';
import { laneOwnership } from './lacquer-lanes-remember-every-path.js';
import { inlayTilesForState } from './lacquer-inlay-ice.js';
import { predictShotTrajectory, weightZoneBounds } from './physics-sim.js';
import { SHEET, SKIPS, TEAMS, otherTeam } from './config.js';
import { mulberry32 } from './random.js';

/**
 * Real Monte-Carlo landing forecast for the shot currently being aimed
 * (or for an explicit aim/weight/spin/sweep passed in options, e.g. a plan
 * card). Every sample is a full predictShotTrajectory run on the living
 * lacquer lanes on the same ice profile the aim preview draws (so the
 * cloud centres on the shown ghost), perturbed by execution
 * error: weight sigma 2.5% of the called weight, line sigma 0.6 degrees
 * (converted to the equivalent aimY shift at the hog line), and sweep
 * sigma 0.1 around the planned sweep (state.sweep, default 0).
 *
 * The draw is deterministic: mulberry32 seeded from options.seed, else
 * state.seed, else 1, mixed with the aim/weight quantized to 0.02 m /
 * 0.005 gauge. Screenshots of the same aim therefore show the same cloud,
 * while moving the aim or weight live reseeds and the cloud moves with it.
 *
 * @param {object} [state] Game state: aimY, weight, spin, sweep, seed,
 *   thrower, stones, lanes, hall/hallId, end, broomStyle/broomStyleId,
 *   inlayTiles/inlayWear (End 3+ inlay ice, derived from seed/end).
 * @param {object} [options] Overrides: n (samples, default 48), seed,
 *   end, inlayTiles, aimY, weight, spin, sweep,
 *   weightSigma (fraction, default 0.025),
 *   lineSigmaDeg (default 0.6), sweepSigma (default 0.1).
 * @returns {{samples: Array<{x: number, y: number}>, n: number,
 *   inHousePct: number, shotRockPct: number, mean: {x: number, y: number},
 *   contours: Array<{level: number, points: Array<{x: number, y: number}>}>,
 *   label: string}} Stop-point samples in sheet metres, the share finishing
 *   in the house (within SHEET.houseR of the tee), the share finishing in
 *   the house closer to the tee than the best resting rival stone, the
 *   sample mean, 50%/80% covariance-ellipse contours (16 points each), and
 *   a ready-to-paint label such as "92% IN HOUSE · 41% SHOT ROCK".
 */
export function simulateLandingForecast(state, options = {}) {
  const opts = options || {};
  const rawN = opts.n != null ? opts.n : opts.samples;
  const n = Number.isFinite(rawN) ? clamp(Math.round(rawN), 1, 256) : 48;
  const aimY = finiteOr(opts.aimY != null ? opts.aimY : state && state.aimY, 0);
  const weight = clamp(finiteOr(opts.weight != null ? opts.weight : state && state.weight, 0.39), 0.02, 0.99);
  const spinRaw = finiteOr(opts.spin != null ? opts.spin : state && state.spin, 1);
  const spin = spinRaw < 0 ? -1 : 1;
  const sweep = clamp(finiteOr(opts.sweep != null ? opts.sweep : state && state.sweep, 0), 0, 1);
  const weightSigma = Math.max(0, finiteOr(opts.weightSigma, 0.025));
  const lineSigmaDeg = Math.max(0, finiteOr(opts.lineSigmaDeg, 0.6));
  const sweepSigma = Math.max(0, finiteOr(opts.sweepSigma, 0.1));
  // releaseVelocity turns aimY into lateral speed with a 0.8 factor over
  // the hack-to-hog run, so a line angle error of theta degrees is the
  // aimY shift tan(theta) * run / 0.8.
  const aimSigma = Math.tan((lineSigmaDeg * Math.PI) / 180)
    * (SHEET.hogX - SHEET.hackX) / 0.8;
  const baseSeed = opts.seed != null ? opts.seed : state && state.seed != null ? state.seed : 1;
  const rand = mulberry32(forecastSeed(baseSeed, aimY, weight));
  const inlayTiles = Array.isArray(opts.inlayTiles)
    ? opts.inlayTiles
    : inlayTilesForState(opts.end != null && state ? { ...state, end: opts.end, inlayTiles: undefined, inlayTilesKey: undefined } : state);
  const shotSeed = state && state.seed != null ? state.seed : baseSeed;
  const shotEnd = opts.end != null ? opts.end : state && state.end;
  const rivalBest = bestRivalMeters(state);
  const samples = [];
  let inHouse = 0;
  let shotRock = 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    const trialWeight = clamp(weight * (1 + gaussian(rand) * weightSigma), 0.02, 0.99);
    const trialAimY = aimY + gaussian(rand) * aimSigma;
    const trialSweep = clamp(sweep + gaussian(rand) * sweepSigma, 0, 1);
    const path = predictShotTrajectory({
      x: SHEET.hackX,
      y: 0,
      aimY: trialAimY,
      weight: trialWeight,
      spin,
      sweep: trialSweep,
      lanes: state && state.lanes,
      seed: shotSeed,
      hall: state && (state.hallId || state.hall),
      hallId: state && state.hallId,
      end: shotEnd,
      stonesThrown: state && state.stonesThrown,
      inlayTiles,
      iceWear: state && state.iceWear, // FIX6 PART3 wear grid (read-only)
    });
    const stop = path[path.length - 1] || { x: SHEET.hackX, y: 0 };
    const sample = { x: stop.x, y: stop.y };
    samples.push(sample);
    sumX += sample.x;
    sumY += sample.y;
    const meters = Math.hypot(sample.x - SHEET.teeX, sample.y);
    if (meters <= SHEET.houseR) {
      inHouse += 1;
      if (meters < rivalBest) shotRock += 1;
    }
  }
  const mean = { x: sumX / n, y: sumY / n };
  const inHousePct = Math.round((inHouse / n) * 100);
  const shotRockPct = Math.round((shotRock / n) * 100);
  return {
    samples,
    n,
    inHousePct,
    shotRockPct,
    mean,
    contours: [
      { level: 50, points: contourEllipse(samples, mean, 0.5) },
      { level: 80, points: contourEllipse(samples, mean, 0.8) },
    ],
    label: `${inHousePct}% IN HOUSE · ${shotRockPct}% SHOT ROCK`,
  };
}

function forecastSeed(baseSeed, aimY, weight) {
  const qAim = Math.round(aimY * 50);
  const qWeight = Math.round(weight * 200);
  let h = (finiteOr(baseSeed, 1) >>> 0) || 1;
  h ^= Math.imul(qAim + 4096, 0x9e3779b1);
  h ^= Math.imul(qWeight + 64, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function gaussian(rand) {
  // Box-Muller; the max() keeps log() finite when rand() returns 0.
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function bestRivalMeters(state) {
  const rival = otherTeam((state && state.thrower) || 'hong');
  const stones = (state && state.stones) || [];
  let best = Infinity;
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone || stone.team !== rival) continue;
    if (stone.atHack || stone.moving || stone.alive === false) continue;
    if (!Number.isFinite(stone.x) || !Number.isFinite(stone.y)) continue;
    const meters = Math.hypot(stone.x - SHEET.teeX, stone.y);
    if (meters < best) best = meters;
  }
  return best;
}

function contourEllipse(samples, mean, level) {
  let cxx = 0;
  let cyy = 0;
  let cxy = 0;
  for (let i = 0; i < samples.length; i++) {
    const dx = samples[i].x - mean.x;
    const dy = samples[i].y - mean.y;
    cxx += dx * dx;
    cyy += dy * dy;
    cxy += dx * dy;
  }
  const inv = 1 / Math.max(1, samples.length);
  cxx *= inv;
  cyy *= inv;
  cxy *= inv;
  const halfTrace = (cxx + cyy) / 2;
  const disc = Math.sqrt(Math.max(0, ((cxx - cyy) / 2) ** 2 + cxy * cxy));
  const axisA = Math.sqrt(Math.max(halfTrace + disc, 1e-6));
  const axisB = Math.sqrt(Math.max(halfTrace - disc, 1e-6));
  const angle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  // Bivariate-normal Mahalanobis radius enclosing `level` of the mass.
  const radius = Math.sqrt(-2 * Math.log(1 - level));
  const points = [];
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * Math.PI * 2;
    const lx = radius * axisA * Math.cos(t);
    const ly = radius * axisB * Math.sin(t);
    points.push({
      x: mean.x + lx * cosA - ly * sinA,
      y: mean.y + lx * sinA + ly * cosA,
    });
  }
  return points;
}

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

export function simulatePlanOutcomes(state) {
  const key = planCacheKey(state);
  const cached = state ? planCache.get(state) : null;
  if (cached && cached.key === key) return cached.plans;
  const house = readHouse(state);
  const guard = frontGuard(state);
  const firstId = guard ? 'come' : 'draw';
  const plans = [
    simulatePlan(state, house, firstId, guard),
    simulatePlan(state, house, 'takeout', guard),
    simulatePlan(state, house, 'freeze', guard),
  ];
  // Feed the cards the real landing cloud for each plan's own aim/weight.
  // winPct stays exactly as computeWinBlankSteal priced it: the forecast
  // rides alongside (forecastPct is the in-house share) instead of being
  // blended in, so the win/blank/steal consistency the cover gates check
  // cannot drift.
  for (let i = 0; i < plans.length; i++) {
    const plan = plans[i];
    const forecast = simulateLandingForecast(state, {
      aimY: plan.aimY,
      weight: plan.weight,
      spin: plan.spin,
      sweep: plan.sweep,
      seed: state && state.seed,
      end: state && state.end,
      inlayTiles: inlayTilesForState(state),
    });
    plan.forecast = forecast;
    plan.forecastPct = forecast.inHousePct;
    plan.inHousePct = forecast.inHousePct;
    plan.shotRockPct = forecast.shotRockPct;
    plan.forecastLabel = forecast.label;
  }
  if (state) planCache.set(state, { key, plans });
  return plans;
}

export function computeWinBlankSteal(state, planQuality) {
  const house = readHouse(state);
  const hammer = (state && state.hammer) || 'bach';
  const thrower = (state && state.thrower) || otherTeam(hammer);
  const end = Math.max(1, (state && state.end) || 1);
  const thrown = (state && state.stonesThrown) || 0;
  const rocksLeft = Math.max(0, SHEET.rocksPerEnd - thrown);
  const late = Math.min(1, (end - 1) / Math.max(1, SHEET.ends - 1));
  const own = safeLaneOwnership(state);
  const hammerLane = own[hammer] || 0;
  const stealLane = own[otherTeam(hammer)] || 0;
  // Lying shot rock is worth more as the end and the match run out.
  const lyingWeight = 14 + late * 16 + (1 - rocksLeft / SHEET.rocksPerEnd) * 14;
  let hammerScore = 34 + late * 4;
  let stealScore = 20;
  let blankScore = 30 - late * 8 - (1 - rocksLeft / SHEET.rocksPerEnd) * 10;
  if (house.bestTeam === hammer) {
    hammerScore += lyingWeight * closeness(house.bestMeters);
    hammerScore += Math.max(0, house.lying[hammer] - 1) * 6;
    blankScore -= 9;
  } else if (house.bestTeam) {
    stealScore += lyingWeight * closeness(house.bestMeters);
    stealScore += Math.max(0, house.lying[otherTeam(hammer)] - 1) * 6;
    blankScore -= 9;
  } else {
    blankScore += 12;
  }
  // Whoever owns the remembered lanes owns the approach lines.
  hammerScore += (hammerLane - stealLane) * 9 + own.depth * hammerLane * 1.6;
  stealScore += (stealLane - hammerLane) * 9 + own.depth * stealLane * 1.6;
  // Last rock with hammer is the classic scoring edge; without it, steal pressure rises.
  if (rocksLeft <= 1) {
    if (thrower === hammer) hammerScore += 10;
    else stealScore += 7;
  }
  const quality = clamp(planQuality || 0, -1, 1);
  if (quality) {
    // A made (or missed) plan is worth more as the match runs out:
    // the same quality swing prices ~12 score points in end 1 and
    // ~30 on the last stone of the last end, mirroring lyingWeight.
    const qualityWeight = 12 + late * 10 + (1 - rocksLeft / SHEET.rocksPerEnd) * 8;
    if (thrower === hammer) hammerScore += quality * qualityWeight;
    else stealScore += quality * qualityWeight;
    blankScore -= Math.abs(quality) * 4;
  }
  const total = Math.max(1, hammerScore + blankScore + stealScore);
  let winPct = Math.round((hammerScore / total) * 100);
  let stealPct = Math.round((stealScore / total) * 100);
  let blankPct = 100 - winPct - stealPct;
  if (blankPct < 2) {
    blankPct = 2;
    if (winPct >= stealPct) winPct = 100 - blankPct - stealPct;
    else stealPct = 100 - blankPct - winPct;
  }
  return {
    winPct,
    blankPct,
    stealPct,
    hammer,
    thrower,
    lyingTeam: house.bestTeam,
    lyingMeters: house.bestMeters,
    laneOwnership: own,
    end,
    rocksLeft,
  };
}

export const CALLS = [
  { id: 'draw', name: 'Draw', weight: 0.39, aimY: 0, spin: 1, plan: 'Draw the four-foot', skip: 'Draw the four-foot' },
  { id: 'guard', name: 'Guard', weight: 0.26, aimY: 0, spin: 1, plan: 'Centre guard', skip: 'Set a centre guard' },
  { id: 'freeze', name: 'Freeze', weight: 0.4, aimY: 0.12, spin: 1, plan: 'Bite the shot rock', skip: 'Freeze on the shot' },
  { id: 'takeout', name: 'Takeout', weight: 0.72, aimY: 0, spin: 1, plan: 'Nose hit', skip: 'Takeout on the nose' },
  { id: 'hitroll', name: 'Hit & Roll', weight: 0.68, aimY: 0.34, spin: -1, plan: 'Hit and roll in', skip: 'Hit and roll' },
  { id: 'double', name: 'Double', weight: 0.98, aimY: -0.4, spin: 1, plan: 'Clear two stones', skip: 'Double takeout' },
  { id: 'raise', name: 'Raise', weight: 0.48, aimY: 0.08, spin: 1, plan: 'Promote the guard', skip: 'Raise into the house' },
  { id: 'come', name: 'Come-around', weight: 0.27, aimY: 1.1, spin: -1, plan: 'Curl around the guard', skip: 'Come-around to button' },
];

export function callById(id) {
  for (let i = 0; i < CALLS.length; i++) if (CALLS[i].id === id) return CALLS[i];
  return CALLS[0];
}

export function activeCall(state) {
  return callById(state && state.callId);
}

export function applyForecastCall(state, id) {
  if (!state || state.phase !== 'aim') return;
  const call = callById(id);
  state.callId = call.id;
  state.weight = call.weight;
  state.aimY = call.aimY;
  state.spin = call.spin;
  state.message = `${call.name}. ${call.plan}.`;
}

export function callOdds(state, call) {
  // Dynamic, house-read odds: no static table. The call is priced against the
  // stones actually lying, the hammer, the end, and who owns the lacquer lanes.
  const house = readHouse(state);
  const thrower = (state && state.thrower) || 'hong';
  const opp = otherTeam(thrower);
  const own = safeLaneOwnership(state);
  const odds = computeWinBlankSteal(state, 0);
  const throwerWin = thrower === odds.hammer ? odds.winPct : odds.stealPct;
  let win = throwerWin;
  let risk = 100 - throwerWin;
  const oppShot = house.bestTeam === opp;
  const myShot = house.bestTeam === thrower;
  if (call.id === 'takeout' || call.id === 'double' || call.id === 'hitroll') {
    win += oppShot ? 12 : -14;
    risk += call.weight * 26 + (house.guards[thrower] ? 4 : 0);
  } else if (call.id === 'freeze') {
    win += oppShot && house.bestMeters < 0.8 ? 13 : oppShot ? 4 : -8;
    risk += 16;
  } else if (call.id === 'come') {
    win += house.guards[opp] ? 11 : house.guards[thrower] ? 5 : -4;
    risk += 20 - (own[thrower] || 0) * 12;
  } else if (call.id === 'guard') {
    win += myShot ? 9 : oppShot ? -5 : 3;
    risk += 8;
  } else if (call.id === 'raise') {
    win += house.guards[thrower] ? 10 : -12;
    risk += 18;
  } else {
    win += myShot ? 4 : oppShot ? -3 : 7;
    risk += 13 - (own[thrower] || 0) * 8;
  }
  win += ((own[thrower] || 0) - (own[opp] || 0)) * 7;
  return {
    risk: Math.round(clamp(risk, 6, 82)),
    win: Math.round(clamp(win, 8, 92)),
    winPct: odds.winPct,
    blankPct: odds.blankPct,
    stealPct: odds.stealPct,
  };
}

export function skipConfidence(state) {
  const profile = rivalProfile(state && state.personality);
  if (profile && profile.accuracy != null) return Math.round(clamp(profile.accuracy, 0.3, 0.98) * 100);
  const id = state && state.personality;
  if (id === 'vang' || id === 'lan') return 81;
  if (id === 'khoi') return 74;
  return 86;
}

export function ownSkipLine(state) {
  const call = activeCall(state);
  const skip = skipRecord(state && state.personality);
  return `${skip.short}: ${call.skip} · ${skipConfidence(state)}%`;
}

export function skipShout(state) {
  const call = activeCall(state);
  const skip = skipRecord(state && state.personality);
  const sweep = state && state.sweeping ? ' — SWEEP!' : '';
  return `${skip.short}: ${call.skip}${sweep}`;
}

export function rivalCallPhrase(kind) {
  if (kind === 'peel') return 'peel';
  if (kind === 'hack') return 'takeout';
  if (kind === 'freeze') return 'freeze to button';
  if (kind === 'draw') return 'draw to button';
  if (kind === 'guard') return 'guard the lane';
  return kind || 'draw';
}

export function rivalIntent(state) {
  const guards = countGuards(state);
  const name = rivalName(state);
  const read = state && state.rivalRead;
  let plan = 'open house';
  if (state && state.rivalCall) plan = state.rivalCall;
  else if (read && read.confidence >= 0.6 && read.counterPlan) plan = read.counterPlan;
  else if (guards >= 2) plan = 'guarded center';
  else if (guards === 1) plan = 'play the guard';
  return { name, plan, guards, team: TEAMS.bach.name };
}

export function rivalSkipLine(state) {
  const info = rivalIntent(state);
  return `${info.team} skip ${info.name}: ${info.plan}`;
}

export function adoptNearestCall(state) {
  if (!state) return;
  let best = CALLS[0];
  let bestScore = Infinity;
  for (let i = 0; i < CALLS.length; i++) {
    const call = CALLS[i];
    const spinMiss = (call.spin > 0) === ((state.spin || 1) > 0) ? 0 : 0.06;
    const score = Math.abs(call.weight - state.weight)
      + Math.abs((call.aimY || 0) - (state.aimY || 0)) * 0.15
      + spinMiss;
    const same = Math.abs(score - bestScore) <= 1e-9;
    if (score < bestScore - 1e-9 || (same && call.id === state.callId)) {
      bestScore = score;
      best = call;
    }
  }
  state.callId = best.id;
}

export function topCalls(state, count) {
  const need = count || 3;
  const ranked = [];
  for (let i = 0; i < CALLS.length; i++) {
    ranked.push({ call: CALLS[i], odds: callOdds(state, CALLS[i]) });
  }
  ranked.sort((a, b) => b.odds.win - a.odds.win || (a.call.id < b.call.id ? -1 : 1));
  const active = activeCall(state);
  const out = [];
  for (let i = 0; i < ranked.length; i++) {
    if (ranked[i].call.id === active.id) out.push(ranked[i]);
  }
  for (let i = 0; i < ranked.length && out.length < need; i++) {
    if (ranked[i].call.id !== active.id) out.push(ranked[i]);
  }
  return out.slice(0, need);
}

export function teamShort(id) {
  return (TEAMS[id] && TEAMS[id].short) || id;
}

export function restingPlace(stone) {
  if (!stone || !stone.alive) return stone && stone.out === 'hog' ? 'hogged' : 'out';
  const d = Math.hypot(stone.x - SHEET.teeX, stone.y);
  if (d <= SHEET.ring4) return 'frozen 4-ft';
  if (d <= SHEET.houseR + (stone.r || 0) * 0.15) return 'in the house';
  const front = SHEET.teeX - SHEET.houseR;
  if (stone.x >= SHEET.hogX - 0.05 && stone.x <= front + 0.08) return 'sits FGZ';
  if (stone.x < SHEET.hogX) return 'short of hog';
  return 'through the house';
}

export function shotLogFromRest(tag, stone, call, sweep) {
  return {
    tag,
    team: stone.team,
    call,
    sweep: sweep || 0,
    curl: Math.abs(stone.y),
    where: restingPlace(stone),
  };
}

export function recordStoppedShot(state) {
  const stone = state && state.delivery;
  if (!stone) return;
  const call = activeCall(state);
  const curl = state.yHog == null ? Math.abs(stone.y) : Math.abs(stone.y - state.yHog);
  if (!state.shotLog) state.shotLog = [];
  state.shotLog.push({
    tag: `E${state.end}-${(state.stonesThrown || 0) + 1}`,
    team: stone.team,
    call: String(call.name || 'draw').toLowerCase(),
    sweep: state.sweepClock || 0,
    curl,
    where: restingPlace(stone),
  });
  if (!state.tally) state.tally = { draws: 0, drawGood: 0, takeouts: 0, bestMeters: null, bestCall: '' };
  if (call.id === 'takeout' || call.id === 'double' || call.id === 'hitroll') {
    state.tally.takeouts += state.shotHits || 0;
  } else {
    state.tally.draws += 1;
    const meters = stone.alive ? Math.hypot(stone.x - SHEET.teeX, stone.y) : 99;
    if (meters <= SHEET.houseR) state.tally.drawGood += 1;
    if (state.tally.bestMeters == null || meters < state.tally.bestMeters) {
      state.tally.bestMeters = meters;
      state.tally.bestCall = call.name;
    }
  }
  if (state.shotLog.length > 6) state.shotLog.splice(0, state.shotLog.length - 6);
}

export function formatShotLog(entry) {
  const team = LOG_TEAM[entry.team] || entry.team;
  const sweep = entry.sweep > 0.15 ? `swept ${entry.sweep.toFixed(1)}s` : 'no sweep';
  return `${entry.tag}: ${team} ${entry.call} · ${sweep} · curled ${entry.curl.toFixed(1)}m · ${entry.where}`;
}

export function visibleShotLog(state) {
  const hist = (state && state.shotLog) || [];
  const live = liveShotEntry(state);
  if (!live) return hist.slice(-3);
  return hist.slice(-2).concat(live);
}

function simulatePlan(state, house, callId, guard) {
  const call = callById(callId);
  const thrower = (state && state.thrower) || 'hong';
  const opp = otherTeam(thrower);
  const shotRock = house.bestTeam === opp ? house.bestStone : house.oppBestStone;
  let aimY = call.aimY;
  let weight = call.weight;
  let spin = call.spin;
  let sweep = 0;
  // Plan weights ride the hall profile: the same draw is a different gauge
  // reading on fast Hà Nội ice than on heavy Đà Lạt frost.
  const zones = weightZoneBounds(state && (state.hallId || state.hall), state && state.end, state && state.stonesThrown);
  if (callId === 'takeout' && shotRock) {
    spin = shotRock.y >= 0 ? 1 : -1;
    aimY = shotRock.y - spin * 0.5;
    weight = clamp(zones.take + 0.28, 0.3, 0.97);
  } else if (callId === 'freeze' && shotRock) {
    spin = shotRock.y >= 0 ? 1 : -1;
    aimY = shotRock.y - spin * 0.72;
    weight = clamp(zones.draw + 0.01, 0.12, 0.9);
    sweep = 0.15;
  } else if (callId === 'come' && guard) {
    aimY = guard.y + (guard.y >= 0 ? 1.05 : -1.05);
    spin = guard.y >= 0 ? -1 : 1;
    weight = clamp(zones.draw - 0.04, 0.1, 0.9);
    sweep = 0.45;
  } else if (callId === 'draw') {
    aimY = house.bestTeam === opp && shotRock ? -shotRock.y * 0.6 - 0.35 : -0.55;
    spin = 1;
    weight = clamp(zones.draw + 0.05, 0.12, 0.92);
    sweep = 0.35;
  }
  // Search a small weight window on the real ice (lanes + hall + pebble) and
  // keep the best simulated outcome, the way a skip calls weight off the sheet.
  const offsets = callId === 'takeout' ? [-0.03, 0, 0.04] : [-0.05, -0.025, 0, 0.025];
  const inlayTiles = inlayTilesForState(state);
  let path = null;
  let stop = null;
  let stopMeters = Infinity;
  let removes = 0;
  let bestScore = -Infinity;
  for (let o = 0; o < offsets.length; o++) {
    const trialWeight = clamp(weight + offsets[o], 0.08, 0.97);
    const trialPath = predictShotTrajectory({
      x: SHEET.hackX,
      y: 0,
      aimY,
      weight: trialWeight,
      spin,
      sweep,
      lanes: state && state.lanes,
      hall: state && (state.hallId || state.hall),
      hallId: state && state.hallId,
      seed: state && state.seed,
      end: state && state.end,
      stonesThrown: state && state.stonesThrown,
      inlayTiles,
      iceWear: state && state.iceWear, // FIX6 PART3 wear grid (read-only)
      broomStyle: state && state.broomStyle,
      broomStyleId: state && state.broomStyleId,
    });
    const trialStop = trialPath[trialPath.length - 1] || { x: SHEET.hackX, y: 0, speed: 0 };
    const trialMeters = Math.hypot(trialStop.x - SHEET.teeX, trialStop.y);
    const trialRemoves = countRemoves(state, trialPath, opp);
    const score = callId === 'takeout'
      ? trialRemoves * 3 - trialMeters * 0.2
      : -trialMeters + trialRemoves * 0.4;
    if (score > bestScore) {
      bestScore = score;
      path = trialPath;
      stop = trialStop;
      stopMeters = trialMeters;
      removes = trialRemoves;
      weight = trialWeight;
    }
  }
  const hogRisk = stop.x < SHEET.hogX
    ? Math.round(clamp(55 + (SHEET.hogX - stop.x) * 18, 55, 96))
    : Math.round(clamp(16 - (stop.x - SHEET.hogX) * 2.2 - weight * 8, 2, 18));
  const lying = lyingAfter(state, house, thrower, stop, removes);
  const quality = planQuality(callId, stopMeters, removes, hogRisk, stop, lying);
  const odds = computeWinBlankSteal(state, quality);
  return {
    id: callId,
    name: planName(callId),
    callId,
    aimY,
    weight,
    spin,
    sweep,
    stopX: stop.x,
    stopY: stop.y,
    stopCm: Math.round(stopMeters * 100),
    removes,
    hogRisk,
    lying,
    winPct: odds.winPct,
    blankPct: odds.blankPct,
    stealPct: odds.stealPct,
    grade: gradeFor(quality, stopMeters, removes),
    path,
  };
}

function planName(callId) {
  if (callId === 'come') return 'Come-around to button';
  if (callId === 'draw') return 'Draw to button';
  if (callId === 'takeout') return 'Takeout shot';
  if (callId === 'freeze') return 'Freeze on shot';
  return callById(callId).plan;
}

function planQuality(callId, stopMeters, removes, hogRisk, stop, lying) {
  let q = 0;
  if (callId === 'takeout') {
    q = removes * 0.55 - (stop.x > SHEET.backBoard - 0.4 ? 0.25 : 0);
  } else {
    // Outcome, not just proximity: computeWinBlankSteal prices the
    // house BEFORE the shot, so what the plan leaves behind (lying
    // shot rock, a guard removed) is quality the base score cannot
    // see. A come-around stopping 80cm out but lying 1 with the
    // guard gone is a made shot, not a half-made one.
    q = callId === 'freeze'
      ? clamp(1 - stopMeters / 1.4, -0.4, 0.9)
      : clamp(1 - stopMeters / 1.8, -0.5, 1);
    q += removes * 0.18;
    if (lying > 0) q += 0.12;
    else if (lying < 0) q -= 0.06 * Math.min(2, -lying);
  }
  q -= hogRisk / 220;
  return clamp(q, -1, 1);
}

function gradeFor(quality, stopMeters, removes) {
  if (quality >= 0.78 || (removes >= 2 && quality >= 0.5)) return 'S';
  if (quality >= 0.52 || stopMeters <= 0.35) return 'A';
  if (quality >= 0.18 || stopMeters <= SHEET.houseR) return 'B';
  return 'C';
}

function countRemoves(state, path, opp) {
  const stones = (state && state.stones) || [];
  let removes = 0;
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive || stone.moving || stone.team !== opp) continue;
    let closest = Infinity;
    let speedAt = 0;
    for (let p = 0; p < path.length; p++) {
      const d = Math.hypot(path[p].x - stone.x, path[p].y - stone.y);
      if (d < closest) {
        closest = d;
        speedAt = path[p].speed || 0;
      }
    }
    if (closest <= SHEET.stoneR * 1.7 && speedAt >= 0.85) removes += 1;
  }
  return removes;
}

function lyingAfter(state, house, thrower, stop, removes) {
  const opp = otherTeam(thrower);
  let mine = house.lying[thrower] || 0;
  const stopMeters = Math.hypot(stop.x - SHEET.teeX, stop.y);
  if (stopMeters <= SHEET.houseR && stop.x >= SHEET.hogX) mine += 1;
  const theirs = Math.max(0, (house.lying[opp] || 0) - removes);
  if (house.bestTeam === thrower || stopMeters < house.bestMeters) return mine;
  return theirs ? -theirs : mine;
}

function readHouse(state) {
  const stones = (state && state.stones) || [];
  const thrower = (state && state.thrower) || 'hong';
  const opp = otherTeam(thrower);
  const measured = [];
  const guards = { hong: 0, bach: 0 };
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive || stone.moving) continue;
    const meters = Math.hypot(stone.x - SHEET.teeX, stone.y);
    if (meters <= SHEET.houseR + (stone.r || SHEET.stoneR) * 0.92) {
      measured.push({ stone, team: stone.team, meters });
    } else if (stone.x >= SHEET.hogX && stone.x <= SHEET.teeX - SHEET.houseR + 0.1) {
      guards[stone.team] = (guards[stone.team] || 0) + 1;
    }
  }
  measured.sort((a, b) => a.meters - b.meters);
  const lying = { hong: 0, bach: 0 };
  if (measured.length) {
    const team = measured[0].team;
    for (let i = 0; i < measured.length; i++) {
      if (measured[i].team !== team) break;
      lying[team] += 1;
    }
  }
  let oppBestStone = null;
  let oppBestMeters = Infinity;
  for (let i = 0; i < measured.length; i++) {
    if (measured[i].team === opp && measured[i].meters < oppBestMeters) {
      oppBestMeters = measured[i].meters;
      oppBestStone = measured[i].stone;
    }
  }
  return {
    bestTeam: measured.length ? measured[0].team : null,
    bestStone: measured.length ? measured[0].stone : null,
    bestMeters: measured.length ? measured[0].meters : Infinity,
    oppBestStone,
    lying,
    guards,
  };
}

function frontGuard(state) {
  const stones = (state && state.stones) || [];
  const front = SHEET.teeX - SHEET.houseR;
  let best = null;
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive || stone.moving) continue;
    if (stone.x < SHEET.hogX || stone.x > front + 0.15) continue;
    if (Math.hypot(stone.x - SHEET.teeX, stone.y) <= SHEET.houseR) continue;
    if (!best || Math.abs(stone.y) < Math.abs(best.y)) best = stone;
  }
  return best;
}

function safeLaneOwnership(state) {
  try {
    const own = laneOwnership((state && state.lanes) || []);
    if (own && typeof own === 'object') {
      return {
        hong: clamp(own.hong || 0, 0, 1),
        bach: clamp(own.bach || 0, 0, 1),
        depth: clamp(own.depth || 0, 0, 5),
      };
    }
  } catch (err) {
    void err;
  }
  return { hong: 0, bach: 0, depth: 0 };
}

function closeness(meters) {
  if (!Number.isFinite(meters)) return 0;
  return clamp(1 - meters / (SHEET.houseR * 1.15), 0.08, 1);
}

function planCacheKey(state) {
  if (!state) return 'empty';
  const stones = state.stones || [];
  let key = `${state.end}|${state.stonesThrown}|${state.thrower}|${state.hammer}|${state.hallId || ''}|${state.broomStyleId || ''}|${state.seed || ''}|${state.inlayWear != null ? state.inlayWear : state.wear != null ? state.wear : ''}|`;
  const inlayTiles = inlayTilesForState(state);
  for (let i = 0; i < inlayTiles.length; i++) {
    const t = inlayTiles[i];
    key += `inlay:${t.kind}:${Math.round(t.x * 20)},${Math.round(t.y * 20)};`;
  }
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    key += `${s.id}:${s.team}:${s.alive ? 1 : 0}:${Math.round(s.x * 20)},${Math.round(s.y * 20)};`;
  }
  const lanes = state.lanes || [];
  // Team, age, strength and span per lane: ownership and the lane
  // bias on the simulated trajectory all read these, so a lane that
  // moves or fades must not serve a stale cached plan.
  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[i];
    const pts = lane.points || [];
    const first = pts[0] || { x: 0, y: 0 };
    const last = pts[pts.length - 1] || first;
    const strength = lane.strength != null ? lane.strength : lane.heat || 0;
    key += `|${lane.team}:${lane.age || 0}:${Math.round(strength * 20)}`
      + `:${Math.round(first.x * 10)},${Math.round(first.y * 10)}`
      + `-${Math.round(last.x * 10)},${Math.round(last.y * 10)}`;
  }
  return key;
}

function rivalProfile(id) {
  const list = Array.isArray(RIVAL_SKIPS) ? RIVAL_SKIPS : [];
  for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  if (id === 'vang') {
    for (let i = 0; i < list.length; i++) if (list[i].id === 'lan') return list[i];
  }
  return null;
}

function rivalName(state) {
  const profile = rivalProfile(state && state.personality);
  if (profile && profile.name) return String(profile.name).replace('Skip ', '').toUpperCase();
  const own = state && state.personality;
  if (own === 'khoi') return 'MAI';
  return 'KHÓI';
}

function skipRecord(id) {
  const profile = rivalProfile(id);
  if (profile && profile.name) {
    return { short: String(profile.name).replace('Skip ', '').toUpperCase() };
  }
  for (let i = 0; i < SKIPS.length; i++) {
    if (SKIPS[i].id === id) {
      return { short: SKIPS[i].name.replace('Skip ', '').toUpperCase() };
    }
  }
  return { short: 'MAI' };
}

function countGuards(state) {
  const front = SHEET.teeX - SHEET.houseR;
  const stones = (state && state.stones) || [];
  let n = 0;
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive || stone.moving) continue;
    if (stone.x < SHEET.hogX || stone.x > front) continue;
    const fromTee = Math.hypot(stone.x - SHEET.teeX, stone.y);
    if (fromTee > SHEET.houseR + stone.r * 0.2) n += 1;
  }
  return n;
}

function liveShotEntry(state) {
  const stone = state && state.delivery;
  if (!stone || !stone.moving) return null;
  const call = activeCall(state);
  const curl = state.yHog == null ? Math.abs(stone.y) : Math.abs(stone.y - state.yHog);
  let where = 'running';
  const path = predictShotTrajectory({
    x: stone.x,
    y: stone.y,
    vx: stone.vx,
    vy: stone.vy,
    spin: stone.spin || 1,
    sweep: state.sweeping ? Math.max(0.2, state.sweepHeat || 0) : 0,
    lanes: state.lanes,
    hall: state.hallId || state.hall,
    hallId: state.hallId,
    seed: state.seed,
    end: state.end,
    stonesThrown: state.stonesThrown,
    inlayTiles: inlayTilesForState(state),
    iceWear: state.iceWear, // FIX6 PART3 wear grid (read-only)
    broomStyle: state.broomStyle,
    broomStyleId: state.broomStyleId,
  });
  const last = path[path.length - 1];
  if (last) {
    const d = Math.hypot(last.x - SHEET.teeX, last.y);
    if (d <= SHEET.buttonR + 0.08) where = 'tracking button';
    else if (d <= SHEET.ring4) where = 'tracking 4-ft';
    else if (d <= SHEET.houseR) where = 'tracking house';
    else if (last.x >= SHEET.hogX && last.x <= SHEET.teeX - SHEET.houseR) where = 'tracking FGZ';
  }
  return {
    tag: 'LIVE',
    team: stone.team,
    call: String(call.name || 'draw').toLowerCase(),
    sweep: state.sweepClock || 0,
    curl,
    where,
  };
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

const LOG_TEAM = { hong: 'Hồng Hạc', bach: 'Bạch Ngọc' };
const planCache = new WeakMap();
