/** Vietnam tour map: gold-outline country on deep red lacquer, route Cửu Long → Hà Nội → Đà Lạt → Huế → Hội An final, hall medallions with stars, position marker, 8-skip roster cards. */

import { RIVAL_SKIPS, hallById, skipById } from './data-skips.js';
import { mulberry32 } from './random.js';
import { SANS, roundRect, text } from './theme.js';
import { noteBox } from './layout-log.js';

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
