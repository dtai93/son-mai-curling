/** Lines and numbers the panels read from the live state. */

import { SHEET } from './config.js';
import { activeCall, callOdds } from './landing-forecast-monte-carlo.js';
import { measureIceTelemetry, predictShotTrajectory } from './physics-sim.js';

export function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export function commentaryLine(state) {
  if (!state) return '';
  if (state.shotName === 'replay' || state.shotName === 'takeout' || state.callId === 'double' && state.phase === 'replay') {
    return 'Hai viên một cú! · Two out with one shot!';
  }
  if (state.lastStone && state.callId === 'come') {
    return 'Hồng Hạc cần come-around để vô địch! · Come-around for the Cup!';
  }
  return state.message || '';
}

export function travelReadout(state) {
  const stone = state && state.delivery;
  const speed = stone && stone.moving ? Math.hypot(stone.vx, stone.vy) : 0;
  const sweep = state && state.sweeping ? Math.max(0, state.sweepHeat || 0) : (state && state.sweepHeat) || 0;
  const ice = measureIceTelemetry(state.weight, state.aimY, state.spin, sweep);
  return { speed, seconds: ice.splitSeconds || 0, sweep };
}

export function shotPaths(state) {
  const sweep = state.sweeping || state.sweepHeat ? (state.sweepHeat || 0) : 0;
  const key = `${state.weight}|${state.aimY}|${state.spin}|${sweep}`;
  if (state._pathKey === key && state._paths) return state._paths;
  const shot = { x: SHEET.hackX, y: 0, aimY: state.aimY || 0, weight: state.weight, spin: state.spin || 1 };
  const wet = predictShotTrajectory({ ...shot, sweep });
  const dry = predictShotTrajectory({ ...shot, sweep: 0 });
  state._pathKey = key;
  state._paths = { wet, dry };
  return state._paths;
}

export function yAt(points, x) {
  for (let i = 1; i < points.length; i++) {
    if (points[i].x >= x && points[i - 1].x <= x) {
      const span = points[i].x - points[i - 1].x || 1e-6;
      const t = (x - points[i - 1].x) / span;
      return points[i - 1].y + (points[i].y - points[i - 1].y) * t;
    }
  }
  return null;
}

export function pathBend(wet, dry) {
  let best = 0;
  for (let i = 0; i < dry.length; i += 2) {
    const y = yAt(wet, dry[i].x);
    if (y == null) continue;
    const gap = Math.abs(y - dry[i].y);
    if (gap > best) best = gap;
  }
  return best;
}

/** Completed ends follow the score swing. The open end uses the live call. */
export function winSeries(state) {
  const call = activeCall(state);
  const odds = callOdds(state, call);
  const rows = (state && state.endScores) || [];
  let p = 50;
  const hong = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    p = Math.max(12, Math.min(88, p + ((row.hong || 0) - (row.bach || 0)) * 7));
    hong.push(p);
  }
  const open = state.phase !== 'over' && state.phase !== 'summary' && state.shotName !== 'cup' && state.shotName !== 'summary';
  if (open) hong.push(odds.win);
  const bach = hong.map((value) => 100 - value);
  return { hong, bach, now: hong.length ? hong[hong.length - 1] : odds.win };
}
