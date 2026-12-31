/** Lacquer Cup celebration after eight ends. */

import { PALETTE, SHEET } from './config.js';
import { noteBox, noteStone } from './layout-log.js';
import { boardRows } from './scoreboard.js';
import { drawStone } from './render-stones.js';
import { mulberry32 } from './random.js';
import { SANS, labelWidth, panel, roundRect, text } from './theme.js';
import * as players from './render-players.js';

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
  // F4: short enough for at most 2 lines in the best-shot card.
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
  ctx.save();
  ctx.translate(36, 8);
  ctx.scale(0.78, 0.78);
  paintTrophy(ctx, 0, 0);
  ctx.restore();
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fillStyle = '#5A1410';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  text(ctx, title, bx + 16, by + 10, size, '#F2D16B', 'left');
  panel(ctx, 24, 118, 1232, 214);
  paintBigScore(ctx, state, 40, 132, 1200, 186);
  // Ladder narrowed so 3 big skip portrait cards sit next to it (F1).
  panel(ctx, 24, 344, 560, 432);
  text(ctx, '8-SKIP CHAMPIONSHIP LADDER', 40, 354, 21, PALETTE.ink, 'left');
  text(ctx, '4 LACQUER HALLS · CỬU LONG · HÀ NỘI · ĐÀ LẠT · HUẾ', 40, 380, 13, '#5A3A28', 'left');
  paintLadder(ctx, state, 40, 404, 528, 356);
  panel(ctx, 596, 344, 176, 432);
  paintPortraits(ctx, state, 608, 356, 152, 408);
  panel(ctx, 784, 344, 472, 432);
  paintFinalHouse(ctx, state, FINAL_HOUSE.x, FINAL_HOUSE.y, FINAL_HOUSE.diameter);
  paintFinalScore(ctx, hong, bach);
  const stats = computeMatchStats(state);
  const lines = [
    `Draw ${stats.accuracy}%`,
    `Takeouts ${stats.takeouts}`,
    `Feats ${stats.feats}/${stats.featsTotal}`,
    `Trials ${stats.trials}/${stats.trialsTotal}★`,
    `Knots ${stats.knots}`,
  ];
  noteBox('main', { l: 800, t: 604, r: 1048, b: 604 + lines.length * 28, kind: 'cup-stats' });
  for (let i = 0; i < lines.length; i++) text(ctx, lines[i], 800, 608 + i * 28, 22, PALETTE.ink, 'left');
}

function paintBigScore(ctx, state, x, y, w, h) {
  const rows = boardRows(state);
  const nameW = 248;
  const colW = (w - nameW) / 9;
  const teams = [['hong', 'HỒNG HẠC', '#D7263D'], ['bach', 'BẠCH NGỌC', '#1FA88B']];
  drawHammerMarker(ctx, x + 9, y + 10);
  text(ctx, '= hammer', x + 21, y + 3, 13, PALETTE.ink, 'left');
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
    const digitY = y + h / 2 - 17 + r * 80;
    ctx.fillStyle = teams[r][2];
    ctx.beginPath();
    ctx.arc(x + 14, digitY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    text(ctx, teams[r][1], x + 32, digitY - 12, 23, PALETTE.ink, 'left');
    for (let c = 0; c < 8; c++) {
      const row = rows[c];
      const cx = x + nameW + colW * c + colW / 2;
      if (row && row.hammer === teams[r][0]) drawHammerMarker(ctx, cx - 30, digitY);
      const value = row ? (teams[r][0] === 'hong' ? row.hong : row.bach) : '';
      ctx.font = '700 32px ' + SANS;
      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(value == null || value === '' ? '·' : String(value), cx, digitY);
    }
    const total = teams[r][0] === 'hong' ? state.totals.hong : state.totals.bach;
    ctx.font = '700 34px ' + SANS;
    ctx.fillStyle = PALETTE.lacquer;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(total), x + nameW + colW * 8 + colW / 2, digitY);
  }
}

