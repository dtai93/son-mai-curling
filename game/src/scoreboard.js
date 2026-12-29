/** End-by-end line score, hammer markers, and the match totals. */

import { HALL, PALETTE, SHEET, TEAMS, otherTeam } from './config.js';

const SERIF = '"Palatino Linotype", Palatino, "Times New Roman", serif';
const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function renderScoreboard(ctx, state, view) {
  const { W, top } = view;
  roundPath(ctx, 8, 4, W - 16, top - 8, 10);
  ctx.fillStyle = 'rgba(13, 7, 6, 0.92)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 22px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(HALL.title, 20, 22);
  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = 'rgba(255, 236, 190, 0.92)';
  const tag = 'Gold-leaf lanes remember every sweep — they bend the next stone';
  const tagMax = W - 430;
  const tagW = ctx.measureText(tag).width;
  ctx.save();
  if (tagW > tagMax) {
    ctx.translate(300, 22);
    ctx.scale(tagMax / tagW, 1);
    ctx.fillText(tag, 0, 0);
  } else ctx.fillText(tag, 300, 22);
  ctx.restore();

  const rows = boardRows(state);
  const totals = sumRows(rows);
  const hammer = shownHammer(state);
  const rowY = 40;
  const rowH = top - 48;
  paintSide(ctx, 16, rowY, 'hong', totals.hong, state, true);
  paintSide(ctx, W - 16, rowY, 'bach', totals.bach, state, false);
  paintEnds(ctx, state, view, rows, hammer, rowY, rowH);
}

function rocksLeft(state, id) {
  let remain = remainingRocks(state, id);
  if (state.lastStone) remain = id === 'hong' ? 1 : 0;
  return remain;
}

