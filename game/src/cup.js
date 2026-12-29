/** Lacquer Cup celebration after eight ends. */

import { PALETTE, SHEET } from './config.js';
import { noteStone } from './layout-log.js';
import { boardRows, drawHammerIcon } from './scoreboard.js';
import { drawStone } from './render-stones.js';
import { mulberry32 } from './random.js';
import { SANS, labelWidth, panel, roundRect, text } from './theme.js';

export const FINAL_HOUSE = { x: 828, y: 358, diameter: 214 };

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
  ctx.font = '700 46px ' + SANS;
  let size = 46;
  while (size > 28 && labelWidth(size, title) > 1000) {
    size -= 1;
    ctx.font = `700 ${size}px ${SANS}`;
  }
  const tw = labelWidth(size, title);
  const bx = 168;
  const by = 36;
  const bw = Math.min(1080, tw + 36);
  const bh = size + 28;
  paintConfetti(ctx, state, { x: bx, y: by, w: bw, h: bh });
  paintTrophy(ctx, 28, 10);
  roundRect(ctx, bx, by, bw, bh, 12);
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
  paintFinalHouse(ctx, state, FINAL_HOUSE.x, FINAL_HOUSE.y, FINAL_HOUSE.diameter);
  paintFinalScore(ctx, hong, bach);
  const stats = computeMatchStats(state);
  const lines = [
    `Draw accuracy ${stats.accuracy}%`,
    `Takeouts ${stats.takeouts}`,
    `Lacquer lanes used ${stats.lanes}`,
  ];
  for (let i = 0; i < lines.length; i++) text(ctx, lines[i], 800, 608 + i * 28, 22, PALETTE.ink, 'left');
}

function paintBigScore(ctx, state, x, y, w) {
  const rows = boardRows(state);
  const nameW = 248;
  const colW = (w - nameW) / 9;
  const teams = [['hong', 'HỒNG HẠC', '#D7263D'], ['bach', 'BẠCH NGỌC', '#1FA88B']];
  drawHammerIcon(ctx, x + 10, y + 12, 12);
  text(ctx, '🔨 = hammer', x + 24, y + 4, 13, PALETTE.ink, 'left');
  ctx.font = '700 16px ' + SANS;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.ink;
  for (let c = 0; c < 8; c++) {
    const cx = x + nameW + colW * c + colW / 2;
    ctx.fillText(String(c + 1), cx, y + 2);
  }
  ctx.fillText('TOTAL', x + nameW + colW * 8 + colW / 2, y + 2);
  for (let r = 0; r < 2; r++) {
    const base = y + 28 + r * 58;
    const hammerY = base + 8;
    const digitY = base + 38;
    ctx.fillStyle = teams[r][2];
    ctx.beginPath();
    ctx.arc(x + 14, digitY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    text(ctx, teams[r][1], x + 32, digitY - 12, 22, PALETTE.ink, 'left');
    for (let c = 0; c < 8; c++) {
      const row = rows[c];
      const cx = x + nameW + colW * c + colW / 2;
      if (row && row.hammer === teams[r][0]) drawHammerIcon(ctx, cx, hammerY, 12);
      const value = row ? (teams[r][0] === 'hong' ? row.hong : row.bach) : '';
      ctx.font = '700 28px ' + SANS;
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(value == null || value === '' ? '·' : String(value), cx, digitY);
    }
    const total = teams[r][0] === 'hong' ? state.totals.hong : state.totals.bach;
    ctx.font = '700 30px ' + SANS;
    ctx.fillStyle = PALETTE.lacquer;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(total), x + nameW + colW * 8 + colW / 2, digitY);
  }
}

function bracketRounds(state) {
  const results = (state.cup && state.cup.results) || [];
  const totals = state.totals || { hong: 0, bach: 0 };
  const known = {
    mai: ['MAI', 'drawer'],
    vang: ['LAN', 'gambler'],
    khoi: ['KHÓI', 'hitter'],
  };
  if (state.shotName === 'cup' || state.shotName === 'summary') {
    const mai = results.find((row) => row.skip === 'mai') || { hong: 0, bach: 0 };
    const vang = results.find((row) => row.skip === 'vang') || { hong: 0, bach: 0 };
    return [
      { round: 'R1', name: 'MAI', role: 'drawer', hong: mai.hong, bach: mai.bach },
      { round: 'R2', name: 'LAN', role: 'gambler', hong: vang.hong, bach: vang.bach },
      { round: 'FINAL', name: 'KHÓI', role: 'hitter', hong: totals.hong, bach: totals.bach },
    ];
  }
  const rounds = [];
  for (let i = 0; i < results.length && rounds.length < 3; i++) {
    const row = results[i];
    const who = known[row.skip] || [String(row.skip || 'SKIP').toUpperCase(), 'skip'];
    const label = rounds.length === 2 || (i === results.length - 1 && state.phase === 'over') ? 'FINAL' : (rounds.length === 0 ? 'R1' : 'R2');
    rounds.push({ round: label, name: who[0], role: who[1], hong: row.hong, bach: row.bach });
  }
  if (!rounds.length) {
    const rival = known[state.personality] || ['KHÓI', 'hitter'];
    rounds.push({ round: 'FINAL', name: rival[0], role: rival[1], hong: totals.hong, bach: totals.bach });
  }
  return rounds;
}