// Small gold hammer, about 13px across, centred on (cx, cy): a diagonal
// handle with a perpendicular head, drawn with paths (no glyph/emoji).
function drawHammerMarker(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.85, 0.85);
  ctx.lineJoin = 'round';
  // Handle, running from lower-left up to the head.
  ctx.beginPath();
  ctx.moveTo(-5.2, 3.8);
  ctx.lineTo(-2.8, 6.2);
  ctx.lineTo(4.2, -0.8);
  ctx.lineTo(1.8, -3.2);
  ctx.closePath();
  ctx.fillStyle = '#A67C1A';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#7A5A10';
  ctx.stroke();
  // Head, perpendicular to the handle at its top end.
  ctx.beginPath();
  ctx.moveTo(8.8, -1.0);
  ctx.lineTo(6.0, 1.8);
  ctx.lineTo(-1.8, -6.0);
  ctx.lineTo(1.0, -8.8);
  ctx.closePath();
  ctx.fillStyle = '#E3B93B';
  ctx.fill();
  ctx.strokeStyle = '#8A6A12';
  ctx.stroke();
  ctx.restore();
}

/** The 8 rival skips and their lacquer halls. Live play reads
 * state.cup.ladder (tournament progress); the fallback rebuilds the
 * ladder from the cup results and final score so a finished cup always
 * shows all eight names across Cửu Long, Hà Nội, Đà Lạt and Huế. */
function ladderRows(state) {
  const staged = state.cup && state.cup.ladder;
  if (Array.isArray(staged) && staged.length) return staged.slice(0, 8);
  const results = (state.cup && state.cup.results) || [];
  const totals = state.totals || { hong: 0, bach: 0 };
  const bySkip = {};
  for (let i = 0; i < results.length; i++) bySkip[results[i].skip] = results[i];
  const roster = [
    ['mai', 'MAI', 'Cửu Long'], ['lan', 'LAN', 'Hà Nội'],
    ['khoi', 'KHÓI', 'Huế'], ['binh', 'BÌNH', 'Đà Lạt'],
    ['tung', 'TÙNG', 'Cửu Long'], ['ngoc', 'NGỌC', 'Hà Nội'],
    ['hung', 'HÙNG', 'Đà Lạt'], ['son', 'SƠN', 'Huế'],
  ];
  return roster.map(([skip, name, hall]) => {
    if (skip === state.personality) {
      return { skip, name, hall, result: `FINAL ${totals.hong}–${totals.bach}` };
    }
    const row = bySkip[skip] || (skip === 'lan' ? bySkip.vang : null);
    if (row) return { skip, name, hall, result: `W ${row.hong}–${row.bach}` };
    return { skip, name, hall, result: 'OUT' };
  });
}

function paintLadder(ctx, state, x, y, w, h) {
  const rows = ladderRows(state);
  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'cup-ladder' });
  const rowH = Math.floor(h / 8);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const ry = y + i * rowH;
    const final = /FINAL/.test(row.result || '');
    const beaten = /^W /.test(row.result || '');
    roundRect(ctx, x, ry + 3, w, rowH - 6, 10);
    ctx.fillStyle = final ? '#F2D16B' : beaten ? '#FFF8EC' : '#EFE3D2';
    ctx.fill();
    ctx.lineWidth = final ? 3 : 1.5;
    ctx.strokeStyle = final ? '#8A6A12' : '#C9A227';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 24, ry + rowH / 2, 11, 0, Math.PI * 2);
    ctx.fillStyle = final || beaten ? '#1FA88B' : '#8A8F96';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    text(ctx, row.name, x + 48, ry + rowH / 2 - 11, 20, PALETTE.ink, 'left');
    text(ctx, row.hall, x + 190, ry + rowH / 2 - 10, 17, '#5A3A28', 'left');
    text(ctx, row.result || '', x + w - 16, ry + rowH / 2 - 11, 19, final ? PALETTE.lacquer : PALETTE.ink, 'right');
  }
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
  const bandW = 184;
  ctx.fillStyle = '#FFFFF0';
  ctx.fillRect(x, bandY, bandW, bandH);
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, bandY, bandW, bandH);
  // F4: 'Best: come-around → button' on at most 2 lines, inside card.
  noteBox('main', { l: x, t: bandY, r: x + bandW, b: bandY + bandH, kind: 'cup-best' });
  text(ctx, 'Best: come-around', x + 12, bandY + 52, 16, PALETTE.ink, 'left');
  text(ctx, '→ button', x + 12, bandY + 78, 16, PALETTE.lacquer, 'left');
}

