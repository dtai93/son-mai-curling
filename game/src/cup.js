/** Lacquer Cup celebration after eight ends. */

import { PALETTE, SHEET, SKIPS } from './config.js';
import { mulberry32 } from './random.js';
import { boardRows, drawHammerIcon } from './scoreboard.js';
import { SANS, panel, roundRect, text } from './theme.js';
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
  const colW = (w - 160) / 9;
  const teams = [['hong', 'HỒNG HẠC', '#D7263D'], ['bach', 'BẠCH NGỌC', '#1FA88B']];
  ctx.font = `700 16px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.ink;
  for (let c = 0; c < 8; c++) {
    const cx = x + 168 + colW * c + colW / 2;
    ctx.fillText(String(c + 1), cx, y + 4);
  }
  ctx.fillText('TOTAL', x + 168 + colW * 8 + colW / 2, y + 4);
  for (let r = 0; r < 2; r++) {
    const cy = y + 78 + r * 70;
    ctx.fillStyle = teams[r][2];
    ctx.beginPath();
    ctx.arc(x + 10, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, teams[r][1], x + 24, cy - 12, 18, PALETTE.ink, 'left');
    ctx.font = `700 30px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < 8; c++) {
      const row = rows[c];
      const cx = x + 168 + colW * c + colW / 2;
      const value = row ? (teams[r][0] === 'hong' ? row.hong : row.bach) : '';
      ctx.fillStyle = PALETTE.ink;
      ctx.fillText(value == null || value === '' ? '·' : String(value), cx, cy);
      if (row && row.hammer === teams[r][0]) drawHammerIcon(ctx, cx, cy - 24, 16);
    }
    const total = teams[r][0] === 'hong' ? state.totals.hong : state.totals.bach;
    ctx.fillStyle = PALETTE.lacquer;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(total), x + 168 + colW * 8 + colW / 2, cy);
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
  const roles = { mai: 'drawer', khoi: 'hitter', vang: 'gambler' };
  const opps = [SKIPS[0], SKIPS[1], SKIPS[2]];
  const rounds = ['R1', 'R2', 'R3'];
  ctx.font = `700 14px ${SANS}`;
  let slotW = ctx.measureText('HỒNG HẠC').width + 40;
  const labels = opps.map((skip) => `${skip.name.replace('Skip ', '').toUpperCase()} · ${roles[skip.id]}`);
  for (let i = 0; i < labels.length; i++) slotW = Math.max(slotW, ctx.measureText(labels[i]).width + 8);
  const champW = ctx.measureText('CHAMPION').width + 28;
  const right = 620;
  const conn = Math.max(14, Math.floor((right - x - slotW * 3 - champW) / 3));
  const topH = 28;
  const botH = 36;
  const topY = y + 18;
  const botY = topY + topH + 22;
  for (let i = 0; i < 3; i++) {
    const sx = x + i * (slotW + conn);
    text(ctx, rounds[i], sx, y, 14, PALETTE.ink, 'left');
    slot(ctx, sx, topY, slotW, topH, true);
    teamPip(ctx, sx + 14, topY + topH / 2, 9);
    text(ctx, 'HỒNG HẠC', sx + 28, topY + 6, 14, PALETTE.ink, 'left');
    slot(ctx, sx, botY, slotW, botH, false);
    portrait(ctx, sx + 18, botY + botH / 2, 14, opps[i]);
    text(ctx, labels[i], sx, botY + botH + 3, 14, PALETTE.ink, 'left');
    const y1 = topY + topH / 2;
    const y2 = botY + botH / 2;
    const dest = sx + slotW + conn;
    const elbow = sx + slotW + Math.max(8, Math.floor(conn / 2));
    pairConnector(ctx, sx + slotW, y1, y2, elbow, dest, y1);
  }
  const champX = x + 3 * (slotW + conn);
  const champY = topY + topH / 2;
  roundRect(ctx, champX, champY - 16, champW, 32, 8);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  text(ctx, 'CHAMPION', champX + 12, champY - 8, 14, PALETTE.ink, 'left');
}

function slot(ctx, x, y, w, h, gold) {
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = gold ? PALETTE.goldBright : '#FFF8EC';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = gold ? PALETTE.gold : PALETTE.lacquer;
  ctx.stroke();
}

function teamPip(ctx, cx, cy, r) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.cinnabar;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
}

function pairConnector(ctx, xRight, yTop, yBot, elbow, destX, destY) {
  const mid = (yTop + yBot) / 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(xRight, yBot);
  ctx.lineTo(elbow, yBot);
  ctx.lineTo(elbow, mid);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(xRight, yTop);
  ctx.lineTo(destX, destY);
  ctx.moveTo(elbow, yTop);
  ctx.lineTo(elbow, mid);
  ctx.stroke();
}

function portrait(ctx, cx, cy, r, skip) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.stroke();
  const jersey = skip.id === 'khoi' ? '#1FA88B' : PALETTE.lacquer;
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.22, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.arc(cx - r * 0.16, cy - r * 0.28, Math.max(1, r * 0.08), 0, Math.PI * 2);
  ctx.arc(cx + r * 0.16, cy - r * 0.28, Math.max(1, r * 0.08), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.08, r * 0.18, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.fillStyle = jersey;
  ctx.fillRect(cx - r * 0.36, cy + r * 0.12, r * 0.72, r * 0.42);
  ctx.strokeStyle = PALETTE.gold;
  ctx.strokeRect(cx - r * 0.36, cy + r * 0.12, r * 0.72, r * 0.42);
}
