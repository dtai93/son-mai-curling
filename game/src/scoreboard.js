/** End-by-end line score, hammer markers, and the match totals. */

import { PALETTE, SHEET, TEAMS, otherTeam } from './config.js';

const SERIF = '"Palatino Linotype", Palatino, "Times New Roman", serif';
const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

export function renderScoreboard(ctx, state, view) {
  const { W, top } = view;
  roundPath(ctx, 10, 6, W - 20, top - 10, 10);
  ctx.fillStyle = 'rgba(13, 7, 6, 0.88)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const rows = boardRows(state);
  const totals = sumRows(rows);
  const hammer = shownHammer(state);
  paintTeam(ctx, 22, 16, 'hong', totals.hong, state, true);
  paintTeam(ctx, W - 22, 16, 'bach', totals.bach, state, false);
  paintCenter(ctx, state, view, rows, hammer);
}

function paintTeam(ctx, x, y, id, score, state, left) {
  const team = TEAMS[id];
  ctx.fillStyle = team.lacquer;
  if (left) ctx.fillRect(x, y, 8, 82);
  else ctx.fillRect(x - 8, y, 8, 82);
  ctx.textAlign = left ? 'left' : 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 22px ${SERIF}`;
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(team.name, left ? x + 16 : x - 16, y + 24);
  ctx.font = `700 52px ${SERIF}`;
  ctx.fillStyle = '#3a2410';
  const scoreX = left ? x + 16 : x - 16;
  ctx.fillText(String(score), scoreX + (left ? 1 : -1), y + 78);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(String(score), scoreX, y + 76);
  let remain = remainingRocks(state, id);
  if (state.lastStone) remain = id === 'hong' ? 1 : 0;
  const pipY = y + 42;
  const start = left ? x + 150 : x - 150 - 7 * 15;
  for (let i = 0; i < SHEET.rocksPerTeam; i++) {
    const used = i < SHEET.rocksPerTeam - remain;
    const last = !used && remain === 1 && i === SHEET.rocksPerTeam - 1;
    ctx.beginPath();
    ctx.arc(start + i * 15, pipY, last ? 6.4 : 5.2, 0, Math.PI * 2);
    ctx.fillStyle = used ? 'rgba(244, 212, 130, 0.22)' : team.lacquer;
    ctx.fill();
    ctx.strokeStyle = last ? '#fff1c2' : used ? 'rgba(244, 212, 130, 0.4)' : PALETTE.gold;
    ctx.lineWidth = last ? 2 : 1.2;
    ctx.stroke();
  }
}

function paintCenter(ctx, state, view, rows, hammer) {
  const cx = view.W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const headline = state.matchFinal
    ? 'HỒNG HẠC WINS 6–5'
    : state.lastStone
      ? 'END 8  ·  TIED 5–5  ·  LAST STONE'
      : `END ${state.end}/${SHEET.ends}`;
  ctx.font = state.lastStone || state.matchFinal ? `700 26px ${SERIF}` : `700 28px ${SERIF}`;
  ctx.fillStyle = '#3a2410';
  ctx.fillText(headline, cx + 1, 34);
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(headline, cx, 32);

  const cols = SHEET.ends;
  const boxW = 30;
  const gap = 4;
  const gridW = cols * boxW + (cols - 1) * gap;
  const x0 = cx - gridW / 2;
  ctx.font = `700 13px ${SANS}`;
  for (let i = 0; i < cols; i++) {
    const x = x0 + i * (boxW + gap);
    const current = i + 1 === state.end;
    ctx.fillStyle = current ? 'rgba(244, 212, 130, 0.95)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, 44, boxW, 34);
    ctx.strokeStyle = current ? '#fff1c2' : 'rgba(216, 168, 78, 0.4)';
    ctx.lineWidth = current ? 1.8 : 1;
    ctx.strokeRect(x, 44, boxW, 34);
    ctx.fillStyle = current ? '#2a160c' : 'rgba(244, 212, 130, 0.7)';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), x + boxW / 2, 57);
    const row = rows[i];
    ctx.font = `700 16px ${SANS}`;
    if (row && !row.blank && row.hong) {
      ctx.fillStyle = PALETTE.cinnabar;
      ctx.fillText(String(row.hong), x + boxW / 2, 76);
    } else if (row && !row.blank && row.bach) {
      ctx.fillStyle = PALETTE.jadeBright;
      ctx.fillText(String(row.bach), x + boxW / 2, 76);
    } else if (row && row.blank) {
      ctx.fillStyle = 'rgba(244, 236, 224, 0.7)';
      ctx.fillText('0', x + boxW / 2, 76);
    }
    if (row && row.hammer) {
      ctx.fillStyle = current ? '#2a160c' : PALETTE.goldBright;
      ctx.fillRect(x + 3, 46, 8, 4);
    }
    ctx.font = `700 13px ${SANS}`;
  }

  const team = TEAMS[hammer] || TEAMS.bach;
  const badge = state.matchFinal
    ? 'LACQUER CUP'
    : state.lastStone
      ? 'HAMMER · HỒNG HẠC'
      : `${state.phase === 'summary' ? 'NEXT HAMMER' : 'HAMMER'}  ${team.name}`;
  ctx.font = `700 13px ${SANS}`;
  const pillW = Math.max(220, ctx.measureText(badge).width + 56);
  const pillX = cx - pillW / 2;
  roundPath(ctx, pillX, 82, pillW, 26, 12);
  ctx.fillStyle = state.lastStone || state.matchFinal ? PALETTE.gold : 'rgba(216, 168, 78, 0.16)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawHammerIcon(ctx, pillX + 18, 93, 18);
  ctx.font = `700 13px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = state.lastStone || state.matchFinal ? '#2a160c' : PALETTE.goldBright;
  ctx.fillText(badge, pillX + 36, 100);

  const fgz = state.stonesThrown < SHEET.fgzRocks && state.phase !== 'summary' && state.phase !== 'over';
  const fgzText = fgz ? '5-ROCK FGZ' : 'FGZ CLEAR';
  ctx.font = `700 13px ${SANS}`;
  const fw = ctx.measureText(fgzText).width + 18;
  const fx = cx + gridW / 2 + 16;
  roundPath(ctx, fx, 48, fw, 24, 12);
  if (fgz) {
    ctx.fillStyle = PALETTE.gold;
    ctx.fill();
    ctx.fillStyle = '#2a160c';
  } else {
    ctx.fillStyle = 'rgba(13, 7, 6, 0.4)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldBright;
  }
  ctx.textAlign = 'left';
  ctx.fillText(fgzText, fx + 9, 65);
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
