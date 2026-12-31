/** Broadcast top bar, full-sheet ribbon, cover calls card, feature
 * chips, one-row cover HUD and the aim plan deck.
 * v7-M0 G1 declutter: ice first. Ribbon 40px, calls panel a 224px
 * semi-transparent lacquer card overlaid on the right ice edge with
 * the win graph merged in, feature strip reduced to 4 chips on the
 * bottom ice edge, bottom bar ONE slim 44px row. Every v6.6 piece
 * of information (ribbon, calls, rival read, win %, progress,
 * weight/spin/sweep/resurface/memory/hammer/rocks/hints) is kept,
 * smaller, on an 8px grid.
 * v7-M6 F9 readability: spec cap heights are DRAWN glyph heights,
 * not font sizes (cap ~0.69-0.72 x font size), so the cover type
 * is sized up to meet them: ribbon labels 21px font (cap ~14.5),
 * panel titles 22px (cap ~15), win % 27px bold (cap ~18.6),
 * subtitles/legend/feature chips 20px (cap ~13.8). theme.js text()
 * records the measured cap height of every draw and shots-check
 * checkV7M6 gates it; rows that no longer fit condense
 * horizontally (fitText/text maxW) rather than shrink. */

import { PALETTE, SHEET, SKIPS, TEAMS } from './config.js';
import { weightZoneBounds } from './physics-sim.js';
import { CALLS, activeCall, callById, callOdds, simulatePlanOutcomes } from './landing-forecast-monte-carlo.js';
import { pathBend, shotPaths, formatClock } from './commentary.js';
import { paintLineScore, remainingRocks } from './scoreboard.js';
import { SANS, button, panel, roundRect, text } from './theme.js';
import { noteBox, noteLabel } from './layout-log.js';

export function paintTop(ctx, state) {
  const bar = ctx.createLinearGradient(0, 0, 0, 56);
  bar.addColorStop(0, '#2A0E0A');
  bar.addColorStop(1, '#5A1410');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, 1280, 56);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 54, 1280, 2);
  ctx.font = `700 27px ${SANS}`;
  ctx.letterSpacing = '1px';
  text(ctx, 'SƠN MÀI CURLING', 16, 2, 27, '#F2D16B', 'left');
  ctx.letterSpacing = '0px';
  text(ctx, 'LAST STONE · 8 SKIPS · 12 TRIALS · LIVING LACQUER ICE', 16, 34, 11, '#FFF8EC', 'left', '600');
  paintLineScore(ctx, state, 392, 6, 478, 44, 18);
  const hong = state.totals ? state.totals.hong : 0;
  const bach = state.totals ? state.totals.bach : 0;
  const headline = hong === bach ? `END ${state.end} · TIED ${hong}–${bach}` : `END ${state.end} · ${hong}–${bach}`;
  text(ctx, headline, 892, 5, 24, '#FFF8EC', 'left');
  text(ctx, `SHOT CLOCK ${formatClock(state.shotClock == null ? 73 : state.shotClock)}`, 892, 33, 15, '#F2D16B', 'left');
}

/** v6.5 geometry shared with render.js: ribbon directly under the
 * 56px top HUD, cover right panel, feature strip above the bottom HUD. */
export const RIBBON = { x: 8, y: 56, w: 1264, h: 48 };
// Calls card overlaid on the right ice edge (ice x 8..1272), not a
// separate column: 224px wide (<= 230), semi-transparent lacquer.
// v7-M0 G3 integration: the HOUSE CAM PiP (260x170) owns the
// top-right ice corner (x 1004..1264, y 112..282), so the calls
// card sits directly below it. v7-M6 F9 type needs the room:
// 230px wide (the G1 cap) and y 290..748, ending above the 44px
// bottom bar (y 756).
export const COVER_PANEL = { x: 1034, y: 290, w: 230, h: 458 };
// Feature strip: max 4 chips, bottom ice edge, one 32px row. Moved
// to the left (x 216..704) so it clears the SWEPT/UNSWEPT legend
// (x 16..200) and never runs under the calls card (x 1040..1264,
// now ending y 714, above the old right-hand chip row).
export const FEATURE_STRIP = { x: 216, y: 688, w: 488, h: 32 };
export const BOTTOM_BAR = { x: 0, y: 756, w: 1280, h: 44 };

/** Full-sheet ribbon (hack to back board) under the top HUD: HOG /
 * HOUSE labels, stone dots at their real sheet positions (moving
 * stone ringed in gold), and the viewport rectangle for the zoomed
 * main view. viewport is { x0, x1 } in sheet metres.
 * v6.6 readability (cover shrinks x0.6): dark lacquer ground, every
 * label bold gold/white, stone dots r >= 5px, viewport a
 * 2px gold rectangle. FULL SHEET / HACK sit in the left margin,
 * clear of the track, so no label ever sits on the pale ice strip.
 * v7-M6 F9: labels are 21px font so the DRAWN cap height reaches
 * the spec's 14px; the ribbon grows to 48px (sheet top is y 104)
 * and the track starts at x 152, clear of FULL SHEET at 21px. */
