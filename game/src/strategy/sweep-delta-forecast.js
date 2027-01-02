/** Sweep-delta forecast: Monte-Carlo landing rests from the live stone
 * simulator, swept versus unswept, so every call card prices what the
 * brooms actually buy. */
const SHEET = {
  hackX: 1.22,
  hogX: 29.62,
  teeX: 36.02,
  houseR: 1.829,
};

function otherTeam(team) {
  return team === 'hong' ? 'bach' : 'hong';
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let predictShotTrajectory = null;
let inlayTilesForState = () => [];

/** landing-forecast-monte-carlo binds the live simulator before a forecast runs. */
export function bindLandingForecast(deps) {
  if (deps && typeof deps.predictShotTrajectory === 'function') predictShotTrajectory = deps.predictShotTrajectory;
  if (deps && typeof deps.inlayTilesForState === 'function') inlayTilesForState = deps.inlayTilesForState;
}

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

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}