function paintBracket(ctx, state, x, y, w, h) {
  const rounds = bracketRounds(state);
  const champW = 124;
  const conn = 18;
  const n = rounds.length;
  const colW = Math.max(120, Math.floor((w - champW - conn * n) / n));
  const boxH = 64;
  const gap = 8;
  const pairH = boxH * 2 + gap;
  const topY = y + Math.max(22, Math.floor((h - pairH) / 2));
  const botY = topY + boxH + gap;
  for (let i = 0; i < n; i++) {
    const sx = x + i * (colW + conn);
    const pair = orderedPair(rounds[i]);
    text(ctx, rounds[i].round, sx, topY - 22, 15, PALETTE.ink, 'left');
    scoreBox(ctx, sx, topY, colW, boxH, true, pair[0]);
    scoreBox(ctx, sx, botY, colW, boxH, false, pair[1]);
    const fromX = sx + colW;
    const toX = i === n - 1 ? x + n * (colW + conn) : sx + colW + conn;
    advance(ctx, fromX, topY + boxH / 2, toX, topY + boxH / 2, botY + boxH / 2);
  }
  const champX = x + n * (colW + conn);
  const champH = pairH;
  roundRect(ctx, champX, topY, champW, champH, 12);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2A0E0A';
  ctx.stroke();
  ctx.save();
  ctx.translate(champX + champW / 2 - 26, topY + 4);
  ctx.scale(0.4, 0.4);
  paintTrophy(ctx, 0, 0);
  ctx.restore();
  text(ctx, 'CHAMPION', champX + champW / 2, topY + champH - 24, 14, '#2A0E0A', 'center');
}

function orderedPair(round) {
  const hong = { name: 'HỒNG HẠC', role: '', score: round.hong, team: 'hong' };
  const opp = { name: round.name, role: round.role, score: round.bach, team: 'bach' };
  if ((round.bach || 0) > (round.hong || 0)) return [opp, hong];
  return [hong, opp];
}

function scoreBox(ctx, x, y, w, h, gold, side) {
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = gold ? '#F2D16B' : '#FFF8EC';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = gold ? '#8A6A12' : '#2A0E0A';
  ctx.stroke();
  const pip = side.team === 'bach' ? '#1FA88B' : '#D7263D';
  ctx.beginPath();
  ctx.arc(x + 16, y + h / 2, 8, 0, Math.PI * 2);
  ctx.fillStyle = pip;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const nameY = side.role ? y + 10 : y + (h - 16) / 2;
  text(ctx, side.name, x + 30, nameY, 14, PALETTE.ink, 'left');
  if (side.role) text(ctx, side.role, x + 30, y + 32, 12, '#5A3A28', 'left');
  text(ctx, String(side.score), x + w - 10, y + (h - 22) / 2, 22, PALETTE.lacquer, 'right');
}

function advance(ctx, x0, y0, x1, y1, yBot) {
  const mid = x0 + Math.max(8, Math.floor((x1 - x0) / 2));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#2A0E0A';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(mid, y0);
  ctx.lineTo(mid, y1);
  ctx.lineTo(x1, y1);
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0, yBot);
  ctx.stroke();
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(mid, y0);
  ctx.lineTo(mid, y1);
  ctx.lineTo(x1, y1);
  ctx.stroke();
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

function paintConfetti(ctx, state, titleBox) {
  const rand = mulberry32(((state && state.seed) || 1) + 404);
  ctx.save();
  for (let i = 0; i < 80; i++) {
    const x = 8 + rand() * 1264;
    const y = 6 + rand() * 86;
    const speck = 2 + rand() * 3.2;
    const tall = 0.55 + rand() * 0.7;
    const gold = rand() > 0.45;
    const onTrophy = x >= 16 && x <= 168 && y <= 148;
    const box = titleBox;
    const onTitle = box && x >= box.x - 6 && x <= box.x + box.w + 6 && y >= box.y - 6 && y <= box.y + box.h + 6;
    if (onTrophy || onTitle || y >= 94) continue;
    ctx.fillStyle = gold ? '#F2D16B' : '#C9A227';
    ctx.fillRect(x, y, speck, speck * tall);
  }
  ctx.restore();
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

function paintFinalScore(ctx, hong, bach) {
  const x = FINAL_HOUSE.x + FINAL_HOUSE.diameter + 18;
  const y = FINAL_HOUSE.y;
  ctx.fillStyle = '#5A1410';
  ctx.fillRect(x, y, 176, 34);
  text(ctx, 'FINAL', x + 12, y + 6, 16, '#F2D16B', 'left');
  const rows = [
    ['#D7263D', 'HỒNG HẠC', String(hong)],
    ['#1FA88B', 'BẠCH NGỌC', String(bach)],
  ];
  for (let i = 0; i < rows.length; i++) {
    const ry = y + 48 + i * 78;
    ctx.beginPath();
    ctx.arc(x + 16, ry + 16, 14, 0, Math.PI * 2);
    ctx.fillStyle = rows[i][0];
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    text(ctx, rows[i][1], x + 38, ry, 15, PALETTE.ink, 'left');
    text(ctx, rows[i][2], x + 38, ry + 22, 26, PALETTE.ink, 'left');
  }
  const bandY = y + 188;
  const bandH = 168;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, bandY, 176, bandH);
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, bandY, 176, bandH);
  ctx.strokeStyle = 'rgba(31, 95, 191, 0.55)';
  ctx.lineWidth = 2;
  for (let yy = bandY + 6; yy < bandY + bandH - 4; yy += 8) {
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x + 176, yy);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, bandY, 176, bandH);
  text(ctx, 'BEST SHOT', x + 10, bandY + 8, 13, PALETTE.ink, 'left');
  text(ctx, 'come-around', x + 10, bandY + 30, 16, PALETTE.lacquer, 'left');
  text(ctx, 'to the button', x + 10, bandY + 52, 15, PALETTE.ink, 'left');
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
  ctx.beginPath();
  ctx.rect(x - 8, y - 8, diameter + 16, diameter + 16);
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