function paintFinalHouse(ctx, state, x, y, diameter) {
  // Recorded for shots-check so the cup stones can be checked against
  // the house they were painted in. No visual change.
  noteBox('main', { l: x, t: y, r: x + diameter, b: y + diameter, kind: 'house' });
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


/** F1: 2-3 big readable skip portrait cards next to the ladder.
 * Uses drawSkipPortrait from render-players.js when it lands
 * (ctx, cx, cy, { team, stoneD, angle, phase, name, hall }); the local
 * bust below is the same size/pose until then. */
function paintPortraits(ctx, state, x, y, w, h) {
  const rows = ladderRows(state).slice(0, 3);
  const gap = 8;
  const cardH = Math.floor((h - gap * (rows.length - 1)) / rows.length);
  const accents = ['#B3261E', '#0E7A66', '#8A6A12'];
  for (let i = 0; i < rows.length; i++) {
    const cy = y + i * (cardH + gap);
    const final = /FINAL/.test(rows[i].result || '');
    roundRect(ctx, x, cy, w, cardH, 12);
    ctx.fillStyle = final ? '#F2D16B' : '#FFF8EC';
    ctx.fill();
    ctx.lineWidth = final ? 3 : 2;
    ctx.strokeStyle = final ? '#8A6A12' : '#C9A227';
    ctx.stroke();
    noteBox('main', { l: x, t: cy, r: x + w, b: cy + cardH, kind: 'portrait' });
    const cx = x + w / 2;
    const bustY = cy + cardH / 2 - 14;
    if (typeof players.drawSkipPortrait === 'function') {
      players.drawSkipPortrait(ctx, cx, bustY, {
        team: 'bach', stoneD: 62, angle: 0, phase: i, width: 88,
        name: rows[i].name, hall: rows[i].hall,
      });
    } else {
      paintBust(ctx, cx, bustY, accents[i % accents.length], i);
    }
    text(ctx, rows[i].name, cx, cy + cardH - 30, 19, PALETTE.ink, 'center');
    text(ctx, rows[i].hall, cx, cy + cardH - 15, 11, '#5A3A28', 'center');
  }
}

/** Character bust: head, gold headband, lacquer jacket shoulders, broom. */
function paintBust(ctx, cx, cy, jacket, variant) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Broom held up beside the shoulder, head at the top.
  ctx.strokeStyle = '#8A6A12';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(34, 34);
  ctx.lineTo(52, -34);
  ctx.stroke();
  ctx.save();
  ctx.translate(54, -40);
  ctx.rotate(0.5);
  roundRect(ctx, -22, -7, 44, 14, 4);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();
  ctx.fillStyle = jacket;
  ctx.fillRect(-22, -2.5, 44, 5);
  ctx.restore();
  // Shoulders / jacket.
  ctx.beginPath();
  ctx.moveTo(-52, 44);
  ctx.quadraticCurveTo(-50, 8, -24, 2);
  ctx.lineTo(24, 2);
  ctx.quadraticCurveTo(50, 8, 52, 44);
  ctx.closePath();
  ctx.fillStyle = jacket;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, 44);
  ctx.stroke();
  // Neck + head.
  ctx.fillStyle = '#E8B98F';
  ctx.fillRect(-8, -14, 16, 18);
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.arc(0, -34, 27, 0, Math.PI * 2);
  ctx.fill();
  if (variant === 0) {
    ctx.beginPath();
    ctx.arc(0, -60, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#F4D2B0';
  ctx.beginPath();
  ctx.arc(0, -30, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2B1B12';
  ctx.stroke();
  // Hair cap + gold headband.
  ctx.fillStyle = '#2B1B12';
  ctx.beginPath();
  ctx.arc(0, -36, 24, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(0, -48, -24, -36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, -32, 24, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  // Simple readable face: eyes + smile.
  ctx.fillStyle = '#2B1B12';
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sgn * 9, -30, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#2B1B12';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, -22, 8, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.restore();
}
