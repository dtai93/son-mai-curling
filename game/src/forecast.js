/** Eight named calls. Picking one sets the weight, the line, and the preview. */

import { SHEET, SKIPS, TEAMS } from './config.js';
import { predictShotTrajectory } from './physics.js';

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

const BASE_ODDS = {
  draw: [22, 64],
  guard: [16, 51],
  freeze: [33, 58],
  takeout: [29, 55],
  hitroll: [41, 48],
  double: [48, 46],
  raise: [36, 53],
  come: [24, 71],
};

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
  const base = BASE_ODDS[call.id] || [30, 50];
  const rows = (state && state.endScores) || [];
  let hong = state && state.totals ? state.totals.hong : 0;
  let bach = state && state.totals ? state.totals.bach : 0;
  if (!hong && !bach) {
    for (let i = 0; i < rows.length; i++) {
      hong += rows[i].hong || 0;
      bach += rows[i].bach || 0;
    }
  }
  const featured = state && state.end >= SHEET.ends && hong === bach && state.hammer === 'hong' && call.id === 'come';
  if (featured) return { risk: base[0], win: base[1] };
  const shift = ((state && state.end) || 1) * 2 + call.name.length;
  const nudge = (shift % 5) - 2;
  return {
    risk: clamp(base[0] + nudge, 9, 74),
    win: clamp(base[1] - nudge, 18, 86),
  };
}

export function skipConfidence(state) {
  const id = state && state.personality;
  if (id === 'vang') return 81;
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
  return kind || 'draw';
}

export function rivalIntent(state) {
  const guards = countGuards(state);
  const name = rivalName(state);
  let plan = 'open house';
  if (state && state.rivalCall) plan = state.rivalCall;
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

function rivalName(state) {
  const own = state && state.personality;
  if (own === 'khoi') return 'MAI';
  if (own === 'vang') return 'KHÓI';
  return 'KHÓI';
}

function skipRecord(id) {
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

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

export function teamShort(id) {
  return (TEAMS[id] && TEAMS[id].short) || id;
}

const LOG_TEAM = { hong: 'Hồng Hạc', bach: 'Bạch Ngọc' };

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

export function visibleShotLog(state) {
  const hist = (state && state.shotLog) || [];
  const live = liveShotEntry(state);
  if (!live) return hist.slice(-3);
  return hist.slice(-2).concat(live);
}