export function paintSheetRibbon(ctx, state, viewport) {
  const box = RIBBON;
  noteBox('main', { l: box.x, t: box.y, r: box.x + box.w, b: box.y + box.h, kind: 'ribbon' });
  const ground = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
  ground.addColorStop(0, '#3A100C');
  ground.addColorStop(1, '#241008');
  roundRect(ctx, box.x, box.y, box.w, box.h, 8);
  ctx.fillStyle = ground;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const trackL = 152;
  const trackR = 1252;
  const trackT = box.y + 28;
  const trackH = 16;
  const midY = trackT + trackH / 2;
  const mapX = (wx) => trackL + ((Math.max(0.4, Math.min(39.4, wx)) - 0.4) / 39) * (trackR - trackL);
  ctx.fillStyle = '#DCE9F2';
  ctx.fillRect(trackL, trackT, trackR - trackL, trackH);
  ctx.strokeStyle = 'rgba(242,209,107,0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(trackL, trackT, trackR - trackL, trackH);
  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = 'rgba(15,47,102,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(trackL, midY);
  ctx.lineTo(trackR, midY);
  ctx.stroke();
  ctx.restore();
  // Mini house at the tee, hack footholds, hog/back lines.
  const teeX = mapX(SHEET.teeX);
  for (const [r, color] of [[9, PALETTE.houseBlue], [6, '#FFFFFF'], [3, PALETTE.houseRed]]) {
    ctx.beginPath();
    ctx.arc(teeX, midY, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.fillStyle = '#3A2418';
  ctx.fillRect(mapX(SHEET.hackX) - 2.5, midY - 6, 5, 5);
  ctx.fillRect(mapX(SHEET.hackX) - 2.5, midY + 1, 5, 5);
  for (const [wx, color, w] of [
    [SHEET.nearHogX, PALETTE.lacquer, 3],
    [SHEET.hogX, PALETTE.lacquer, 3],
    [SHEET.backX, PALETTE.ink, 2.5],
  ]) {
    ctx.fillStyle = color;
    ctx.fillRect(mapX(wx) - w / 2, trackT, w, trackH);
  }
  // Viewport rectangle: the sheet span the main view is zoomed to.
  if (viewport && Number.isFinite(viewport.x0) && Number.isFinite(viewport.x1)) {
    const vx0 = mapX(viewport.x0);
    const vx1 = mapX(viewport.x1);
    ctx.fillStyle = 'rgba(242,209,107,0.20)';
    ctx.fillRect(vx0, box.y + 25, vx1 - vx0, 22);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#F2D16B';
    ctx.strokeRect(vx0, box.y + 25, vx1 - vx0, 22);
  }
  // Stone dots at real positions; the moving stone is ringed in gold.
  const stones = ((state && state.stones) || []).filter((stone) => stone && stone.alive);
  const live = state && state.delivery;
  if (live && live.alive && stones.indexOf(live) < 0) stones.push(live);
  for (const stone of stones) {
    const sx = mapX(stone.x);
    const sy = midY - Math.max(-2, Math.min(2, stone.y || 0)) * 3;
    const moving = !!stone.moving || stone === live;
    if (moving) {
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#F2D16B';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(sx, sy, moving ? 6.5 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = stone.team === 'bach' ? '#1FA88B' : '#D7263D';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
  }
  text(ctx, 'FULL SHEET', 16, box.y + 2, 21, '#F2D16B', 'left', '700', 130);
  text(ctx, 'HACK', 16, box.y + 26, 21, '#FFF8EC', 'left');
  text(ctx, 'HOG', mapX(SHEET.nearHogX), box.y + 2, 21, '#FFF8EC', 'center');
  text(ctx, 'HOG', mapX(SHEET.hogX), box.y + 2, 21, '#FFF8EC', 'center');
  text(ctx, 'HOUSE', teeX, box.y + 2, 21, '#F2D16B', 'center');
}

/** Cover calls card (v7-M0 G1): 230px semi-transparent lacquer card
 * overlaid on the right ice edge, win graph merged into it.
 * v7-M6 F9 drawn cap heights: titles 22px font (cap ~15), win %
 * 27px bold (cap ~18.6), subtitles 20px (cap ~13.8); layout pad 8,
 * title row 38, three 60px call cards, 64px rival read, 96px win
 * graph, 42px progress. Recorded kinds keep the v6.6 names
 * (right-panel / call-card / read-card / win-graph /
 * progress-row) plus a calls-panel alias for the G1 gate. */
export function paintCoverPanel(ctx, state) {
  const p = COVER_PANEL;
  noteBox('main', { l: p.x, t: p.y, r: p.x + p.w, b: p.y + p.h, kind: 'right-panel' });
  noteBox('main', { l: p.x, t: p.y, r: p.x + p.w, b: p.y + p.h, kind: 'calls-panel' });
  roundRect(ctx, p.x, p.y, p.w, p.h, 12);
  ctx.fillStyle = 'rgba(42,14,10,0.86)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  const ix = p.x + 8;
  const iw = p.w - 16;
  const team = TEAMS[state.thrower] || TEAMS.hong;
  text(ctx, `CALLS · ${team.name}`, ix, p.y + 6, 22, '#F2D16B', 'left', '700', iw);
  const plans = coverPlans(state);
  let y = p.y + 38;
  for (const plan of plans) {
    noteBox('main', { l: ix, t: y, r: ix + iw, b: y + 60, kind: 'call-card' });
    roundRect(ctx, ix, y, iw, 60, 8);
    ctx.fillStyle = plan.selected ? 'rgba(242,209,107,0.96)' : 'rgba(255,248,236,0.92)';
    ctx.fill();
    ctx.lineWidth = plan.selected ? 3 : 1.5;
    ctx.strokeStyle = plan.selected ? PALETTE.lacquer : PALETTE.gold;
    ctx.stroke();
    text(ctx, plan.name, ix + 8, y + 5, 22, PALETTE.ink, 'left', '700', iw - 142);
    text(ctx, `WIN ${plan.win}%`, ix + iw - 8, y + 4, 27, PALETTE.lacquer, 'right', '700', 112);
    if (plan.detail) {
      const detail = plan.detail.replace(/ cm from tee/g, ' cm').replace(/ Bạch/g, '');
      fitText(ctx, detail, ix + 8, y + 36, 20, '#5A3A28', iw - 16, 20);
    }
    if (plan.id) button(state.ui && state.ui.buttons, `call:${plan.id}`, ix, y, iw, 60);
    y += 66;
  }
  // Rival read card.
  const read = rivalRead(state);
  noteBox('main', { l: ix, t: y, r: ix + iw, b: y + 64, kind: 'read-card' });
  roundRect(ctx, ix, y, iw, 64, 8);
  ctx.fillStyle = 'rgba(31,168,139,0.22)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1FA88B';
  ctx.stroke();
  fitText(ctx, read.title, ix + 8, y + 5, 22, '#5FE3D2', iw - 16, 22);
  const readLine = read.line.replace(/ lane$/, '')
    .replace('out-turn', 'OUT').replace('in-turn', 'IN')
    .replace('guards right', 'guards R').replace('guards left', 'guards L');
  text(ctx, readLine, ix + 8, y + 30, 20, '#FFF8EC', 'left', '700', iw - 66);
  roundRect(ctx, ix + 8, y + 54, iw - 64, 8, 4);
  ctx.fillStyle = 'rgba(216,232,226,0.35)';
  ctx.fill();
  const confW = Math.max(6, (iw - 64) * read.confidence);
  roundRect(ctx, ix + 8, y + 54, confW, 8, 4);
  ctx.fillStyle = '#1FA88B';
  ctx.fill();
  text(ctx, `${Math.round(read.confidence * 100)}%`, ix + iw - 8, y + 46, 20, '#5FE3D2', 'right');
  y += 70;
  // Win % by end graph, merged into the calls card.
  const selected = plans.find((plan) => plan.selected) || plans[0];
  const values = winByEnd(state, selected ? selected.win : 50);
  noteBox('main', { l: ix, t: y, r: ix + iw, b: y + 96, kind: 'win-graph' });
  roundRect(ctx, ix, y, iw, 96, 8);
  ctx.fillStyle = 'rgba(255,248,236,0.94)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  text(ctx, 'WIN % BY END', ix + 8, y + 5, 22, PALETTE.ink, 'left', '700', iw - 76);
  text(ctx, `${values[7]}%`, ix + iw - 8, y + 3, 27, PALETTE.lacquer, 'right', '700', 64);
  const gx0 = ix + 12;
  const gx1 = ix + iw - 12;
  const gy0 = y + 36;
  const gy1 = y + 76;
  const px = (i) => gx0 + (i * (gx1 - gx0)) / 7;
  const py = (v) => gy1 - (Math.max(0, Math.min(100, v)) / 100) * (gy1 - gy0);
  ctx.lineWidth = 1;
  for (const v of [25, 50, 75]) {
    ctx.strokeStyle = 'rgba(43,27,18,0.14)';
    ctx.beginPath();
    ctx.moveTo(gx0, py(v));
    ctx.lineTo(gx1, py(v));
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(px(0), py(values[0]));
  for (let i = 1; i < 8; i++) ctx.lineTo(px(i), py(values[i]));
  ctx.lineTo(px(7), gy1);
  ctx.lineTo(px(0), gy1);
  ctx.closePath();
  ctx.fillStyle = 'rgba(215,38,61,0.16)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px(0), py(values[0]));
  for (let i = 1; i < 8; i++) ctx.lineTo(px(i), py(values[i]));
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.arc(px(i), py(values[i]), i === 7 ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = i === 7 ? '#F2D16B' : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = PALETTE.lacquer;
    ctx.stroke();
    text(ctx, `E${i + 1}`, px(i), gy1 + 2, 20, '#5A3A28', 'center');
  }
  y += 102;
  // Progress row: cup, trials, feats, hall (two centred lines).
  const prog = progressRow(state);
  noteBox('main', { l: ix, t: y, r: ix + iw, b: y + 42, kind: 'progress-row' });
  roundRect(ctx, ix, y, iw, 42, 8);
  ctx.fillStyle = 'rgba(90,20,16,0.92)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  text(ctx, prog.line1, p.x + p.w / 2, y + 2, 20, '#F2D16B', 'center', '700', iw - 12);
  text(ctx, prog.line2, p.x + p.w / 2, y + 22, 20, '#FFF8EC', 'center', '700', iw - 12);
}

/** Feature strip (v7-M0 G1): max 4 chips on the bottom ice edge,
 * semi-transparent lacquer, 20px labels (F9 legend cap ~13.8,
 * condensed to the chip where needed). Recorded as one
 * feature-strip box plus one feature-chip box per chip. */
export function paintFeatureStrip(ctx, state) {
  const s = FEATURE_STRIP;
  noteBox('main', { l: s.x, t: s.y, r: s.x + s.w, b: s.y + s.h, kind: 'feature-strip' });
  const chips = [
    ['8 SKIPS', 96], ['5 HALLS', 96], ['12 TRIALS', 112], ['KHÓI READS YOU', 160],
  ];
  let x = s.x;
  for (const [label, w] of chips) {
    noteBox('main', { l: x, t: s.y, r: x + w, b: s.y + s.h, kind: 'feature-chip' });
    roundRect(ctx, x, s.y, w, s.h, 16);
    ctx.fillStyle = 'rgba(42,14,10,0.82)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    text(ctx, label, x + w / 2, s.y + 5, 20, '#F2D16B', 'center', '700', w - 12);
    x += w + 8;
  }
}

const PLAN_NAMES = {
  come: 'COME-AROUND', draw: 'DRAW', freeze: 'FREEZE', takeout: 'TAKEOUT',
  guard: 'GUARD', hitroll: 'HIT & ROLL', double: 'DOUBLE', raise: 'RAISE',
};

/** The 3 cover call cards: staged/supplied plan outcomes when the
 * state carries them, otherwise the real 3-plan simulation
 * (simulatePlanOutcomes) with the active call selected first. */
function coverPlans(state) {
  const supplied = state.planOutcomes || state.plans || state.planCards;
  let plans;
  if (supplied && supplied.length >= 3) {
    plans = supplied.slice(0, 3).map((plan) => ({
      id: plan.id || plan.callId,
      name: PLAN_NAMES[plan.id || plan.callId]
        || String(plan.name || plan.id || '').toUpperCase(),
      win: Math.round(plan.winPct != null ? plan.winPct
        : plan.win != null ? plan.win
          : callOdds(state, callById(plan.id || plan.callId)).win),
      detail: plan.summary || planLine(plan),
    }));
  } else {
    plans = simulatePlanOutcomes(state).slice(0, 3).map((plan) => ({
      id: plan.id,
      name: PLAN_NAMES[plan.id] || String(plan.name || '').toUpperCase(),
      win: Math.round(plan.winPct),
      detail: plan.id === 'takeout'
        ? `removes ${plan.removes} · ${plan.stopCm} cm from tee`
        : `${plan.stopCm} cm from tee · lying ${plan.lying}`,
    }));
    const at = plans.findIndex((plan) => plan.id === state.callId);
    if (at > 0) plans.unshift(plans.splice(at, 1)[0]);
  }
  for (const plan of plans) plan.selected = plan.id === state.callId;
  if (!plans.some((plan) => plan.selected) && plans[0]) plans[0].selected = true;
  return plans;
}

function rivalRead(state) {
  const rival = state.rivalRead || {};
  const habits = state.habits || {};
  const total = habits.total || ((habits.inTurnCount || 0) + (habits.outTurnCount || 0));
  const pct = rival.pct != null ? rival.pct
    : total > 0
      ? Math.round((Math.max(habits.inTurnCount || 0, habits.outTurnCount || 0) / total) * 100)
      : 72;
  const turn = rival.dominantTurn
    || (total > 0 && (habits.inTurnCount || 0) > (habits.outTurnCount || 0) ? 'in-turn' : 'out-turn');
  let confidence = rival.confidence == null ? 0.75 : rival.confidence;
  if (confidence > 1) confidence /= 100;
  const name = String(state.rivalName || 'KHÓI').toUpperCase();
  return {
    title: `${name} READS YOU`,
    line: `${pct}% ${turn} · ${rival.counterPlan || 'guards right lane'}`,
    confidence: Math.max(0, Math.min(1, confidence)),
  };
}

/** Win % after each end E1-E8, derived from the real end scores:
 * cumulative Hồng-Bạch diff priced harder as the match runs out,
 * current end (and any projection past it) at the selected call's
 * win %. A supplied winByEnd/winHistory array wins when present. */
function winByEnd(state, currentWin) {
  const supplied = state.winByEnd || state.winHistory || state.winPctByEnd;
  if (supplied && supplied.length >= 8) {
    const values = supplied.slice(0, 8)
      .map((v) => Math.round(Math.max(0, Math.min(100, v))));
    // v6.6 consistency: the graph's last point IS the selected
    // call's WIN % (same state value the card and HUD read).
    values[7] = Math.round(currentWin);
    return values;
  }
  const scores = state.endScores || [];
  const currentEnd = Math.max(1, Math.min(8, state.end || scores.length + 1));
  const values = [];
  let diff = 0;
  for (let end = 1; end <= 8; end++) {
    if (end >= currentEnd) {
      values.push(Math.round(currentWin));
      continue;
    }
    const score = scores[end - 1] || { hong: 0, bach: 0 };
    diff += (score.hong || 0) - (score.bach || 0);
    const weight = 4 + end * 0.8;
    values.push(Math.round(Math.max(15, Math.min(85, 50 + diff * weight))));
  }
  return values;
}

/** CUP / TRIALS / FEATS / HALL from real state where available
 * (progress, cup results, trial stars, feats earned, hall), with
 * the staged cover values only when the state carries none of it. */
function progressRow(state) {
  const progress = state.progress || {};
  const cupWins = progress.cupWins != null ? progress.cupWins
    : progress.cup != null ? progress.cup
      : state.cup
        ? (state.cup.results || []).filter((row) => row.winner === 'hong').length
        : 7;
  const trials = progress.trials != null ? progress.trials
    : state.trialStarsTotal != null ? state.trialStarsTotal
      : state.trial && state.trial.earned != null ? state.trial.earned
        : 28;
  const feats = progress.feats != null ? progress.feats
    : Array.isArray(state.featsEarned) ? state.featsEarned.length
      : 12;
  const hall = progress.hall || hallShort(state) || 'ĐÀ LẠT';
  return {
    line1: `CUP ${cupWins}/${progress.cupTotal || 8} · TRIALS ${trials}/${progress.trialsTotal || 36}★`,
    line2: `FEATS ${feats}/${progress.featsTotal || 18} · HALL ${hall}`,
  };
}

function hallShort(state) {
  const names = {
    'cuu-long': 'CỬU LONG', 'ha-noi': 'HÀ NỘI', 'da-lat': 'ĐÀ LẠT', hue: 'HUẾ',
  };
  const id = state.hallId || (state.hall && typeof state.hall === 'object' ? state.hall.id : state.hall);
  if (id && names[id]) return names[id];
  const name = state.hall && typeof state.hall === 'object' ? state.hall.name : null;
  if (!name) return null;
  return String(name).replace(/ Ice Hall| Pine Sheet| Red Pavilion| Imperial Rink/i, '').toUpperCase();
}

/** Bottom bar (v7-M0 G1): ONE slim row, 44px (y 756..800), 8px
 * grid. All v6.6 HUD information kept in one line of segments:
 * call + weight bar, spin chips, sweep bar, resurface, lacquer
 * memory, hammer, win/steal, rocks left, control hints. */
export function paintHud(ctx, state) {
  const bar = BOTTOM_BAR;
  noteBox('main', { l: bar.x, t: bar.y, r: bar.x + bar.w, b: bar.y + bar.h, kind: 'bottom-bar' });
  const hud = ctx.createLinearGradient(0, bar.y, 0, bar.y + bar.h);
  hud.addColorStop(0, '#5A1410');
  hud.addColorStop(1, '#2A0E0A');
  ctx.fillStyle = hud;
  ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(bar.x, bar.y, bar.w, 2);
  const call = activeCall(state);
  const pct = Math.round((state.weight || 0) * 100);
  // Call + weight bar.
  text(ctx, `${call.name.toUpperCase()} · ${pct}%`, 16, bar.y + 4, 14, '#F2D16B', 'left');
  paintWeightBar(ctx, state, 16, bar.y + 24, 176, 12, false);
  // Spin chips.
  const out = (state.spin || 1) < 0;
  chip(ctx, state, 'IN', 200, bar.y + 6, 40, 32, !out, 'spin:1');
  chip(ctx, state, 'OUT', 248, bar.y + 6, 48, 32, out, 'spin:-1');
  // Sweep bar.
  const paths = shotPaths(state);
  const bend = pathBend(paths.wet, paths.dry);
  const sweep = Math.round((state.sweepHeat || 0) * 100);
  text(ctx, `SWEEP ${sweep}% · +${bend.toFixed(1)} m`, 304, bar.y + 4, 14, '#40E0D0', 'left');
  roundRect(ctx, 304, bar.y + 24, 160, 12, 6);
  ctx.fillStyle = '#1A0C09';
  ctx.fill();
  const sweepW = 160 * Math.max(0, Math.min(1, state.sweepHeat || 0));
  if (sweepW > 4) {
    const grad = ctx.createLinearGradient(304, 0, 464, 0);
    grad.addColorStop(0, '#14B8D4');
    grad.addColorStop(1, '#F2D16B');
    roundRect(ctx, 304, bar.y + 24, sweepW, 12, 6);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  // Resurface button.
  const resurfaces = state.resurfacesLeft == null ? 2 : state.resurfacesLeft;
  roundRect(ctx, 472, bar.y + 6, 144, 32, 8);
  ctx.fillStyle = resurfaces > 0 ? '#F2D16B' : '#6B5A4A';
  ctx.fill();
  text(ctx, `RESURFACE ×${resurfaces} [R]`, 544, bar.y + 14, 13, '#2A0E0A', 'center');
  button(state.ui && state.ui.buttons, 'resurface', 472, bar.y + 6, 144, 32);
  // Lacquer memory.
  const memory = laneMemory(state);
  text(ctx, `${memory.depth}-END MEMORY`, 624, bar.y + 4, 13, '#F2D16B', 'left');
  text(ctx, `HỒNG ${memory.hongPct}%`, 624, bar.y + 22, 13, '#FFF8EC', 'left');
  // Hammer chip.
  const hammerTeam = TEAMS[state.hammer] || TEAMS.hong;
  roundRect(ctx, 744, bar.y + 6, 120, 32, 8);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#F2D16B';
  ctx.stroke();
  text(ctx, `HAMMER ${hammerTeam.short}`, 804, bar.y + 13, 14, '#F2D16B', 'center');
  // Win / steal: single WIN % source (state.winPct, the selected
  // plan's simulated value the call card and graph last point read).
  const odds = callOdds(state, call);
  const staged = state.winSteal || {};
  const selected = (state.planOutcomes || [])
    .find((plan) => plan.selected || plan.id === state.callId);
  const win = state.winPct != null ? state.winPct
    : staged.win != null ? staged.win
      : selected && selected.winPct != null ? selected.winPct
        : odds.win;
  const steal = state.stealPct != null ? state.stealPct
    : staged.steal != null ? staged.steal
      : selected && selected.stealPct != null ? selected.stealPct
        : odds.stealPct;
  text(ctx, `WIN ${win}% · STEAL ${steal}%`, 872, bar.y + 4, 15, '#FFF8EC', 'left');
  paintRocks(ctx, state, 872, bar.y + 24);
  // Control hints, two short lines inside the same 44px row.
  const hint1 = 'AIM mouse · THROW hold · CURL A/D';
  const hint2 = 'SWEEP space · R resurface';
  text(ctx, hint1, 1264, bar.y + 5, 13, '#FFF8EC', 'right', '600');
  text(ctx, hint2, 1264, bar.y + 23, 13, '#FFF8EC', 'right', '600');
  ctx.font = `600 13px ${SANS}`;
  const hintW = Math.max(ctx.measureText(hint1).width, ctx.measureText(hint2).width);
  const hintBox = { l: 1264 - hintW, t: bar.y + 5, r: 1264, b: bar.y + 36 };
  noteBox('main', { ...hintBox, kind: 'control-hint' });
  noteLabel('main', hintBox);
}

export function paintAimPlanDeck(ctx, state) {
  const deck = ctx.createLinearGradient(0, 646, 0, 800);
  deck.addColorStop(0, '#3A100C');
  deck.addColorStop(1, '#1E0806');
  ctx.fillStyle = deck;
  ctx.fillRect(0, 646, 1280, 154);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 646, 1280, 2);
  // Micro-row: fixed-width 8-call selector, COME-AROUND never wraps.
  const labels = ['DRAW', 'GUARD', 'FREEZE', 'TAKEOUT', 'HIT&ROLL', 'DOUBLE', 'RAISE', 'COME-AROUND'];
  const widths = [62, 72, 82, 92, 92, 82, 72, 122];
  let x = 18;
  for (let i = 0; i < CALLS.length; i++) {
    const call = CALLS[i];
    const on = call.id === state.callId;
    roundRect(ctx, x, 652, widths[i], 26, 7);
    ctx.fillStyle = on ? '#F2D16B' : 'rgba(255,248,236,0.92)';
    ctx.fill();
    ctx.lineWidth = on ? 2.5 : 1;
    ctx.strokeStyle = on ? '#B3261E' : '#C9A227';
    ctx.stroke();
    text(ctx, labels[i], x + widths[i] / 2, 657, 13, PALETTE.ink, 'center');
    button(state.ui && state.ui.buttons, `call:${call.id}`, x, 652, widths[i], 26);
    noteBox('main', { l: x, t: 652, r: x + widths[i], b: 678, kind: `aim-chip-${call.id}` });
    if (call.id === 'come') noteBox('main', { l: x, t: 652, r: x + widths[i], b: 678, kind: 'come-around-chip' });
    x += widths[i] + 8;
  }
  const out = (state.spin || 1) < 0;
  chip(ctx, state, 'IN', 772, 652, 44, 26, !out, 'spin:1');
  chip(ctx, state, 'OUT', 822, 652, 52, 26, out, 'spin:-1');
  paintWeightBar(ctx, state, 888, 656, 218, 16, false);
  noteBox('main', { l: 888, t: 656, r: 1106, b: 672, kind: 'aim-weight' });
  noteBox('main', { l: 888, t: 656, r: 1106, b: 672, kind: 'weight-bar' });
  text(ctx, `${Math.round((state.weight || 0) * 100)}%`, 1114, 655, 15, '#F2D16B', 'left');
  const broom = broomName(state);
  if (broom) text(ctx, broom, 1262, 657, 11, '#5FE3D2', 'right', '600');
  // Main 4-card deck: 3 physics plans + the rival read.
  const plans = planCards(state);
  for (let i = 0; i < 4; i++) {
    const cx = 18 + i * 312;
    const card = plans[i];
    roundRect(ctx, cx, 686, 298, 106, 12);
    ctx.fillStyle = i === 3 ? 'rgba(11,107,92,0.55)' : 'rgba(255,248,236,0.07)';
    ctx.fill();
    ctx.lineWidth = i === 0 ? 3 : 1.5;
    ctx.strokeStyle = i === 0 ? '#F2D16B' : i === 3 ? '#1FA88B' : 'rgba(201,162,39,0.55)';
    ctx.stroke();
    fitText(ctx, card.title, cx + 16, 698, 17, i === 3 ? '#5FE3D2' : '#F2D16B', 266);
    fitText(ctx, card.line1, cx + 16, 728, 15, '#FFF8EC', 266);
    if (card.line2) fitText(ctx, card.line2, cx + 16, 750, 14, '#E8D9BE', 266);
    if (card.confidence != null) {
      roundRect(ctx, cx + 16, 766, 266, 10, 5);
      ctx.fillStyle = '#1A0C09';
      ctx.fill();
      roundRect(ctx, cx + 16, 766, 266 * card.confidence, 10, 5);
      ctx.fillStyle = '#1FA88B';
      ctx.fill();
    }
    if (card.callId) button(state.ui && state.ui.buttons, `call:${card.callId}`, cx, 686, 298, 106);
    noteBox('main', { l: cx, t: 686, r: cx + 298, b: 792, kind: `aim-card-${i + 1}` });
  }
}

/** v7-M1 forecast % for plan card 1, from the Monte Carlo landing
 * forecast buildAim stamped on the state (inHousePct / shotRockPct,
 * each 0-100 or 0-1). Empty when the scene carries no forecast. */
function forecastCardText(state) {
  const fc = state && state.landingForecast;
  if (!fc) return '';
  const pct = (value) => (value == null || !Number.isFinite(value)
    ? null
    : Math.round(value <= 1 ? value * 100 : value));
  const inHouse = pct(fc.inHousePct);
  const shot = pct(fc.shotRockPct);
  const parts = [];
  if (inHouse != null) parts.push(`In house ${inHouse}%`);
  if (shot != null) parts.push(`Shot ${shot}%`);
  return parts.join(' · ');
}

function planCards(state) {
  const rival = state.rivalRead || state.habits || {};
  const rivalName = (state.rivalName || 'KHÓI').toUpperCase();
  const readCard = {
    title: `${rivalName} READS YOU`,
    line1: `${rival.pct == null ? 72 : rival.pct}% ${rival.dominantTurn || 'out-turn'} · ${rival.counterPlan || 'guards right lane'}`,
    line2: `confidence ${Math.round((rival.confidence == null ? 0.75 : rival.confidence) * 100)}%`,
    confidence: rival.confidence == null ? 0.75 : rival.confidence,
  };
  const supplied = state.planOutcomes || state.plans;
  const forecast = forecastCardText(state);
  if (supplied && supplied.length >= 3) {
    return [...supplied.slice(0, 3).map((plan, i) => {
      const line2 = plan.id === 'freeze' && plan.stealPct != null
        ? `Steal ${plan.stealPct}%`
        : plan.winPct != null ? `Win ${plan.winPct}%`
          : plan.stealPct != null ? `Steal ${plan.stealPct}%`
            : plan.grade ? `grade ${plan.grade}` : '';
      return {
        title: `${i + 1} · ${String(plan.name || plan.id || '').toUpperCase()}`,
        line1: plan.summary || planLine(plan),
        // Card 1 carries the landing-forecast % beside its win %.
        line2: i === 0 && forecast
          ? (line2 ? `${line2} · ${forecast}` : forecast)
          : line2,
        callId: plan.id,
      };
    }), readCard];
  }
  const wet = shotPaths(state).wet;
  const end = wet[wet.length - 1] || { x: SHEET.teeX, y: 0 };
  const stopCm = Math.round(Math.hypot(end.x - SHEET.teeX, end.y) * 100);
  const lying = (state.stones || []).filter((stone) => stone.alive && stone.team === (state.thrower || 'hong')
    && Math.hypot(stone.x - SHEET.teeX, stone.y) <= SHEET.houseR).length + 1;
  const drawOdds = callOdds(state, callById('draw'));
  const takeOdds = callOdds(state, callById('takeout'));
  const freezeOdds = callOdds(state, callById('freeze'));
  const shot = (state.stones || []).filter((stone) => stone.alive && stone.team !== (state.thrower || 'hong')
    && Math.hypot(stone.x - SHEET.teeX, stone.y) <= SHEET.houseR).length;
  return [
    { title: '1 · DRAW TO BUTTON', line1: `${stopCm} cm from tee · lying ${lying}`, line2: forecast ? `Win ${drawOdds.win}% · ${forecast}` : `Win ${drawOdds.win}%`, callId: 'draw' },
    { title: '2 · TAKEOUT SHOT', line1: `removes ${Math.max(1, shot)} Bạch`, line2: `Win ${takeOdds.win}%`, callId: 'takeout' },
    { title: '3 · FREEZE ON SHOT', line1: '16 cm bite', line2: `Steal ${freezeOdds.steal == null ? 24 : freezeOdds.steal}%`, callId: 'freeze' },
    readCard,
  ];
}

function planLine(plan) {
  const parts = [];
  if (plan.stopCm != null) parts.push(`${plan.stopCm} cm from tee`);
  if (plan.removes) parts.push(`removes ${plan.removes} Bạch`);
  if (plan.biteCm != null) parts.push(`${plan.biteCm} cm bite`);
  if (plan.lying != null) parts.push(`lying ${plan.lying}`);
  return parts.join(' · ');
}

function laneMemory(state) {
  const lanes = state.lanes || [];
  let hong = 0;
  let bach = 0;
  let depth = 0;
  for (const lane of lanes) {
    const strength = lane.strength == null ? (lane.heat == null ? 0.9 : lane.heat) : lane.strength;
    if (lane.team === 'bach') bach += strength;
    else hong += strength;
    depth = Math.max(depth, (lane.age || 0) + 1);
  }
  const total = hong + bach;
  return {
    depth: Math.max(1, Math.min(5, state.memoryDepth || depth || 5)),
    hongPct: total > 0 ? Math.round((hong / total) * 100) : 56,
  };
}

function broomName(state) {
  // broomStyle is the BROOM_STYLES object in live play, an id string in
  // staged scenes: read its name/id, never stringify the object.
  const broom = state.broomStyle || state.broom;
  if (!broom && !state.broomStyleId) return '';
  const names = { 'gold-leaf': 'GOLD-LEAF HAIR', bamboo: 'BAMBOO POWER', jade: 'JADE FEATHER' };
  const id = typeof broom === 'string' ? broom : (broom && broom.id) || state.broomStyleId;
  const name = (broom && typeof broom === 'object' && broom.name) || names[id] || id;
  return name ? String(name).toUpperCase() : '';
}

function paintWeightBar(ctx, state, x, y, w, h, named) {
  const bounds = weightZoneBounds();
  const cuts = [0, bounds.draw, bounds.take, 1];
  const names = ['GUARD', 'DRAW', 'TAKEOUT'];
  const mx = x + (state.weight || 0) * w;
  ctx.fillStyle = '#1A0C09';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x, y, Math.max(0, mx - x), h);
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 1;
  for (let i = 1; i < 3; i++) {
    const tick = x + cuts[i] * w;
    ctx.beginPath();
    ctx.moveTo(tick, y);
    ctx.lineTo(tick, y + h + (named === false ? 0 : 4));
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#FFF8EC';
  ctx.fillRect(mx - 1.5, y + 1, 3, h - 2);
  ctx.beginPath();
  ctx.moveTo(mx, y + h / 2 - 6);
  ctx.lineTo(mx + 5, y + h / 2);
  ctx.lineTo(mx, y + h / 2 + 6);
  ctx.lineTo(mx - 5, y + h / 2);
  ctx.closePath();
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#FFF8EC';
  ctx.stroke();
  if (named !== false) {
    ctx.font = `700 12px ${SANS}`;
    for (let i = 0; i < 3; i++) {
      const mid = x + ((cuts[i] + cuts[i + 1]) / 2) * w;
      const half = ctx.measureText(names[i]).width / 2;
      const cx = Math.max(x + half, Math.min(mid, x + w - half));
      text(ctx, names[i], cx, y + h + 5, 12, '#F2D16B', 'center');
    }
  }
  button(state.ui && state.ui.buttons, 'meter', x, y - 2, w, h + (named === false ? 6 : 22));
}

function paintRocks(ctx, state, x, y) {
  const teams = [['hong', '#D7263D'], ['bach', '#1FA88B']];
  for (let t = 0; t < 2; t++) {
    const left = remainingRocks(state, teams[t][0]);
    for (let i = 0; i < SHEET.rocksPerTeam; i++) {
      const cx = x + 6 + i * 13;
      const cy = y + 4 + t * 11;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      if (i < left) {
        ctx.fillStyle = teams[t][1];
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#F2D16B';
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(242,209,107,0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }
}

/** Replay scrubber, y 724..792 under the zoomed ice. */
export function paintReplayBar(ctx, state) {
  const hud = ctx.createLinearGradient(0, 724, 0, 800);
  hud.addColorStop(0, '#5A1410');
  hud.addColorStop(1, '#2A0E0A');
  ctx.fillStyle = hud;
  ctx.fillRect(0, 716, 1280, 84);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(0, 716, 1280, 2);
  const bar = state.replayBar || { head: 0.5, ticks: [0.4, 0.6], speed: 0.25 };
  const ticks = (bar.ticks || []).slice(0, 2);
  const head = bar.head == null ? 0.5 : bar.head;
  roundRect(ctx, 16, 738, 32, 32, 7);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(25, 745, 5, 18);
  ctx.fillRect(34, 745, 5, 18);
  const x = 64;
  const w = 1072;
  ctx.fillStyle = '#1A0C09';
  ctx.fillRect(x, 750, w, 11);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x, 750, Math.max(0, Math.min(1, head)) * w, 11);
  for (const tick of ticks) {
    const tx = x + Math.max(0, Math.min(1, tick)) * w;
    ctx.fillStyle = '#F2D16B';
    ctx.fillRect(tx - 2, 740, 4, 31);
  }
  const hx = x + Math.max(0, Math.min(1, head)) * w;
  ctx.fillStyle = '#FFF8EC';
  ctx.beginPath();
  ctx.arc(hx, 755, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'IMPACT 1 · IMPACT 2', x, 772, 13, '#F2D16B', 'left');
  roundRect(ctx, 1152, 736, 92, 30, 7);
  ctx.fillStyle = '#F2D16B';
  ctx.fill();
  text(ctx, `${(bar.speed || 0.25).toFixed(2)}×`, 1172, 742, 15, '#2A0E0A', 'left');
  noteBox('main', { l: 16, t: 724, r: 1244, b: 792, kind: 'replay-scrubber' });
}

function chip(ctx, state, label, x, y, w, h, on, id) {
  roundRect(ctx, x, y, w, h, 7);
  ctx.fillStyle = on ? '#F2D16B' : 'rgba(255,248,236,0.92)';
  ctx.fill();
  ctx.lineWidth = on ? 2.5 : 1;
  ctx.strokeStyle = on ? '#B3261E' : '#C9A227';
  ctx.stroke();
  text(ctx, label, x + w / 2, y + 5, 14, PALETTE.ink, 'center');
  button(state.ui && state.ui.buttons, id, x, y, w, h);
}

function fitText(ctx, value, x, y, size, color, maxW, floor) {
  let s = size;
  ctx.font = `700 ${s}px ${SANS}`;
  while (s > (floor || 10) && ctx.measureText(value).width > maxW) {
    s -= 0.5;
    ctx.font = `700 ${s}px ${SANS}`;
  }
  // At the readability floor, condense horizontally to maxW
  // (theme text maxW) rather than shrink the cap height further.
  text(ctx, value, x, y, s, color, 'left', '700', maxW);
}

export function paintTitle(ctx, state) {
  ctx.fillStyle = '#2A0E0A';
  ctx.fillRect(0, 0, 1280, 800);
  paintTop(ctx, state);
  text(ctx, 'CỬU LONG ICE HALL', 640, 90, 36, '#F2D16B', 'center');
  text(ctx, 'Choose a skip, or play both stones', 640, 140, 22, '#FFF8EC', 'center');
  for (let i = 0; i < SKIPS.length; i++) {
    const skip = SKIPS[i];
    const x = 80 + i * 300;
    panel(ctx, x, 200, 270, 220);
    ctx.fillStyle = i === 1 ? '#1FA88B' : PALETTE.lacquer;
    ctx.beginPath();
    ctx.arc(x + 135, 270, 36, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, skip.name.replace('Skip ', '').toUpperCase(), x + 24, 320, 28, PALETTE.ink, 'left');
    text(ctx, roleOf(skip), x + 24, 360, 18, PALETTE.ink, 'left');
    button(state.ui && state.ui.buttons, `skip:${skip.id}`, x, 200, 270, 220);
  }
  panel(ctx, 980, 200, 240, 220);
  text(ctx, '2 PLAYERS', 1000, 270, 28, PALETTE.lacquer, 'left');
  text(ctx, 'Share one sheet', 1000, 314, 18, PALETTE.ink, 'left');
  button(state.ui && state.ui.buttons, 'local', 980, 200, 240, 220);
  text(ctx, '1 MAI   2 KHÓI   3 LAN   4 TWO PLAYERS', 640, 460, 18, '#F2D16B', 'center');
  const modes = [['EASY', 'easy'], ['CLUB', 'club'], ['MASTER', 'master']];
  for (let i = 0; i < modes.length; i++) {
    const on = (state.difficulty || 'club') === modes[i][1];
    chip(ctx, state, modes[i][0], 430 + i * 150, 520, 130, 40, on, `diff:${modes[i][1]}`);
  }
  text(ctx, 'LAST STONE · 8 SKIPS · 12 TRIALS · LIVING LACQUER ICE', 640, 720, 16, '#F2D16B', 'center');
}

function roleOf(skip) {
  if (skip.id === 'vang') return 'gambler';
  if (skip.style === 'draw') return 'drawer';
  if (skip.style === 'peel') return 'hitter';
  return 'gambler';
}

export function paintNextCard(ctx, state) {
  panel(ctx, 340, 300, 600, 160);
  // F4: message shrinks to one line inside the card, never wraps out.
  fitText(ctx, state.message || 'End complete', 360, 330, 28, PALETTE.ink, 560);
  noteBox('main', { l: 360, t: 330, r: 920, b: 362, kind: 'text-lines-1' });
  roundRect(ctx, 520, 390, 240, 44, 10);
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fill();
  text(ctx, 'NEXT END', 562, 400, 22, '#FFFFFF', 'left');
  button(state.ui && state.ui.buttons, 'next', 520, 390, 240, 44);
}
