import { HALLS, RIVAL_SKIPS, hallById, skipById } from './data-skips.js';
import { SHEET } from './config.js';
import { mulberry32 } from './random.js';
import { SANS, roundRect, text, noteBox } from './theme.js';
import { generateGoldSeams } from './gold-seam-lanes.js';
import { callShotForStone } from './called-shot-plan.js';
import { scoreEnd } from './rules/end-scoring-hammer.js';
import { setActiveHall } from './physics-sim.js';

/** Vietnam tour map: gold-outline country on deep red lacquer, route Cửu Long → Hà Nội → Đà Lạt → Huế → Hội An final, hall medallions with stars, position marker, 8-skip roster cards. */






// Tour stops in route order. x/y are normalized positions on the
// stylized map (0..1 across the map panel's country box), placed at
// each city's real relative spot: Hà Nội north-east, Huế/Hội An on the
// central coast, Đà Lạt in the southern highlands, Cửu Long the delta.
export const TOUR_STOPS = [
  { id: 'cuu-long', name: 'Cửu Long', hallId: 'cuu-long', x: 0.34, y: 0.90, skips: ['mai', 'binh'], blurb: 'Mekong delta ice' },
  { id: 'ha-noi', name: 'Hà Nội', hallId: 'ha-noi', x: 0.62, y: 0.14, skips: ['khoi', 'ngoc'], blurb: 'Red Pavilion' },
  { id: 'da-lat', name: 'Đà Lạt', hallId: 'da-lat', x: 0.52, y: 0.74, skips: ['tung'], blurb: 'Pine Sheet' },
  { id: 'hue', name: 'Huế', hallId: 'hue', x: 0.66, y: 0.44, skips: ['lan', 'hung'], blurb: 'Imperial Rink' },
  { id: 'hoi-an', name: 'Hội An', hallId: 'hoi-an', x: 0.72, y: 0.55, skips: ['son'], blurb: 'TẾT CUP FINAL', final: true },
];

export const TOUR_ROUTE = TOUR_STOPS.map((stop) => stop.name);

// Stylized Vietnam outline, normalized 0..1 (x east, y south): the
// long S-curve coast, northern bulge, central pinch, delta foot.
const OUTLINE = [
  [0.30, 0.02], [0.48, 0.00], [0.66, 0.03], [0.78, 0.10], [0.80, 0.18],
  [0.72, 0.24], [0.66, 0.32], [0.70, 0.42], [0.78, 0.52], [0.82, 0.62],
  [0.76, 0.72], [0.68, 0.80], [0.60, 0.88], [0.50, 0.96], [0.36, 1.00],
  [0.20, 0.97], [0.14, 0.90], [0.24, 0.82], [0.34, 0.76], [0.40, 0.66],
  [0.42, 0.56], [0.44, 0.46], [0.40, 0.36], [0.34, 0.26], [0.28, 0.16],
  [0.24, 0.08],
];

/** Stars earned per stop (0..3) from cup results + staged progress. */
export function tourStars(state) {
  const staged = state && state.tour && state.tour.stars;
  if (Array.isArray(staged) && staged.length === TOUR_STOPS.length) {
    return staged.map((n) => Math.max(0, Math.min(3, n | 0)));
  }
  const results = (state && state.cup && state.cup.results) || [];
  return TOUR_STOPS.map((stop) => {
    let stars = 0;
    for (let i = 0; i < results.length; i++) {
      const row = results[i];
      if (stop.skips.indexOf(row.skip) >= 0 && row.winner === 'hong') stars += 1;
    }
    return Math.min(3, stars + (stop.final && state && state.totals
      && state.totals.hong > state.totals.bach ? 2 : 0));
  });
}

/** Index of the stop the player currently stands on. */
export function tourPosition(state) {
  if (state && state.tour && Number.isFinite(state.tour.at)) {
    return Math.max(0, Math.min(TOUR_STOPS.length - 1, state.tour.at | 0));
  }
  const stars = tourStars(state);
  for (let i = 0; i < stars.length; i++) if (stars[i] < 3) return i;
  return TOUR_STOPS.length - 1;
}

export function tourSummary(state) {
  const stars = tourStars(state);
  const progress = (state && state.progress) || {};
  const tet = (state && state.tetCup) || {};
  return {
    stars,
    starsTotal: stars.reduce((a, b) => a + b, 0),
    starsMax: TOUR_STOPS.length * 3,
    at: tourPosition(state),
    feats: progress.feats || 0,
    featsTotal: progress.featsTotal || 18,
    trials: progress.trials || 0,
    trialsTotal: progress.trialsTotal || 36,
    unlocks: Array.isArray(tet.unlocks) ? tet.unlocks.length : 0,
    unlocksTotal: 9,
  };
}

function star(ctx, cx, cy, r, filled) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? '#F2D16B' : 'rgba(242,209,107,0.22)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#8A6A12';
  ctx.stroke();
}

/** The full tour map panel: deep red lacquer, gold country, dashed
 * route in tour order, medallions with star pips, position marker. */
