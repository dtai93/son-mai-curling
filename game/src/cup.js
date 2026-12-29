/** Lacquer Cup celebration after eight ends. */

import { PALETTE, SHEET, SKIPS } from './config.js';
import { boardRows, drawHammerIcon } from './scoreboard.js';
import { drawStone } from './render-stones.js';
import { SANS, panel, roundRect, text } from './theme.js';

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
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  const hong = state.totals ? state.totals.hong : 0;
  const bach = state.totals ? state.totals.bach : 0;
  const winner = hong === bach ? 'LEVEL' : hong > bach ? 'HỒNG HẠC' : 'BẠCH NGỌC';
  const title = winner === 'LEVEL'
    ? `LEVEL AFTER EIGHT · ${hong}–${bach}`
    : `${winner} WINS THE LACQUER CUP · ${hong}–${bach}`;
  paintTrophy(ctx, 28, 10);
  ctx.font = '700 46px ' + SANS;
  let size = 46;
  while (size > 44 && ctx.measureText(title).width > 1000) {
    size -= 1;
    ctx.font = `700 ${size}px ${SANS}`;
  }
  const tw = ctx.measureText(title).width;
  const bx = 168;
  const by = 36;
  roundRect(ctx, bx, by, Math.min(1080, tw + 36), size + 28, 12);
  ctx.fillStyle = '#5A1410';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  text(ctx, title, bx + 16, by + 10, size, '#F2D16B', 'left');
  panel(ctx, 24, 156, 1232, 176);
  paintBigScore(ctx, state, 40, 168, 1200, 152);
  panel(ctx, 24, 344, 748, 388);
  text(ctx, 'LACQUER CUP', 40, 354, 22, PALETTE.ink, 'left');
  paintBracket(ctx, state, 40, 386, 708, 328);
  panel(ctx, 784, 344, 472, 388);
  paintFinalHouse(ctx, state, 828, 358, 214);
  const stats = computeMatchStats(state);
  const lines = [
    `Draw accuracy ${stats.accuracy}%`,
    `Takeouts ${stats.takeouts}`,
    `Lacquer lanes used ${stats.lanes}`,
    stats.best,
  ];
  for (let i = 0; i < lines.length; i++) text(ctx, lines[i], 800, 608 + i * 28, 22, PALETTE.ink, 'left');
}

function paintBigScore(ctx, state, x, y, w) {
  const rows = boardRows(state);
  const nameW = 230;
  const colW = (w - nameW) / 9;
  const teams = [['hong', 'HỒNG HẠC', '#D7263D'], ['bach', 'BẠCH NGỌC', '#1FA88B']];
  ctx.font = '700 22px ' + SANS;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.ink;
  for (let c = 0; c < 8; c++) {
    const cx = x + nameW + colW * c + colW / 2;
    ctx.fillText(String(c + 1), cx, y);
  }
  ctx.fillText('TOTAL', x + nameW + colW * 8 + colW / 2, y);
  for (let r = 0; r < 2; r++) {
    const cy = y + 62 + r * 52;
    ctx.fillStyle = teams[r][2];
    ctx.beginPath();
    ctx.arc(x + 14, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    text(ctx, teams[r][1], x + 34, cy - 14, 26, PALETTE.ink, 'left');
    for (let c = 0; c < 8; c++) {
      const row = rows[c];
      const cx = x + nameW + colW * c + colW / 2;
      const value = row ? (teams[r][0] === 'hong' ? row.hong : row.bach) : '';
      if (row && row.hammer === teams[r][0]) drawHammerIcon(ctx, cx, cy - 28, 20);
      ctx.font = '700 32px ' + SANS;
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(value == null || value === '' ? '·' : String(value), cx, cy);
    }
    const total = teams[r][0] === 'hong' ? state.totals.hong : state.totals.bach;
    ctx.font = '700 36px ' + SANS;
    ctx.fillStyle = PALETTE.lacquer;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(total), x + nameW + colW * 8 + colW / 2, cy);
  }
}

