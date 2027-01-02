
/** Pebble wear and ice drift: per-hall weather, per-end drift, late-end
 * slowdown and pebble keenness wear are the physics every stone, forecast
 * and plan card prices. Moved from ice-report-hall-weather.js (hall
 * conditions / iceReportFor) and physics-sim.js (pebbleProfile /
 * hallIceProfile) in FIX9 Part C; numbers unchanged. Leaf module: the
 * hall-list resolver is installed by physics-sim.js via bindHallResolver
 * (it owns HALLS), the default resolves by canonical hall id. */

const CONDITIONS = Object.freeze({
  'da-lat': Object.freeze({
    id: 'da-lat', name: 'Đà Lạt', icon: '❄', tempC: -6.5,
    friction: 0.92, curl: 1.0, gloss: 1, frost: 0,
    driftTempPerEnd: 0.18, driftFrictionPerEnd: 0.004, driftCurlPerEnd: -0.002,
    note: 'cold fast ice',
  }),
  'ha-noi': Object.freeze({
    id: 'ha-noi', name: 'Hà Nội', icon: '◆', tempC: -3.5,
    friction: 1.0, curl: 1.0, gloss: 0.35, frost: 0.1,
    driftTempPerEnd: 0.08, driftFrictionPerEnd: 0.002, driftCurlPerEnd: 0,
    note: 'normal ice',
  }),
  hue: Object.freeze({
    id: 'hue', name: 'Huế', icon: '✦', tempC: -1.2,
    friction: 1.10, curl: 1.20, gloss: 0.1, frost: 1,
    driftTempPerEnd: 0.12, driftFrictionPerEnd: 0.006, driftCurlPerEnd: 0.008,
    note: 'humid heavy frost',
  }),
  'hoi-an': Object.freeze({
    id: 'hoi-an', name: 'Hội An', icon: '☀', tempC: -0.6,
    friction: 1.03, curl: 0.82, gloss: 0.55, frost: 0,
    driftTempPerEnd: 0.22, driftFrictionPerEnd: 0.007, driftCurlPerEnd: -0.006,
    lateFromRock: 9, lateFrictionPerRock: 0.01, lateCurlPerRock: -0.008,
    note: 'warm, straight, slow late',
  }),
  'cuu-long': Object.freeze({
    id: 'cuu-long', name: 'Cửu Long', icon: '◆', tempC: -3.0,
    friction: 1.0, curl: 1.0, gloss: 0.4, frost: 0.08,
    driftTempPerEnd: 0.1, driftFrictionPerEnd: 0.003, driftCurlPerEnd: 0,
    note: 'balanced opening ice',
  }),
});

const ALIASES = {
  dalat: 'da-lat', 'da_lat': 'da-lat', 'đà lạt': 'da-lat',
  hanoi: 'ha-noi', 'ha_noi': 'ha-noi', 'hà nội': 'ha-noi',
  'huế': 'hue', hoian: 'hoi-an', 'hội an': 'hoi-an',
  cuulong: 'cuu-long', 'cửu long': 'cuu-long',
};

export const ICE_HALL_IDS = Object.freeze(Object.keys(CONDITIONS));