export function paintVietnamTour(ctx, state, rect) {
  const { x, y, w, h } = rect;
  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'tour-map' });
  const ground = ctx.createLinearGradient(x, y, x, y + h);
  ground.addColorStop(0, '#6E1610');
  ground.addColorStop(0.55, '#4A0E0A');
  ground.addColorStop(1, '#330806');
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = ground;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  // Gold flecks in the lacquer, deterministic per seed.
  const rand = mulberry32(((state && state.seed) || 1) + 707);
  ctx.fillStyle = 'rgba(242,209,107,0.5)';
  for (let i = 0; i < 90; i++) {
    ctx.fillRect(x + 8 + rand() * (w - 16), y + 8 + rand() * (h - 16), 2, 2);
  }
  text(ctx, 'VIETNAM TOUR', x + w / 2, y + 12, 24, '#F2D16B', 'center');
  text(ctx, 'Cửu Long → Hà Nội → Đà Lạt → Huế → Hội An', x + w / 2, y + 42, 14, '#FFF3D6', 'center');
  const box = { x: x + w * 0.13, y: y + 68, w: w * 0.74, h: h - 128 };
  const px = (nx) => box.x + nx * box.w;
  const py = (ny) => box.y + ny * box.h;
  // Country: warm lacquer fill, thick gold outline.
  ctx.beginPath();
  OUTLINE.forEach(([nx, ny], i) => {
    if (i) ctx.lineTo(px(nx), py(ny)); else ctx.moveTo(px(nx), py(ny));
  });
  ctx.closePath();
  const land = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
  land.addColorStop(0, '#A52A1B');
  land.addColorStop(0.5, '#8C1D12');
  land.addColorStop(1, '#6E1610');
  ctx.fillStyle = land;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#F2D16B';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,243,214,0.65)';
  ctx.stroke();
  // Route in tour order, gold dashed with arrowheads.
  const stars = tourStars(state);
  const at = tourPosition(state);
  noteBox('main', { l: box.x, t: box.y, r: box.x + box.w, b: box.y + box.h, kind: 'tour-route' });
  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#F2D16B';
  ctx.beginPath();
  TOUR_STOPS.forEach((stop, i) => {
    if (i) ctx.lineTo(px(stop.x), py(stop.y)); else ctx.moveTo(px(stop.x), py(stop.y));
  });
  ctx.stroke();
  ctx.restore();
  for (let i = 1; i < TOUR_STOPS.length; i++) {
    const a = TOUR_STOPS[i - 1];
    const b = TOUR_STOPS[i];
    const mx = px((a.x + b.x) / 2);
    const my = py((a.y + b.y) / 2);
    const ang = Math.atan2(py(b.y) - py(a.y), px(b.x) - px(a.x));
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(8, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fillStyle = '#FFF3D6';
    ctx.fill();
    ctx.restore();
  }
  // Medallions: hall disc, name, 3 star pips.
  TOUR_STOPS.forEach((stop, i) => {
    const cx = px(stop.x);
    const cy = py(stop.y);
    const r = stop.final ? 21 : 17;
    noteBox('main', { l: cx - r, t: cy - r, r: cx + r, b: cy + r, kind: 'tour-medallion' });
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = stop.final ? '#F2D16B' : '#FFF8EC';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#8A6A12';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
    ctx.fillStyle = hallById(stop.hallId).accent;
    ctx.fill();
    star(ctx, cx, cy, 7, true);
    const labelLeft = stop.x > 0.58;
    const lx = labelLeft ? cx - r - 8 : cx + r + 8;
    const align = labelLeft ? 'right' : 'left';
    const pillW = 92;
    roundRect(ctx, labelLeft ? lx - pillW : lx - 4, cy - 20, pillW, stop.final ? 54 : 40, 9);
    ctx.fillStyle = 'rgba(51,8,6,0.82)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(242,209,107,0.6)';
    ctx.stroke();
    text(ctx, stop.name.toUpperCase(), lx, cy - 16, 16, '#FFF3D6', align);
    for (let s = 0; s < 3; s++) {
      const sx = labelLeft ? lx - 10 - s * 17 : lx + 10 + s * 17;
      star(ctx, sx, cy + 9, 7, s < stars[i]);
    }
    if (stop.final) text(ctx, 'FINAL', lx, cy + 20, 12, '#F2D16B', align);
  });
  // Position marker: pulsing ring + pin over the current stop.
  const here = TOUR_STOPS[at];
  const hx = px(here.x);
  const hy = py(here.y);
  noteBox('main', { l: hx - 30, t: hy - 58, r: hx + 30, b: hy + 30, kind: 'tour-position' });
  ctx.beginPath();
  ctx.arc(hx, hy, 29, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,243,214,0.9)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx, hy, 35, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(242,209,107,0.55)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hx, hy - 24);
  ctx.quadraticCurveTo(hx + 13, hy - 46, hx, hy - 52);
  ctx.quadraticCurveTo(hx - 13, hy - 46, hx, hy - 24);
  ctx.fillStyle = '#D7263D';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#FFF3D6';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx, hy - 42, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF3D6';
  ctx.fill();
  const sum = tourSummary(state);
  text(ctx, `TOUR ${sum.starsTotal}/${sum.starsMax}★ · AT ${here.name.toUpperCase()}${here.final ? ' FINAL' : ''}`,
    x + w / 2, y + h - 34, 16, '#F2D16B', 'center');
  return sum;
}

/** Portrait bust in the v6.7 style: slim jacket shoulders, head,
 * hair variant, gold headband, broom beside the shoulder. */