function paintBracket(ctx, state, x, y, w, h) {
  const roles = { mai: 'drawer', khoi: 'hitter', vang: 'gambler' };
  const opps = [SKIPS[0], SKIPS[1], SKIPS[2]];
  const rounds = ['R1', 'R2', 'R3'];
  const labels = opps.map((skip) => `${skip.name.replace('Skip ', '').toUpperCase()} · ${roles[skip.id] || 'skip'}`);
  const slotH = Math.max(72, Math.min(84, Math.floor((h - 36) * 0.42)));
  const champW = 150;
  const conn = 36;
  const slotW = Math.max(150, Math.min(176, Math.floor((w - champW - conn * 3) / 3)));
  const topY = y + 30;
  const botY = y + h - slotH;
  ctx.font = `700 22px ${SANS}`;
  let nameSize = 22;
  while (nameSize > 16 && ctx.measureText('HỒNG HẠC').width > slotW - 52) nameSize -= 1;
  let oppSize = 20;
  ctx.font = `700 ${oppSize}px ${SANS}`;
  for (let i = 0; i < labels.length; i++) {
    while (oppSize > 16 && ctx.measureText(labels[i]).width > slotW - 24) oppSize -= 1;
  }
  for (let i = 0; i < 3; i++) {
    const sx = x + i * (slotW + conn);
    text(ctx, rounds[i], sx, y, 20, PALETTE.ink, 'left');
    slot(ctx, sx, topY, slotW, slotH, true);
    teamPip(ctx, sx + 20, topY + slotH / 2, 11);
    text(ctx, 'HỒNG HẠC', sx + 38, topY + (slotH - nameSize) / 2 - 2, nameSize, PALETTE.ink, 'left');
    slot(ctx, sx, botY, slotW, slotH, false);
    text(ctx, labels[i], sx + 12, botY + (slotH - oppSize) / 2 - 2, oppSize, PALETTE.ink, 'left');
    const y1 = topY + slotH / 2;
    const y2 = botY + slotH / 2;
    const dest = sx + slotW + conn;
    pairConnector(ctx, sx + slotW, y1, y2, dest, y1);
  }
  const champX = x + 3 * (slotW + conn);
  const champY = topY;
  roundRect(ctx, champX, champY, champW, slotH, 16);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2A0E0A';
  ctx.stroke();
  text(ctx, 'CHAMPION', champX + 14, champY + (slotH - 20) / 2 - 2, 20, '#2A0E0A', 'left');
}

function slot(ctx, x, y, w, h, gold) {
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = gold ? PALETTE.goldBright : '#FFF8EC';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = gold ? '#8A6A12' : '#2A0E0A';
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

function pairConnector(ctx, xRight, yTop, yBot, destX, destY) {
  const elbow = xRight + Math.max(12, Math.floor((destX - xRight) / 2));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#2A0E0A';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(xRight, yTop);
  ctx.lineTo(elbow, yTop);
  ctx.lineTo(elbow, yBot);
  ctx.lineTo(xRight, yBot);
  ctx.moveTo(elbow, yTop);
  ctx.lineTo(destX, destY);
  ctx.stroke();
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(xRight, yTop);
  ctx.lineTo(elbow, yTop);
  ctx.lineTo(destX, destY);
  ctx.stroke();
}

function paintTrophy(ctx, x, y) {
  const cx = x + 62;
  ctx.save();
  ctx.strokeStyle = '#8A6A12';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - 40, y + 52, 20, Math.PI * 0.55, Math.PI * 1.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 40, y + 52, 20, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  const bowl = ctx.createLinearGradient(cx - 44, y + 8, cx + 44, y + 90);
  bowl.addColorStop(0, '#FFF3C4');
  bowl.addColorStop(0.4, '#F2D16B');
  bowl.addColorStop(0.75, '#C9A227');
  bowl.addColorStop(1, '#7A5A10');
  ctx.fillStyle = bowl;
  ctx.beginPath();
  ctx.moveTo(cx - 38, y + 22);
  ctx.quadraticCurveTo(cx - 52, y + 74, cx - 20, y + 86);
  ctx.lineTo(cx + 20, y + 86);
  ctx.quadraticCurveTo(cx + 52, y + 74, cx + 38, y + 22);
  ctx.quadraticCurveTo(cx, y + 8, cx - 38, y + 22);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#FFF6D0';
  ctx.beginPath();
  ctx.ellipse(cx, y + 24, 38, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8A6A12';
  ctx.stroke();
  ctx.fillStyle = '#E0B84A';
  ctx.fillRect(cx - 7, y + 86, 14, 18);
  const base = ctx.createLinearGradient(cx - 46, y + 104, cx + 46, y + 132);
  base.addColorStop(0, '#7A5A10');
  base.addColorStop(0.5, '#F2D16B');
  base.addColorStop(1, '#7A5A10');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(cx - 16, y + 104);
  ctx.lineTo(cx + 16, y + 104);
  ctx.lineTo(cx + 44, y + 130);
  ctx.lineTo(cx - 44, y + 130);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5A1410';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function paintFinalHouse(ctx, state, x, y, diameter) {
  const ppm = diameter / (SHEET.houseR * 2);
  const cx = x + diameter / 2;
  const cy = y + diameter / 2;
  ctx.save();
  ctx.fillStyle = '#F3F8FC';
  ctx.fillRect(x - 8, y - 8, diameter + 16, diameter + 16);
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
  const stones = (state && state.stones) || [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone.alive) continue;
    const sx = cx + (stone.x - SHEET.teeX) * ppm;
    const sy = cy - stone.y * ppm;
    drawStone(ctx, sx, sy, 32, stone.team, stone.handle, 1);
  }
  ctx.restore();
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
