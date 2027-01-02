/** Gold lacquer seam lanes: inlaid veins the stone can ride.
 * Centre of a seam is +18% glide and half curl. The falloff is full
 * inside 55% of the half-width, then a smoothstep to the edge.
 */
import { SHEET } from './config.js';
import { mulberry32, seedFrom } from './random.js';

export const GOLD_SEAM_RULE = Object.freeze({
  glideBonusPct: 18,
  curlMultiplier: 0.5,
  frictionMultiplier: 1 / 1.18,
  halfWidthM: 0.24,
  ruleText: 'Gold seam: +18% glide, half curl',
});

const X0 = SHEET.hogX - 1.5;
const X1 = SHEET.teeX + 1.4;

function mixSeed(seed, hallId) {
  const n = typeof seed === 'number' && Number.isFinite(seed)
    ? (seed >>> 0)
    : seedFrom(String(seed == null ? '1' : seed));
  const hall = seedFrom(String(hallId || 'cuu-long'));
  const mixed = Math.imul(n ^ hall, 0x9E3779B1) >>> 0;
  return mixed || 1;
}

function clampY(y) {
  const lim = (SHEET.sideLine || 2.05) - 0.15;
  if (y > lim) return lim;
  if (y < -lim) return -lim;
  return y;
}

/** One graceful vein. Parameters are fixed before the samples, so the
 * polyline is a single smooth sine, not a per-point random walk. */
function veinPoints(yStart, yEnd, amp, phase, freq) {
  const n = 28;
  const points = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ease = t * t * (3 - 2 * t);
    const y = yStart + (yEnd - yStart) * ease + amp * Math.sin(phase + t * Math.PI * freq);
    points.push({ x: X0 + (X1 - X0) * t, y: clampY(y) });
  }
  return points;
}

/** 2 or 3 seams from just past the delivery hog into the house. */
export function generateGoldSeams(seed, hallId) {
  const rng = mulberry32(mixSeed(seed, hallId));
  const count = 2 + (rng() < 0.72 ? 1 : 0);
  const seams = [
    {
      id: 'upper',
      name: 'upper gold vein',
      points: veinPoints(
        0.78 + rng() * 0.22,
        0.42 + rng() * 0.28,
        0.08 + rng() * 0.06,
        rng() * Math.PI,
        1.05 + rng() * 0.3,
      ),
    },
    {
      id: 'button',
      name: 'center button vein',
      points: veinPoints(
        -0.06 + rng() * 0.12,
        -0.04 + rng() * 0.1,
        0.04 + rng() * 0.03,
        rng() * 0.4,
        0.8 + rng() * 0.2,
      ),
    },
  ];
  if (count >= 3) {
    seams.push({
      id: 'lower',
      name: 'lower guard-to-house vein',
      points: veinPoints(
        -1.15 - rng() * 0.15,
        -0.55 - rng() * 0.2,
        0.08 + rng() * 0.06,
        rng() * Math.PI,
        1.05 + rng() * 0.3,
      ),
    });
  }
  return seams;
}

/** Keep a scenario/puzzle seam list. Otherwise build one and cache it. */
export function goldSeamsForState(state) {
  if (!state || typeof state !== 'object') return [];
  if (Array.isArray(state.goldSeams)) return state.goldSeams;
  const seams = generateGoldSeams(
    state.seed != null ? state.seed : 1,
    state.hallId || (state.hall && state.hall.id) || 'cuu-long',
  );
  state.goldSeams = seams;
  return seams;
}

function smoothstep(edge0, edge1, x) {
  const span = edge1 - edge0;
  if (!(span > 1e-9)) return x >= edge1 ? 1 : 0;
  const u = Math.max(0, Math.min(1, (x - edge0) / span));
  return u * u * (3 - 2 * u);
}

function segmentDistance(x, y, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 < 1e-12) return Math.hypot(x - a.x, y - a.y);
  let t = ((x - a.x) * abx + (y - a.y) * aby) / len2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.hypot(x - (a.x + abx * t), y - (a.y + aby * t));
}

function seamPoints(seam) {
  if (!seam) return null;
  if (Array.isArray(seam)) return seam;
  if (Array.isArray(seam.points)) return seam.points;
  return null;
}

/** Nearest seam. Full effect inside the core; zero outside the half-width. */
export function sampleGoldSeam(seams, x, y) {
  const half = GOLD_SEAM_RULE.halfWidthM;
  let bestD = Infinity;
  let bestI = -1;
  const list = Array.isArray(seams) ? seams : [];
  for (let i = 0; i < list.length; i++) {
    const pts = seamPoints(list[i]);
    if (!pts || pts.length < 2) continue;
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1];
      const b = pts[j];
      if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(b.x)) continue;
      const d = segmentDistance(x, y, a, b);
      if (d < bestD) {
        bestD = d;
        bestI = i;
      }
    }
  }
  if (!(bestD < half)) {
    return {
      onSeam: false,
      intensity: 0,
      frictionScale: 1,
      curlScale: 1,
      seamIndex: -1,
      distanceM: bestD,
    };
  }
  const t = 1 - smoothstep(0.55 * half, half, bestD);
  return {
    onSeam: true,
    intensity: t,
    frictionScale: 1 - t * (1 - GOLD_SEAM_RULE.frictionMultiplier),
    curlScale: 1 - t * (1 - GOLD_SEAM_RULE.curlMultiplier),
    seamIndex: bestI,
    distanceM: bestD,
  };
}