/** Canonical hall id for an id / name / hall object, else 'cuu-long'. */
export function iceHallId(hall) {
  const raw = hall && typeof hall === 'object' ? hall.id || hall.hallId || hall.name : hall;
  if (typeof raw !== 'string') return 'cuu-long';
  const key = raw.trim().toLowerCase()
    .replace(/ ice hall| pine sheet| red pavilion| imperial rink| lantern sheet/g, '')
    .trim();
  if (CONDITIONS[key]) return key;
  return ALIASES[key] || 'cuu-long';
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function round(v, places) {
  const f = 10 ** places;
  return Math.round(v * f) / f;
}

/** Compact arrow read: speed from friction (less friction = faster). */
function speedArrow(friction) {
  if (friction <= 0.95) return '▲▲';
  if (friction < 0.995) return '▲';
  if (friction <= 1.005) return '■';
  if (friction < 1.07) return '▼';
  return '▼▼';
}

function curlArrow(curl) {
  if (curl >= 1.14) return '↷↷';
  if (curl > 1.03) return '↷';
  if (curl >= 0.97) return '■';
  if (curl > 0.88) return '→';
  return '→→';
}

/**
 * The ice report for one hall at one end (and rock, for Hội An's late-end
 * slowdown). Deterministic drift: temp/friction/curl move at the hall's
 * own per-end rate; Hội An also slows rock by rock late in the end.
 * Returns { hallId, name, icon, note, end, stonesThrown, tempC, friction,
 * curl, iceSpeed, speedArrow, curlArrow, gloss, frost, late, chipText }.
 * friction/curl are multipliers on the neutral sheet (Hà Nội End 1 = 1/1
 * before its tiny drift); iceSpeed = 1/friction for the legacy profile.
 */
export function iceReportFor(hall, end, stonesThrown) {
  const base = CONDITIONS[iceHallId(hall)];
  const e = clamp(Math.round(Number.isFinite(end) ? end : 1), 1, 8);
  const thrown = clamp(Math.round(Number.isFinite(stonesThrown) ? stonesThrown : 0), 0, 16);
  const drift = e - 1;
  let friction = base.friction + base.driftFrictionPerEnd * drift;
  let curl = base.curl + base.driftCurlPerEnd * drift;
  let late = 0;
  if (base.lateFromRock != null && thrown >= base.lateFromRock) {
    late = thrown - base.lateFromRock + 1;
    friction += base.lateFrictionPerRock * late;
    curl += base.lateCurlPerRock * late;
  }
  friction = round(clamp(friction, 0.8, 1.3), 4);
  curl = round(clamp(curl, 0.6, 1.45), 4);
  const tempC = round(base.tempC + base.driftTempPerEnd * drift
    + (late ? late * 0.04 : 0), 1);
  const report = {
    hallId: base.id,
    name: base.name,
    icon: base.icon,
    note: base.note,
    end: e,
    stonesThrown: thrown,
    tempC,
    friction,
    curl,
    iceSpeed: round(1 / friction, 4),
    speedArrow: speedArrow(friction),
    curlArrow: curlArrow(curl),
    gloss: base.gloss,
    frost: base.frost,
    late,
  };
  report.chipText = `${report.icon} ${tempC.toFixed(1)}°C ${report.speedArrow} ${report.curlArrow}`;
  return report;
}

/** Report for a match state (hall/hallId + end + stonesThrown). */
export function iceReportForState(state) {
  if (!state) return iceReportFor(null, 1, 0);
  return iceReportFor(state.hallId || state.hall, state.end, state.stonesThrown);
}

/**
 * Deterministic frost-sparkle points on the sheet (world x/y metres) for
 * the Huế world dressing: same seed, same sparkle, every capture.
 */
export function frostSparklePoints(seed, count) {
  let a = ((seed >>> 0) || 1) * 2654435761 >>> 0;
  const rand = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const n = clamp(Math.round(count || 220), 0, 600);
  const points = [];
  for (let i = 0; i < n; i++) {
    points.push({
      x: round(2 + rand() * 36.5, 3),
      y: round((rand() * 2 - 1) * 2.0, 3),
      r: round(0.02 + rand() * 0.045, 3),
      a: round(0.35 + rand() * 0.6, 3),
    });
  }
  return points;
}

/** Pebble keenness wears across the match: fresh pebble in End 1 runs keen
 * and curls true; by End 8 the sheet is heavier and the curl has faded a
 * touch, so late draws need more weight and a wider line. */
export function pebbleProfile(end) {
  const e = Math.max(1, Math.min(8, Math.round(end || 1)));
  const wear = e - 1;
  return { end: e, drag: 1 + wear * 0.006, curl: 1 - wear * 0.008, keenness: 1 - wear * 0.02 };
}

let resolveHall = null;

/** physics-sim.js installs its HALLS-backed resolver at load. */
export function bindHallResolver(fn) {
  if (typeof fn === 'function') resolveHall = fn;
}

/** The full ice profile for one hall/end/rock: hall weather and drift
 * (iceReportFor) folded with pebble wear, in the shape the drag/curl
 * integrator reads (iceSpeed = 1/friction, curlFactor, pebbleDrag/Curl). */
export function hallIceProfile(hall, end, stonesThrown) {
  const found = resolveHall ? resolveHall(hall)
    : { id: iceHallId(hall), name: null };
  const pebble = pebbleProfile(end);
  const report = iceReportFor(found.id || hall, pebble.end, stonesThrown);
  return {
    hallId: report.hallId,
    hallName: found.name || report.name,
    iceSpeed: report.iceSpeed,
    curlFactor: report.curl,
    friction: report.friction,
    tempC: report.tempC,
    iceReport: report,
    stonesThrown: report.stonesThrown,
    pebbleDrag: pebble.drag,
    pebbleCurl: pebble.curl,
    end: pebble.end,
  };
}
