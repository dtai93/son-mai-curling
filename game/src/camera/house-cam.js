/** House camera: the top-right PiP and centimetre measures to the button. */
const SHEET = {
  teeX: 36.02,
  houseR: 1.829,
  stoneR: 0.292,
  stoneScale: 0.49658,
};

/* Stage 2B: the inset is the 12-ft house only, top-right, width <= 20% of 1280. */
export const HOUSE_PIP_RECT = Object.freeze({ x: 1040, y: 96, w: 228, h: 220 });

/**
 * Orthographic half-height frames the 12-ft ring (1.829 m) plus one visual
 * stone and a small pad, so rim stones stay inside and read at >= 14 px.
 */
export const HOUSE_CAM_HALF_HEIGHT_M = 1.829 + 0.292 * 0.49658 + 0.12;
export const HOUSE_CAM_HALF_WIDTH_M = HOUSE_CAM_HALF_HEIGHT_M * (HOUSE_PIP_RECT.w / HOUSE_PIP_RECT.h);

/** Button position in sheet coordinates: x along the sheet, y across it (world Z). */
export const BUTTON = Object.freeze({ x: SHEET.teeX, y: 0 });

export const PLAN_ARROW_COLOURS = Object.freeze({
  come: '#E8A812', 'come-around': '#E8A812', draw: '#E8A812',
  takeout: '#E83A1E', double: '#E83A1E', freeze: '#0E9C7A',
});

// The renderer calls drawHouseCamOverlay(hudCtx, stones) with no plan
export let houseCamPlans = null;
export let houseCamThrower = null;
export function setHouseCamPlans(plans, thrower) {
  houseCamPlans = Array.isArray(plans) && plans.length ? plans.slice(0, 3) : null;
  houseCamThrower = thrower || null;
}

function stoneRadius(stone) {
  return stone && Number.isFinite(stone.r) && stone.r > 0 ? stone.r : SHEET.stoneR;
}

/** Centimetre measure for one stone: distance from its centre to the button */
export function measureStoneCm(stone) {
  if (!stone || !Number.isFinite(stone.x) || !Number.isFinite(stone.y)) return null;
  const distM = Math.hypot(stone.x - BUTTON.x, stone.y - BUTTON.y);
  return Math.round((distM - stoneRadius(stone)) * 100);
}

/** Every live stone measured to the button, nearest first. Deterministic */
export function measureHouseStones(stones) {
  const out = [];
  for (const stone of Array.isArray(stones) ? stones : []) {
    if (!stone || stone.alive === false) continue;
    if (!Number.isFinite(stone.x) || !Number.isFinite(stone.y)) continue;
    const distM = Math.hypot(stone.x - BUTTON.x, stone.y - BUTTON.y);
    const r = stoneRadius(stone);
    out.push({
      id: stone.id,
      team: stone.team,
      x: stone.x,
      y: stone.y,
      distM,
      cm: Math.round((distM - r) * 100),
      inHouse: distM <= SHEET.houseR + r * 0.92,
      stone,
    });
  }
  out.sort((a, b) => (a.distM - b.distM)
    || String(a.team).localeCompare(String(b.team))
    || String(a.id).localeCompare(String(b.id)));
  out.forEach((entry, i) => { entry.rank = i + 1; });
  return out;
}

/** The two nearest live stones to the button: shot rock first, then #2. */
export function nearestTwoStones(stones) {
  return measureHouseStones(stones).slice(0, 2);
}

/** End-measure set: scoring counters, plus the closest opposing stone.
 * A blank end shows the two stones nearest the button. `cm` stays the
 * edge gap from measureHouseStones.
 */
export function measureEndLines(stones) {
  const ranked = measureHouseStones(stones);
  const inHouse = ranked.filter((entry) => entry.inHouse);
  if (!inHouse.length) {
    return {
      ranked, scoring: [], compare: null, lines: ranked.slice(0, 2),
      team: null, points: 0, blank: true,
    };
  }
  const team = inHouse[0].team;
  const scoring = [];
  for (let i = 0; i < inHouse.length; i++) {
    if (inHouse[i].team !== team) break;
    scoring.push(inHouse[i]);
  }
  const compare = inHouse.find((entry) => entry.team !== team) || null;
  return {
    ranked,
    scoring,
    compare,
    lines: compare ? scoring.concat([compare]) : scoring.slice(),
    team,
    points: scoring.length,
    blank: false,
  };
}

/** Label for one measured entry, e.g. "SHOT ROCK 12 cm" or "#2 38 cm". */
export function measureLabel(entry) {
  if (!entry) return '';
  const head = entry.rank === 1 && entry.inHouse ? 'SHOT ROCK' : `#${entry.rank}`;
  return `${head} ${entry.cm} cm`;
}

/** One-line summary for the PiP, e.g. "SHOT ROCK 12 cm · #2 38 cm". */
export function houseMeasureSummary(stones) {
  const nearest = nearestTwoStones(stones);
  if (!nearest.length) return 'NO MEASURE';
  return nearest.map(measureLabel).join(' · ');
}

/** Uniform PiP scale in pixels per metre for a rect (default HOUSE_PIP_RECT). */
export function housePipPxPerMetre(rect = HOUSE_PIP_RECT) {
  return Math.min(rect.w / (2 * HOUSE_CAM_HALF_WIDTH_M), rect.h / (2 * HOUSE_CAM_HALF_HEIGHT_M));
}

/** Project a sheet point (x along sheet, y across sheet = world Z) into PiP */
export function projectHousePip(x, y, rect = HOUSE_PIP_RECT) {
  const scale = housePipPxPerMetre(rect);
  const px = rect.x + rect.w / 2 + (y - BUTTON.y) * scale;
  const py = rect.y + rect.h / 2 - (x - BUTTON.x) * scale;
  return {
    x: px,
    y: py,
    inside: px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h,
  };
}

/** Radius in PiP pixels of a stone as rendered (visual radius, config scale). */
export function housePipStoneRadiusPx(rect = HOUSE_PIP_RECT) {
  return SHEET.stoneR * SHEET.stoneScale * housePipPxPerMetre(rect);
}