export function paintSkipBust(ctx, cx, cy, skip, scale) {
  const s = scale || 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#8A6A12';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(26, 34);
  ctx.lineTo(42, -30);
  ctx.stroke();
  ctx.save();
  ctx.translate(44, -36);
  ctx.rotate(0.5);
  roundRect(ctx, -18, -6, 36, 12, 4);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  ctx.fillStyle = skip.jacket;
  ctx.fillRect(-18, -2, 36, 4);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-40, 42);
  ctx.quadraticCurveTo(-38, 10, -20, 4);
  ctx.lineTo(20, 4);
  ctx.quadraticCurveTo(38, 10, 40, 42);
  ctx.closePath();
  ctx.fillStyle = skip.jacket;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(0, 42);
  ctx.stroke();
  ctx.fillStyle = skip.skin;
  ctx.fillRect(-6, -12, 12, 16);
  if (skip.hair === 'long') {
    ctx.fillStyle = '#2B1B12';
    roundRect(ctx, -23, -52, 46, 58, 20);
    ctx.fill();
  }
  ctx.fillStyle = skip.skin;
  ctx.beginPath();
  ctx.arc(0, -28, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.arc(0, -34, 21, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(0, -44, -21, -34);
  ctx.closePath();
  ctx.fill();
  if (skip.hair === 'bun') {
    ctx.beginPath();
    ctx.arc(0, -52, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (skip.hair === 'cap') {
    ctx.fillStyle = skip.jacket;
    ctx.beginPath();
    ctx.arc(0, -36, 22, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-22, -38, 44, 5);
  }
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, -30, 21, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.fillStyle = '#2B1B12';
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sgn * 8, -28, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#2B1B12';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -20, 7, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.restore();
}

/** 8 skip cards (4x2): portrait bust, name, hall, signature shot,
 * result badge from the cup ladder. */
export function paintSkipCards(ctx, state, rect) {
  const { x, y, w, h } = rect;
  const gap = 10;
  const cardW = (w - gap * 3) / 4;
  const cardH = (h - gap) / 2;
  const ladder = (state && state.cup && state.cup.ladder) || [];
  const resultOf = (id) => {
    const row = ladder.find((entry) => entry.skip === id);
    return row ? row.result : '';
  };
  RIVAL_SKIPS.forEach((skip, i) => {
    const cx = x + (i % 4) * (cardW + gap);
    const cy = y + Math.floor(i / 4) * (cardH + gap);
    const result = resultOf(skip.id);
    const final = /FINAL/.test(result || '');
    const beaten = /^W /.test(result || '');
    noteBox('main', { l: cx, t: cy, r: cx + cardW, b: cy + cardH, kind: 'skip-card' });
    roundRect(ctx, cx, cy, cardW, cardH, 12);
    ctx.fillStyle = final ? '#F7E3A1' : '#FFF8EC';
    ctx.fill();
    ctx.lineWidth = final ? 3.5 : 2;
    ctx.strokeStyle = final ? '#8A6A12' : '#C9A227';
    ctx.stroke();
    roundRect(ctx, cx, cy, cardW, 10, 5);
    ctx.fillStyle = skip.jacket;
    ctx.fill();
    paintSkipBust(ctx, cx + 42, cy + cardH / 2 + 8, skip, 0.80);
    const tx = cx + 98;
    text(ctx, skip.name.toUpperCase(), tx, cy + 18, 21, '#2B1B12', 'left');
    text(ctx, skip.stop, tx, cy + 44, 14, '#5A3A28', 'left');
    text(ctx, skip.signature.name, tx, cy + 66, 13, '#8C1D12', 'left');
    if (result) {
      const bw = 74;
      roundRect(ctx, cx + cardW - bw - 8, cy + cardH - 30, bw, 22, 8);
      ctx.fillStyle = final ? '#B3261E' : beaten ? '#0E7A66' : '#8A8F96';
      ctx.fill();
      ctx.font = `700 12px ${SANS}`;
      ctx.fillStyle = '#FFF8EC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(result, cx + cardW - bw / 2 - 8, cy + cardH - 18);
    }
  });
}

export { RIVAL_SKIPS, skipById };

/** Tết Cup 2027: 5-stage bracket, lì xì envelope unlocks (3 brooms x 3 jackets), firecracker/fireworks celebration, trống drum on hammer change. */






// Five stages along the tour route; each stage is one match against
// the named skip at that stop (Hội An final vs Sơn, on warm Hội An ice).
export const TET_STAGES = [
  { id: 'cuu-long', name: 'Cửu Long', label: 'OPENING', skip: 'mai', hallId: 'cuu-long' },
  { id: 'ha-noi', name: 'Hà Nội', label: 'QUARTER', skip: 'khoi', hallId: 'ha-noi' },
  { id: 'da-lat', name: 'Đà Lạt', label: 'SEMI', skip: 'tung', hallId: 'da-lat' },
  { id: 'hue', name: 'Huế', label: 'IMPERIAL', skip: 'hung', hallId: 'hue' },
  { id: 'hoi-an', name: 'Hội An', label: 'FINAL', skip: 'son', hallId: 'hoi-an', final: true },
];

// Lì xì unlocks: 3 broom styles x 3 jacket patterns. Winning stage n
// opens that row's envelopes up to the stage; the final opens all 9.
export const LI_XI_BROOMS = ['Gold-Leaf', 'Bamboo', 'Jade'];
export const LI_XI_JACKETS = ['Lacquer Red', 'Jade Green', 'Imperial Gold'];
export const LI_XI_UNLOCKS = LI_XI_BROOMS.flatMap((broom, r) =>
  LI_XI_JACKETS.map((jacket, c) => ({
    id: `lixi-${r}-${c}`,
    broom,
    jacket,
    name: `${broom} broom · ${jacket} jacket`,
    stage: Math.min(TET_STAGES.length - 1, r + c),
  })));

export function createTetCup(seed) {
  return {
    name: 'TẾT CUP 2027',
    seed: (seed || 0) >>> 0,
    stage: 0,
    stages: TET_STAGES.map((stage) => ({ ...stage })),
    results: [],
    unlocks: [],
    champion: null,
    complete: false,
  };
}

/** Envelopes a win at `stage` opens (deterministic, cumulative). */
export function liXiForStage(stage) {
  return LI_XI_UNLOCKS.filter((unlock) => unlock.stage <= stage).map((unlock) => unlock.id);
}

/** Record one stage result; a win awards its lì xì unlocks and
 * advances the bracket. Returns the newly opened envelope ids. */
export function recordTetResult(cup, result) {
  const stage = TET_STAGES[Math.min(cup.stage, TET_STAGES.length - 1)];
  const won = result && result.winner === 'hong';
  cup.results.push({
    stage: cup.stage,
    stop: stage.name,
    skip: stage.skip,
    winner: result && result.winner,
    hong: result && result.hong,
    bach: result && result.bach,
  });
  if (Array.isArray(cup.ladder)) {
    const row = cup.ladder.find((entry) => entry.skip === stage.skip);
    if (row) row.result = won
      ? `${stage.final ? 'FINAL ' : ''}W ${result.hong}–${result.bach}`
      : `L ${result.hong}–${result.bach}`;
  }
  const fresh = [];
  if (won) {
    for (const id of liXiForStage(cup.stage)) {
      if (cup.unlocks.indexOf(id) < 0) {
        cup.unlocks.push(id);
        fresh.push(id);
      }
    }
    if (cup.stage >= TET_STAGES.length - 1) {
      cup.complete = true;
      cup.champion = 'hong';
    } else {
      cup.stage += 1;
    }
  } else if (cup.stage >= TET_STAGES.length - 1) {
    cup.complete = true;
    cup.champion = result && result.winner;
  }
  cup.match = cup.stage;
  return fresh;
}

/** The playable cup: Tết bracket plus the 8-skip roster ladder the
 * tour cards read. One object, so progress can never disagree. */
export function createLacquerCup(seed) {
  const cup = createTetCup(seed);
  cup.match = 0;
  cup.skips = TET_STAGES.map((stage) => stage.skip);
  cup.halls = TET_STAGES.map((stage) => stage.hallId);
  cup.roundNames = TET_STAGES.map((stage) => `${stage.name} ${stage.label}`);
  cup.ladder = RIVAL_SKIPS.map((skip) => ({
    skip: skip.id, name: skip.name.toUpperCase(), hall: skip.stop, result: '',
  }));
  return cup;
}

export function recordMatchResult(cup, result) {
  return recordTetResult(cup, result);
}

/** recordTetResult already advanced the bracket; pending = more stages. */
export function advanceTournamentBracket(cup) {
  return !cup.complete;
}

export function cupSkipId(cup) {
  return tetStageSkipId(cup);
}

export function cupHallId(cup) {
  return tetStageHallId(cup);
}

export function tetStageSkipId(cup) {
  const stage = TET_STAGES[Math.max(0, Math.min(TET_STAGES.length - 1, cup ? cup.stage : 0))];
  return stage.skip;
}

export function tetStageHallId(cup) {
  const stage = TET_STAGES[Math.max(0, Math.min(TET_STAGES.length - 1, cup ? cup.stage : 0))];
  return stage.hallId;
}

// --- Celebration particles: firecrackers, fireworks, red-gold confetti.
export function createCelebration(seed, count, width, height) {
  const rand = mulberry32(((seed || 1) >>> 0) + 2027);
  const kinds = ['firework', 'firecracker', 'confetti'];
  const colors = ['#F2D16B', '#D7263D', '#FFF3D6', '#1FA88B', '#E65100'];
  const particles = [];
  const n = count || 140;
  for (let i = 0; i < n; i++) {
    const kind = kinds[i % kinds.length];
    const burstX = (0.15 + 0.7 * rand()) * (width || 1280);
    const burstY = (0.12 + 0.4 * rand()) * (height || 800);
    const angle = rand() * Math.PI * 2;
    const speed = kind === 'confetti' ? 30 + rand() * 60 : 90 + rand() * 220;
    particles.push({
      kind,
      x: kind === 'confetti' ? rand() * (width || 1280) : burstX,
      y: kind === 'confetti' ? rand() * (height || 800) * 0.5 : burstY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (kind === 'confetti' ? 0 : 60),
      life: 0.6 + rand() * 0.9,
      size: kind === 'confetti' ? 4 + rand() * 5 : 2 + rand() * 3,
      color: colors[(rand() * colors.length) | 0],
      spin: rand() * Math.PI * 2,
    });
  }
  return particles;
}

export function stepCelebration(particles, dt) {
  for (const p of particles) {
    p.life -= dt;
    p.vy += (p.kind === 'confetti' ? 55 : 190) * dt;
    p.vx *= p.kind === 'confetti' ? 0.995 : 0.985;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.spin += dt * 6;
  }
  return particles.filter((p) => p.life > 0);
}

export function paintCelebration(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Deterministic still-frame celebration for screenshots: particles
 * created from the seed and stepped a fixed number of ticks. */
export function celebrationFrame(seed, ticks, width, height) {
  let particles = createCelebration(seed, 150, width, height);
  const steps = ticks == null ? 26 : ticks;
  for (let i = 0; i < steps; i++) particles = stepCelebration(particles, 1 / 60);
  return particles;
}

// --- Trống drum: synthesized WebAudio hit for hammer changes.
let drumCtx = null;
export function playDrumHit(strength) {
  if (typeof window === 'undefined') return false;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  if (!drumCtx) drumCtx = new AC();
  if (drumCtx.state === 'suspended') drumCtx.resume();
  const ctx = drumCtx;
  const t = ctx.currentTime;
  const gain = ctx.createGain();
  const peak = Math.min(0.5, 0.28 + (strength || 1) * 0.1);
  gain.gain.setValueAtTime(peak, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  gain.connect(ctx.destination);
  // Drum body: pitch drops as the skin settles.
  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(168, t);
  body.frequency.exponentialRampToValueAtTime(54, t + 0.32);
  body.connect(gain);
  body.start(t);
  body.stop(t + 0.6);
  // Skin slap: short filtered noise.
  const len = Math.floor(ctx.sampleRate * 0.08);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x9e3779b9;
  for (let i = 0; i < len; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    data[i] = (((seed >>> 8) & 255) / 128 - 1) * (1 - i / len);
  }
  const slap = ctx.createBufferSource();
  slap.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  const slapGain = ctx.createGain();
  slapGain.gain.setValueAtTime(0.22, t);
  slapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  slap.connect(filter);
  filter.connect(slapGain);
  slapGain.connect(ctx.destination);
  slap.start(t);
  return true;
}

function paintTrophy(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = '#8A6A12';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-38, -6, 19, Math.PI * 0.55, Math.PI * 1.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(38, -6, 19, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  const bowl = ctx.createLinearGradient(-42, -48, 42, 34);
  bowl.addColorStop(0, '#FFF3C4');
  bowl.addColorStop(0.4, '#F2D16B');
  bowl.addColorStop(0.78, '#C9A227');
  bowl.addColorStop(1, '#7A5A10');
  ctx.fillStyle = bowl;
  ctx.beginPath();
  ctx.moveTo(-36, -38);
  ctx.quadraticCurveTo(-50, 14, -19, 26);
  ctx.lineTo(19, 26);
  ctx.quadraticCurveTo(50, 14, 36, -38);
  ctx.quadraticCurveTo(0, -50, -36, -38);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#FFF6D0';
  ctx.beginPath();
  ctx.ellipse(0, -36, 36, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Red lacquer band with gold star on the bowl.
  ctx.fillStyle = '#B3261E';
  ctx.fillRect(-30, -18, 60, 16);
  ctx.fillStyle = '#F2D16B';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? 4 : 9;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = Math.cos(a) * rad;
    const py = -10 + Math.sin(a) * rad;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#E0B84A';
  ctx.fillRect(-7, 26, 14, 16);
  const base = ctx.createLinearGradient(-42, 42, 42, 66);
  base.addColorStop(0, '#7A5A10');
  base.addColorStop(0.5, '#F2D16B');
  base.addColorStop(1, '#7A5A10');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(-15, 42);
  ctx.lineTo(15, 42);
  ctx.lineTo(42, 66);
  ctx.lineTo(-42, 66);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#5A1410';
  ctx.stroke();
  ctx.restore();
}

function paintFireworks(ctx, cx, cy, seed) {
  const rand = mulberry32(((seed || 1) >>> 0) + 555);
  const bursts = [
    [cx - 52, cy - 46, '#F2D16B'], [cx + 54, cy - 52, '#D7263D'],
    [cx, cy - 78, '#1FA88B'], [cx - 66, cy + 6, '#E65100'],
    [cx + 68, cy + 2, '#F2D16B'],
  ];
  ctx.save();
  ctx.lineCap = 'round';
  for (const [bx, by, color] of bursts) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rand() * 0.2;
      const r0 = 6 + rand() * 6;
      const r1 = r0 + 14 + rand() * 14;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * r0, by + Math.sin(a) * r0);
      ctx.lineTo(bx + Math.cos(a) * r1, by + Math.sin(a) * r1);
      ctx.stroke();
      ctx.fillStyle = '#FFF3D6';
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * r1, by + Math.sin(a) * r1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Tết Cup panel: trophy + fireworks, 5-stage bracket chips, lì xì
 * 3x3 unlock grid, progress line. */
export function paintTetCup(ctx, state, rect) {
  const { x, y, w, h } = rect;
  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'tet-cup' });
  const ground = ctx.createLinearGradient(x, y, x + w, y + h);
  ground.addColorStop(0, '#7A1A10');
  ground.addColorStop(1, '#420C08');
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = ground;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const tet = (state && state.tetCup) || createTetCup(state && state.seed);
  const seed = (state && state.seed) || 1;
  // Deterministic firecracker/confetti still behind the panel text.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x, y);
  paintCelebration(ctx, celebrationFrame(seed, 26, w, h));
  ctx.restore();
  paintFireworks(ctx, x + 96, y + h / 2 + 18, seed);
  paintTrophy(ctx, x + 96, y + h / 2 + 6, 0.92);
  noteBox('main', { l: x + 40, t: y + 18, r: x + 152, b: y + h - 12, kind: 'tet-trophy' });
  text(ctx, 'TẾT CUP 2027', x + 196, y + 14, 30, '#F2D16B', 'left');
  const won = tet.results.filter((row) => row.winner === 'hong').length;
  text(ctx, tet.champion === 'hong'
    ? 'CHAMPIONS · HỘI AN FINAL WON'
    : `5-STAGE BRACKET · ${won}/5 WON`,
  x + 198, y + 50, 15, '#FFF3D6', 'left');
  // Bracket chips, one per stage, joined by a gold line.
  const bx = x + 196;
  const bw = w - 196 - 196;
  const chipW = (bw - 32) / 5;
  const chipY = y + 78;
  noteBox('main', { l: bx, t: chipY, r: bx + bw, b: chipY + 64, kind: 'tet-bracket' });
  ctx.strokeStyle = 'rgba(242,209,107,0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(bx + chipW / 2, chipY + 22);
  ctx.lineTo(bx + bw - chipW / 2, chipY + 22);
  ctx.stroke();
  TET_STAGES.forEach((stage, i) => {
    const cx = bx + i * (chipW + 8);
    const result = tet.results[i];
    const stageWon = result && result.winner === 'hong';
    const current = !tet.complete && tet.stage === i;
    roundRect(ctx, cx, chipY, chipW, 64, 10);
    ctx.fillStyle = stageWon ? '#F2D16B' : current ? '#FFF8EC' : 'rgba(255,248,236,0.16)';
    ctx.fill();
    ctx.lineWidth = current || stage.final ? 3 : 1.5;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    const ink = stageWon || current ? '#2B1B12' : '#FFF3D6';
    text(ctx, stage.name, cx + chipW / 2, chipY + 6, 14, ink, 'center');
    text(ctx, stage.label, cx + chipW / 2, chipY + 26, 11, stageWon || current ? '#8C1D12' : '#F2D16B', 'center');
    text(ctx, stageWon ? `W ${result.hong}–${result.bach}` : current ? 'NOW' : '·',
      cx + chipW / 2, chipY + 42, 13, ink, 'center');
  });
  text(ctx, `LÌ XÌ UNLOCKS ${tet.unlocks.length}/9 · broom heads + jacket patterns`,
    bx, y + h - 30, 14, '#FFF3D6', 'left');
  // Lì xì 3x3 grid: red envelopes, gold seal, opened ones glow.
  const gx = x + w - 178;
  const gy = y + 16;
  const cell = 52;
  noteBox('main', { l: gx, t: gy, r: gx + cell * 3 + 12, b: gy + cell * 3 + 12, kind: 'li-xi-grid' });
  LI_XI_UNLOCKS.forEach((unlock, i) => {
    const ex = gx + (i % 3) * (cell + 6);
    const ey = gy + Math.floor(i / 3) * (cell + 6);
    const open = tet.unlocks.indexOf(unlock.id) >= 0;
    roundRect(ctx, ex, ey, cell, cell, 7);
    ctx.fillStyle = open ? '#D7263D' : 'rgba(215,38,61,0.28)';
    ctx.fill();
    ctx.lineWidth = open ? 2.5 : 1.5;
    ctx.strokeStyle = open ? '#F2D16B' : 'rgba(242,209,107,0.5)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ex, ey + 4);
    ctx.lineTo(ex + cell / 2, ey + 20);
    ctx.lineTo(ex + cell, ey + 4);
    ctx.strokeStyle = open ? '#F2D16B' : 'rgba(242,209,107,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ex + cell / 2, ey + 34, 10, 0, Math.PI * 2);
    ctx.fillStyle = open ? '#F2D16B' : 'rgba(242,209,107,0.35)';
    ctx.fill();
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = open ? '#8C1D12' : 'rgba(255,243,214,0.6)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(open ? '福' : '·', ex + cell / 2, ey + 35);
  });
  return tet;
}

/** Slim red-gold Tết banner for the replay scrubber row. */
export function paintTetReplayBanner(ctx, state, rect) {
  const { x, y, w, h } = rect;
  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'tet-replay-banner' });
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#F2D16B';
  ctx.stroke();
  const rand = mulberry32(((state && state.seed) || 1) + 909);
  const colors = ['#F2D16B', '#FFF3D6', '#1FA88B'];
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.save();
    ctx.translate(x + 8 + rand() * (w - 16), y + 4 + rand() * (h - 8));
    ctx.rotate(rand() * Math.PI);
    ctx.fillRect(-3, -1.5, 6, 3);
    ctx.restore();
  }
  const label = (state && state.tetBanner) || 'TẾT CUP 2027 · HỘI AN FINAL · LÌ XÌ UNLOCKED';
  roundRect(ctx, x + w / 2 - 262, y + 3, 524, h - 6, 7);
  ctx.fillStyle = 'rgba(66,12,8,0.88)';
  ctx.fill();
  text(ctx, label, x + w / 2, y + h / 2 - 9, 16, '#F2D16B', 'center');
}

/** The five playable modes. Counts read this list; they do not hardcode its length. */
export const PLAY_MODES = Object.freeze(['quick', 'cup', 'trial', 'skins', 'hotseat']);

const PUZZLE_CALLS = ['draw', 'guard', 'take-out', 'freeze', 'hit-and-roll'];

const PUZZLE_ROWS = [
  ['button-draw', 'Button Draw', 'Draw the last stone onto the button and lie shot.'],
  ['centre-guard', 'Centre Guard', 'Park a centre guard in front of the shot rock.'],
  ['open-hit', 'Open Hit', 'Take the open rival stone out of the house.'],
  ['tight-freeze', 'Tight Freeze', 'Freeze tight to the rival stone without clearing it.'],
  ['roll-to-cover', 'Roll to Cover', 'Hit the rival stone and roll the shooter into the house.'],
  ['four-foot-draw', 'Four-Foot Draw', 'Draw into the four-foot and sit shot rock.'],
  ['high-guard', 'High Guard', 'Set a high guard on the centre line.'],
  ['peel-the-shot', 'Peel the Shot', 'Remove the shot rock and leave the house to your side.'],
  ['nose-freeze', 'Nose Freeze', 'Freeze on the nose of the rival counter.'],
  ['hit-and-stay', 'Hit and Stay', 'Promote a hit and keep the shooter in the rings.'],
  ['come-to-button', 'Come to Button', 'Draw around the traffic and finish on the button.'],
  ['corner-guard', 'Corner Guard', 'Hide a corner guard in front of the house.'],
  ['clear-the-house', 'Clear the House', 'Clear the rival counter out of the rings.'],
  ['bite-freeze', 'Bite Freeze', 'Bite onto the rival stone and stay in the house.'],
  ['roll-in', 'Roll In', 'Catch a piece of the rival stone and roll in.'],
  ['soft-draw', 'Soft Draw', 'Draw soft and steal the shot rock.'],
  ['long-guard', 'Long Guard', 'Throw a long guard that still holds the lane.'],
  ['take-the-counter', 'Take the Counter', 'Take out the counting rival stone.'],
  ['side-freeze', 'Side Freeze', 'Freeze on the side of the rival stone.'],
  ['wick-and-roll', 'Wick and Roll', 'Wick the rival stone and roll to cover.'],
  ['last-draw', 'Last Draw', 'The last draw: sit closer than every rival stone.'],
  ['door-guard', 'Door Guard', 'Guard the door in front of a buried stone.'],
  ['runback-hit', 'Runback Hit', 'Hit the front rival stone through the house.'],
  ['button-freeze', 'Button Freeze', 'Freeze beside the stone that sits on the button.'],
];

function puzzleStone(id, team, x, y) {
  return {
    id,
    team,
    x: Math.round(x * 1000) / 1000,
    y: Math.round(y * 1000) / 1000,
  };
}

function puzzleLayout(index, callType, targetPoints) {
  const side = ((index % 8) - 3.5) * 0.09;
  const nudge = (index % 3) * 0.07 + index * 0.004;
  const tee = SHEET.teeX;
  const hog = SHEET.hogX;
  const stones = [];
  if (callType === 'draw') {
    stones.push(puzzleStone(1, 'bach', tee - 0.55 + nudge, 0.48 + side));
    if (targetPoints >= 2) stones.push(puzzleStone(2, 'hong', tee - 0.12, -0.22 + side * 0.4));
  } else if (callType === 'guard') {
    stones.push(puzzleStone(1, 'bach', tee + 0.1 + nudge, side * 0.4));
    stones.push(puzzleStone(2, 'hong', tee + 0.55, 0.6 - side));
  } else if (callType === 'take-out') {
    stones.push(puzzleStone(1, 'bach', tee - 0.26 + nudge, 0.18 + side));
    if (targetPoints >= 2) stones.push(puzzleStone(2, 'hong', tee - 0.04, -0.46));
    else stones.push(puzzleStone(2, 'bach', tee + 0.42, -0.34 + side * 0.3));
  } else if (callType === 'freeze') {
    stones.push(puzzleStone(1, 'bach', tee - 0.08 + nudge * 0.2, 0.3 + side));
    stones.push(puzzleStone(2, 'hong', hog + 1.3 + nudge, -0.16));
  } else {
    stones.push(puzzleStone(1, 'bach', tee - 0.18 + nudge * 0.3, 0.4 + side));
    stones.push(puzzleStone(2, 'hong', hog + 1.05 + nudge, -0.3));
    if (targetPoints >= 2) stones.push(puzzleStone(3, 'hong', tee + 0.12, -0.52));
  }
  return stones;
}

function cloneSeams(seams) {
  return (seams || []).map((seam) => ({
    id: seam.id,
    name: seam.name,
    points: (seam.points || []).map((point) => ({ x: point.x, y: point.y })),
  }));
}

/** 24 last-stone puzzles. Stones, seams and the hammer are real sheet data. */
export const LAST_STONE_PUZZLES = PUZZLE_ROWS.map((row, index) => {
  const callType = PUZZLE_CALLS[index % PUZZLE_CALLS.length];
  const hall = HALLS[index % HALLS.length].id;
  const rivalSkip = RIVAL_SKIPS[index % RIVAL_SKIPS.length].id;
  const hammer = index % 5 === 4 ? 'bach' : 'hong';
  const targetPoints = callType === 'guard' ? 0 : (index % 4 === 0 ? 2 : 1);
  const laid = puzzleLayout(index, callType, targetPoints);
  const stones = hammer === 'bach'
    ? laid.map((stone) => ({ ...stone, team: stone.team === 'bach' ? 'hong' : 'bach' }))
    : laid;
  return {
    id: `ls-${index + 1}-${row[0]}`,
    title: row[1],
    hall,
    rivalSkip,
    callType,
    goalDesc: row[2],
    targetPoints,
    stones,
    goldSeams: generateGoldSeams(index + 1, hall),
    hammer,
  };
});

export function getRealContentCounts(state) {
  const solved = state && Array.isArray(state.puzzlesSolved) ? state.puzzlesSolved : [];
  const cup = (state && (state.cup || state.tetCup)) || null;
  const roundNames = cup && Array.isArray(cup.roundNames) ? cup.roundNames : null;
  let cupRound = TET_STAGES.length - TET_STAGES.length;
  if (cup && Number.isFinite(cup.match)) cupRound = cup.match;
  else if (cup && Number.isFinite(cup.stage)) cupRound = cup.stage;
  return {
    puzzles: LAST_STONE_PUZZLES.length,
    puzzlesSolved: solved.length,
    skips: RIVAL_SKIPS.length,
    rinks: HALLS.length,
    halls: HALLS.length,
    clubs: TOUR_STOPS.length,
    cupRound,
    cupTotalRounds: roundNames ? roundNames.length : TET_STAGES.length,
    modes: PLAY_MODES.length,
  };
}

export function formatContentStrip(state) {
  const counts = getRealContentCounts(state);
  return `${counts.skips} SKIPS · ${counts.halls} HALLS · ${counts.puzzles} PUZZLES · TẾT CUP · 2P · DAILY`;
}

/** Load one of the 24 puzzles onto a live match. The human throws the last stone. */
export function startPuzzle(state, index) {
  if (!state || state.frozen) return state;
  const total = LAST_STONE_PUZZLES.length;
  const puzzleIndex = ((index | 0) % total + total) % total;
  const puzzle = LAST_STONE_PUZZLES[puzzleIndex];
  const hall = hallById(puzzle.hall);
  const owner = puzzle.hammer === 'bach' ? 'bach' : 'hong';
  if (!Array.isArray(state.puzzlesSolved)) state.puzzlesSolved = [];
  state.puzzleIndex = puzzleIndex;
  state.puzzle = {
    id: puzzle.id,
    title: puzzle.title,
    goalDesc: puzzle.goalDesc,
    targetPoints: puzzle.targetPoints,
    callType: puzzle.callType,
    rivalSkip: puzzle.rivalSkip,
    hall: puzzle.hall,
    hammer: puzzle.hammer,
  };
  if (state.gameMode !== 'hotseat') {
    state.gameMode = 'quick';
    state.mode = 'ai';
  }
  state.hallId = hall.id;
  state.hall = hall;
  state.personality = puzzle.rivalSkip;
  state.hammer = owner;
  state.thrower = owner;
  state.human = owner;
  state.phase = 'aim';
  state.end = state.end || 1;
  state.stonesThrown = SHEET.rocksPerEnd - 1;
  state.stones = puzzle.stones.map((stone) => ({
    id: stone.id,
    team: stone.team,
    x: stone.x,
    y: stone.y,
    vx: 0,
    vy: 0,
    spin: 1,
    handle: 0,
    r: SHEET.stoneR,
    alive: true,
    moving: false,
    crossedHog: true,
    out: null,
  }));
  state.nextId = state.stones.reduce((max, stone) => Math.max(max, stone.id), 0) + 1;
  state.goldSeams = cloneSeams(puzzle.goldSeams);
  state.delivery = null;
  state.sweeping = false;
  state.summary = null;
  state.measure = false;
  state.measureMode = false;
  state.aiPlan = null;
  state.pendingPlan = null;
  state.beforeStones = null;
  state.calledShot = null;
  state.endPlan = null;
  callShotForStone(state, owner, puzzle.callType);
  setActiveHall(hall, state.end, state.stonesThrown);
  state.message = `${puzzle.title}: ${puzzle.goalDesc} ${formatContentStrip(state)}`;
  return state;
}

/** Record a solved puzzle from the real score or a hit called shot. */
export function notePuzzleResult(state) {
  if (!state || !state.puzzle) return null;
  const owner = state.human || 'hong';
  const target = state.puzzle.targetPoints;
  const scored = scoreEnd(state.stones || []);
  let met = false;
  if (target > 0) met = scored.team === owner && scored.points >= target;
  else met = !!scored.blank || !scored.team || scored.team === owner;
  if (state.calledShot && state.calledShot.status === 'hit') met = true;
  if (!Array.isArray(state.puzzlesSolved)) state.puzzlesSolved = [];
  if (met && state.puzzlesSolved.indexOf(state.puzzle.id) < 0) {
    state.puzzlesSolved.push(state.puzzle.id);
  }
  state.puzzle.solved = met;
  return { solved: met, scored };
}
