/** Shot 4: Vietnam tour map + 8-skip roster + Tết Cup 2027 celebration, progress, unlocks, stars and feats. */

import { PALETTE, SHEET } from './config.js';
import { noteBox, noteStone } from './layout-log.js';
import { drawStone } from './render-stones.js';
import { SANS, panel, roundRect, text } from './theme.js';
import { paintSkipCards, paintVietnamTour, tourSummary } from './vietnam-tour.js';
import { paintTetCup } from './tet-cup.js';

export const FINAL_HOUSE = { x: 946, y: 597, diameter: 180 };

export function computeMatchStats(state) {
  const stones = [];
  for (let i = 0; i < (state.stones || []).length; i++) {
    const stone = state.stones[i];
    if (stone.alive && !stone.moving) stones.push(stone);
  }
  let inHouse = 0;
  let best = null;
  for (let i = 0; i < stones.length; i++) {
    const meters = Math.hypot(stones[i].x - SHEET.teeX, stones[i].y);
    if (meters <= SHEET.houseR) inHouse += 1;
    if (!best || meters < best.meters) best = { meters, team: stones[i].team };
  }
  const tally = state.tally;
  const played = tally && (tally.draws + tally.takeouts) > 0;
  const accuracy = played
    ? (tally.draws ? Math.round((100 * tally.drawGood) / tally.draws) : 0)
    : (stones.length ? Math.round((100 * inHouse) / stones.length) : 0);
  const takeouts = played ? tally.takeouts : 0;
  const lanes = state.lanesUsed != null ? state.lanesUsed : (state.lanes || []).length;
  const call = played ? tally.bestCall : state.winningCall;
  const meters = played ? tally.bestMeters : best && best.meters;
  const progress = state.progress || {};
  return {
    accuracy,
    takeouts,
    lanes,
    feats: progress.feats || 0,
    featsTotal: progress.featsTotal || 18,
    trials: progress.trials || 0,
    trialsTotal: progress.trialsTotal || 36,
    knots: progress.knots != null ? progress.knots : (state.knots || []).length,
    best: bestPhrase(call, meters),
  };
}

function bestPhrase(call, meters) {
  if (meters == null) return 'Best: —';
  const name = String(call || '').toLowerCase();
  if (name.indexOf('come') >= 0 && meters <= SHEET.ring4) return 'Best: come-around → button';
  const nice = name ? `${name} ` : '';
  return `Best: ${nice}${meters.toFixed(2)} m`;
}

export function paintCup(ctx, state) {
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  const hong = state.totals ? state.totals.hong : 0;
  const bach = state.totals ? state.totals.bach : 0;
  // Title bar; left end stays clear for the hall badge pill.
  roundRect(ctx, 16, 14, 1248, 56, 12);
  ctx.fillStyle = '#5A1410';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  text(ctx, 'VIETNAM TOUR · TẾT CUP 2027', 292, 28, 30, '#F2D16B', 'left');
  const winner = hong === bach ? 'LEVEL' : hong > bach ? 'HỒNG HẠC' : 'BẠCH NGỌC';
  roundRect(ctx, 972, 24, 276, 36, 9);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#F2D16B';
  ctx.stroke();
  text(ctx, `${winner} ${hong}–${bach} · FINAL`, 1110, 32, 19, '#FFF8EC', 'center');
  // Left: the tour map, tall like the country.
  paintVietnamTour(ctx, state, { x: 16, y: 82, w: 392, h: 702 });
  // Right: 8 skip cards, Tết Cup panel, progress + final house.
  paintSkipCards(ctx, state, { x: 420, y: 82, w: 844, h: 288 });
  paintTetCup(ctx, state, { x: 420, y: 382, w: 844, h: 196 });
  panel(ctx, 420, 590, 500, 194);
  paintProgress(ctx, state, 438, 604, 464, 166);
  panel(ctx, 932, 590, 332, 194);
  paintFinalHouse(ctx, state, FINAL_HOUSE.x, FINAL_HOUSE.y, FINAL_HOUSE.diameter);
  paintFinalScore(ctx, hong, bach);
}

