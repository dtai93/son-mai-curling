/** Lacquer Cup celebration after eight ends. */

import { PALETTE, SHEET, SKIPS } from './config.js';
import { mulberry32 } from './random.js';
import { boardRows, drawHammerIcon } from './scoreboard.js';
import { SANS, panel, text } from './theme.js';
import { winSeries } from './commentary.js';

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
  return { accuracy, takeouts, lanes, best: bestPhrase(call, meters) };
}

function bestPhrase(call, meters) {
  if (meters == null) return 'Best shot: —';
  const name = String(call || '').toLowerCase();
  if (name.indexOf('come') >= 0 && meters <= SHEET.ring4) return 'Best shot: come-around to button';
  const nice = name ? `${name} ` : '';
  return `Best shot: ${nice}${meters.toFixed(2)} m`;
}

export function paintCup(ctx, state) {
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillRect(0, 0, 1280, 800);
  const rng = mulberry32(state.seed || 1);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = i % 2 ? PALETTE.goldBright : PALETTE.gold;
    ctx.fillRect(rng() * 1280, rng() * 110, 6 + rng() * 8, 4 + rng() * 6);
  }
  const hong = state.totals ? state.totals.hong : 0;
  const bach = state.totals ? state.totals.bach : 0;
  const winner = hong === bach ? 'LEVEL' : hong > bach ? 'HỒNG HẠC' : 'BẠCH NGỌC';
  const title = winner === 'LEVEL'
    ? `LEVEL AFTER EIGHT · ${hong}–${bach}`
    : `${winner} WINS THE LACQUER CUP · ${hong}–${bach}`;
  text(ctx, title, 640, 70, 40, PALETTE.lacquer, 'center');
  panel(ctx, 40, 140, 600, 260);
  paintBigScore(ctx, state, 56, 160, 568, 220);
  panel(ctx, 680, 140, 560, 260);
  text(ctx, 'WIN % BY END', 700, 156, 18, PALETTE.ink, 'left');
  paintMomentum(ctx, state, 710, 196, 500, 180);
  panel(ctx, 40, 420, 600, 220);
  text(ctx, 'LACQUER CUP', 56, 436, 22, PALETTE.ink, 'left');
  paintBracket(ctx, state, 56, 478);
  panel(ctx, 680, 420, 560, 220);
  const stats = computeMatchStats(state);
  const lines = [
    `Draw accuracy ${stats.accuracy}%`,
    `Takeouts ${stats.takeouts}`,
    `Lacquer lanes used ${stats.lanes}`,
    stats.best,
  ];
  for (let i = 0; i < lines.length; i++) text(ctx, lines[i], 704, 448 + i * 44, 22, PALETTE.ink, 'left');
}

function paintBigScore(ctx, state, x, y, w, h) {
  const rows = boardRows(state);
  const colW = (w - 150) / 9;
  const teams = [['hong', 'HỒNG HẠC', '#D7263D'], ['bach', 'BẠCH NGỌC', '#1FA88B']];
  for (let r = 0; r < 2; r++) {
    const cy = y + 70 + r * 80;
    ctx.fillStyle = teams[r][2];
    ctx.beginPath();
    ctx.arc(x + 10, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, teams[r][1], x + 24, cy - 14, 18, PALETTE.ink, 'left');
    ctx.font = `700 30px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < 8; c++) {
      const row = rows[c];
      const cx = x + 160 + colW * c + colW / 2;
      const value = row ? (teams[r][0] === 'hong' ? row.hong : row.bach) : '';
      ctx.fillStyle = PALETTE.ink;
      ctx.fillText(value == null || value === '' ? '·' : String(value), cx, cy);
      if (row && row.hammer === teams[r][0]) drawHammerIcon(ctx, cx, cy - 28, 14);
    }
    const total = teams[r][0] === 'hong' ? state.totals.hong : state.totals.bach;
    ctx.fillStyle = PALETTE.lacquer;
    ctx.fillText(String(total), x + 160 + colW * 8 + colW / 2, cy);
  }
}

function paintMomentum(ctx, state, x, y, w, h) {
  const series = winSeries(state);
  strokeSeries(ctx, series.hong, x, y, w, h, '#D7263D');
  strokeSeries(ctx, series.bach, x, y, w, h, '#1FA88B');
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `700 14px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const n = Math.max(series.hong.length, 8);
  for (let i = 0; i < n; i++) ctx.fillText(String(i + 1), x + (w * i) / Math.max(1, n - 1), y + h + 4);
}

function strokeSeries(ctx, line, x, y, w, h, color) {
  if (!line || line.length < 2) return;
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  for (let i = 0; i < line.length; i++) {
    const px = x + (w * i) / Math.max(1, line.length - 1);
    const py = y + h - ((line[i] - 8) / 84) * h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function paintBracket(ctx, state, x, y) {
  const roles = { draw: 'drawer', peel: 'hitter', hammer: 'hammer' };
  const results = (state.cup && state.cup.results) || [];
  for (let i = 0; i < SKIPS.length; i++) {
    const skip = SKIPS[i];
    const cx = x + 20 + i * 180;
    const won = results.some((row) => row.skip === skip.id && row.winner === 'hong') || (state.personality === skip.id && state.totals && state.totals.hong > state.totals.bach);
    ctx.beginPath();
    ctx.arc(cx + 32, y + 32, 32, 0, Math.PI * 2);
    ctx.fillStyle = won ? PALETTE.goldBright : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = won ? PALETTE.gold : PALETTE.lacquer;
    ctx.stroke();
    ctx.fillStyle = '#F4D2B0';
    ctx.beginPath();
    ctx.arc(cx + 32, y + 26, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(cx + 27, y + 24, 2, 0, Math.PI * 2);
    ctx.arc(cx + 37, y + 24, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx + 32, y + 29, 4, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.fillStyle = PALETTE.lacquer;
    ctx.fillRect(cx + 22, y + 40, 20, 16);
    const name = skip.name.replace('Skip ', '').toUpperCase();
    text(ctx, `${name} · ${roles[skip.style] || skip.style}`, cx - 10, y + 78, 16, PALETTE.ink, 'left');
    if (i < 2 && won) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + 66, y + 32);
      ctx.lineTo(cx + 150, y + 32);
      ctx.stroke();
    }
  }
}