function paintSide(ctx, x, y, id, score, state, left) {
  const team = TEAMS[id];
  const remain = rocksLeft(state, id);
  ctx.textAlign = left ? 'left' : 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `700 16px ${SANS}`;
  ctx.fillStyle = team.lacquer;
  ctx.fillText(team.name, x, y + 8);
  ctx.font = `700 28px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(String(score), left ? x + 118 : x - 118, y + 10);
  ctx.font = `700 16px ${SANS}`;
  ctx.fillStyle = '#fff6d4';
  const label = `LEFT ${remain}`;
  ctx.fillText(label, left ? x + 156 : x - 156, y + 10);
  const pipY = y + 28;
  const start = left ? x + 4 : x - 4 - 7 * 14;
  for (let i = 0; i < SHEET.rocksPerTeam; i++) {
    const used = i < SHEET.rocksPerTeam - remain;
    const last = !used && remain === 1 && i === SHEET.rocksPerTeam - 1;
    ctx.beginPath();
    ctx.arc(start + i * 14, pipY, last ? 6 : 4.6, 0, Math.PI * 2);
    ctx.fillStyle = used ? 'rgba(244, 212, 130, 0.2)' : team.lacquer;
    ctx.fill();
    ctx.strokeStyle = last ? '#fff1c2' : PALETTE.gold;
    ctx.lineWidth = last ? 2 : 1;
    ctx.stroke();
  }
}

function paintEnds(ctx, state, view, rows, hammer, y, h) {
  const cols = SHEET.ends;
  const boxW = 36;
  const gap = 4;
  const gridW = cols * boxW + (cols - 1) * gap;
  const x0 = view.W / 2 - gridW / 2;
  const team = TEAMS[hammer] || TEAMS.bach;
  const badge = state.matchFinal
    ? 'CUP'
    : state.lastStone
      ? 'LAST STONE'
      : state.phase === 'summary'
        ? 'NEXT'
        : `END ${state.end}`;
  ctx.font = `700 14px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(badge, x0, y + 4);
  ctx.fillStyle = team.lacquer;
  ctx.fillText(team.short, x0 + 108, y + 4);
  const boxY = y + 16;
  const boxH = Math.max(22, h - 18);
  for (let i = 0; i < cols; i++) {
    const x = x0 + i * (boxW + gap);
    const current = i + 1 === state.end && !state.matchFinal;
    ctx.fillStyle = current ? 'rgba(244, 212, 130, 0.95)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, boxY, boxW, boxH);
    ctx.strokeStyle = current ? '#fff1c2' : 'rgba(216, 168, 78, 0.45)';
    ctx.lineWidth = current ? 1.6 : 1;
    ctx.strokeRect(x, boxY, boxW, boxH);
    const row = rows[i];
    ctx.textAlign = 'center';
    ctx.font = `700 18px ${SANS}`;
    if (row && !row.blank && row.hong) {
      ctx.fillStyle = PALETTE.cinnabar;
      ctx.fillText(String(row.hong), x + boxW / 2, boxY + boxH / 2 + 1);
    } else if (row && !row.blank && row.bach) {
      ctx.fillStyle = PALETTE.jadeBright;
      ctx.fillText(String(row.bach), x + boxW / 2, boxY + boxH / 2 + 1);
    } else if (row && row.blank) {
      ctx.fillStyle = 'rgba(244, 236, 224, 0.75)';
      ctx.fillText('0', x + boxW / 2, boxY + boxH / 2 + 1);
    } else {
      ctx.font = `700 16px ${SANS}`;
      ctx.fillStyle = current ? '#2a160c' : 'rgba(244, 212, 130, 0.7)';
      ctx.fillText(String(i + 1), x + boxW / 2, boxY + boxH / 2 + 1);
    }
    if (row && row.hammer) {
      ctx.fillStyle = current ? '#2a160c' : PALETTE.goldBright;
      ctx.fillRect(x + 3, boxY + 3, 8, 3);
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export function drawHammerIcon(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  const headW = s * 1.28;
  const headH = Math.max(7, s * 0.44);
  const handleW = Math.max(5.2, s * 0.32);
  const top = -s * 0.42;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#2a160c';
  ctx.fillRect(-headW / 2 - 1.4, top - 1.4, headW + 2.8, headH + 2.6);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillRect(-headW / 2, top, headW, headH);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(-headW / 2, top + headH * 0.55, headW, headH * 0.45);
  ctx.fillStyle = '#fff6d4';
  ctx.fillRect(-headW / 2 + 1.2, top + 1.1, headW - 2.4, Math.max(1.4, headH * 0.22));
  const shaftTop = top + headH - 1;
  const shaftH = s * 0.68;
  ctx.fillStyle = '#2a160c';
  ctx.fillRect(-handleW / 2 - 1.3, shaftTop, handleW + 2.6, shaftH + 1.2);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillRect(-handleW / 2, shaftTop, handleW, shaftH);
  ctx.fillStyle = '#fff6d4';
  ctx.fillRect(-handleW * 0.16, shaftTop + 1.4, Math.max(1.6, handleW * 0.26), shaftH - 2.8);
  ctx.restore();
}

export function boardRows(state) {
  const rows = state.endScores.slice();
  if ((state.phase === 'summary' || state.phase === 'over') && state.summary && rows.length < state.end) {
    const row = { hong: 0, bach: 0, blank: !state.summary.team || !!state.summary.blank };
    if (!row.blank) row[state.summary.team] = state.summary.points;
    rows.push(row);
  }
  return rows;
}

function sumRows(rows) {
  const totals = { hong: 0, bach: 0 };
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    totals.hong += row.hong || 0;
    totals.bach += row.bach || 0;
  }
  return totals;
}

export function shownHammer(state) {
  if (state.phase === 'summary' && state.summary && state.summary.team && !state.summary.blank) {
    return otherTeam(state.summary.team);
  }
  return state.hammer;
}

function remainingRocks(state, team) {
  const per = SHEET.rocksPerTeam;
  let used = 0;
  if (state.hammer === team) used = Math.floor(state.stonesThrown / 2);
  else used = Math.ceil(state.stonesThrown / 2);
  if (state.phase === 'slide' && state.delivery && state.delivery.team === team) used += 1;
  return Math.max(0, per - used);
}

function roundPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