function paintProgress(ctx, state, x, y, w, h) {
  const sum = tourSummary(state);
  const stats = computeMatchStats(state);
  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'cup-stats' });
  text(ctx, 'TOUR PROGRESS', x, y, 20, PALETTE.ink, 'left');
  text(ctx, `${sum.starsTotal}/${sum.starsMax}★`, x + w, y - 2, 22, '#8C1D12', 'right');
  // Progress bar: stars earned across the five stops.
  roundRect(ctx, x, y + 30, w, 16, 8);
  ctx.fillStyle = '#EFE3D2';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const frac = sum.starsMax ? sum.starsTotal / sum.starsMax : 0;
  if (frac > 0) {
    roundRect(ctx, x + 2, y + 32, Math.max(14, (w - 4) * frac), 12, 6);
    ctx.fillStyle = '#D7263D';
    ctx.fill();
  }
  const chips = [
    [`STARS ${sum.starsTotal}/${sum.starsMax}`, '#B3261E'],
    [`FEATS ${sum.feats}/${sum.featsTotal}`, '#0E7A66'],
    [`TRIALS ${sum.trials}/${sum.trialsTotal}★`, '#7A3E9D'],
    [`UNLOCKS ${sum.unlocks}/${sum.unlocksTotal}`, '#8A6A12'],
  ];
  const chipW = (w - 24) / 4;
  chips.forEach(([label, color], i) => {
    const cx = x + i * (chipW + 8);
    roundRect(ctx, cx, y + 58, chipW, 34, 9);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.font = `700 14px ${SANS}`;
    ctx.fillStyle = '#FFF8EC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx + chipW / 2, y + 76);
  });
  text(ctx, `Draw ${stats.accuracy}% · Takeouts ${stats.takeouts} · Knots ${stats.knots}`,
    x, y + 106, 19, PALETTE.ink, 'left');
  text(ctx, stats.best, x, y + 134, 19, '#8C1D12', 'left');
}

function paintFinalScore(ctx, hong, bach) {
  const x = FINAL_HOUSE.x + FINAL_HOUSE.diameter + 12;
  const y = FINAL_HOUSE.y;
  text(ctx, 'FINAL', x, y + 2, 15, '#8C1D12', 'left');
  const rows = [
    ['#D7263D', 'HỒNG', String(hong)],
    ['#1FA88B', 'BẠCH', String(bach)],
  ];
  rows.forEach(([color, name, value], i) => {
    const ry = y + 30 + i * 62;
    ctx.beginPath();
    ctx.arc(x + 12, ry + 12, 11, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    text(ctx, name, x + 30, ry, 15, PALETTE.ink, 'left');
    text(ctx, value, x + 30, ry + 20, 26, PALETTE.ink, 'left');
  });
}

function paintFinalHouse(ctx, state, x, y, diameter) {
  noteBox('main', { l: x, t: y, r: x + diameter, b: y + diameter, kind: 'house' });
  const ppm = diameter / (SHEET.houseR * 2);
  const cx = x + diameter / 2;
  const cy = y + diameter / 2;
  ctx.save();
  ctx.fillStyle = '#F3F8FC';
  ctx.fillRect(x - 6, y - 6, diameter + 12, diameter + 12);
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue],
    [SHEET.ring8, '#FFFFFF'],
    [SHEET.ring4, PALETTE.houseRed],
    [SHEET.buttonR, '#FFFFFF'],
  ];
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, rings[i][0] * ppm, 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = PALETTE.houseLine;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - diameter / 2, cy);
  ctx.lineTo(cx + diameter / 2, cy);
  ctx.moveTo(cx, cy - diameter / 2);
  ctx.lineTo(cx, cy + diameter / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(x - 6, y - 6, diameter + 12, diameter + 12);
  ctx.clip();
  const stones = (state && state.stones) || [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive) continue;
    const sx = cx + (stone.x - SHEET.teeX) * ppm;
    const sy = cy - stone.y * ppm;
    const stoneR = Math.max(3, SHEET.stoneR * ppm);
    drawStone(ctx, sx, sy, stoneR, stone.team, stone.handle, 1);
    noteStone('main', { team: stone.team, x: sx, y: sy, r: stoneR, moving: false, delivered: false });
  }
  ctx.restore();
}
