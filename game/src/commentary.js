/** Bilingual commentator: 48 context lines called from real shot events, plus the panel readouts. */

import { activeCall, callOdds } from './landing-forecast-monte-carlo.js';
import { measureIceTelemetry, predictShotTrajectory } from './physics-sim.js';
import { SHEET } from './config.js';
import { seedFrom } from './random.js';
import { SANS, labelWidth, roundRect, text } from './theme.js';
import { noteBox } from './layout-log.js';

/**
 * The caster's line bank: every line is bilingual (Vietnamese call,
 * English echo) and keyed by the real event that earns it. Picked
 * deterministically from the event seed, never at random per frame.
 */
export const COMMENTARY_LINES = [
  { kind: 'double', vi: 'Ăn trọn! Hai viên một cú!', en: 'Clean double!' },
  { kind: 'double', vi: 'Quét sạch nhà!', en: 'Both rocks gone!' },
  { kind: 'double', vi: 'Một cú đúp hoàn hảo!', en: 'What a double!' },
  { kind: 'double', vi: 'Hai viên bay màu!', en: 'Two out, one shot!' },
  { kind: 'double', vi: 'Đẳng cấp skip!', en: 'Skip-class double!' },
  { kind: 'takeout', vi: 'Tiễn viên kia đi!', en: 'Takeout nailed!' },
  { kind: 'takeout', vi: 'Đánh bay mục tiêu!', en: 'Right on the nose!' },
  { kind: 'takeout', vi: 'Chính xác tuyệt đối!', en: 'Precision hit!' },
  { kind: 'takeout', vi: 'Văng ra ngoài rồi!', en: 'Out she goes!' },
  { kind: 'draw', vi: 'Trượt êm như lụa!', en: 'Perfect draw!' },
  { kind: 'draw', vi: 'Đúng tâm, đẹp như vẽ!', en: 'Sitting on the lid!' },
  { kind: 'draw', vi: 'Lực chuẩn từng centimet!', en: 'Weight is perfect!' },
  { kind: 'draw', vi: 'Nhẹ nhàng vào nhà!', en: 'Drawn to the button!' },
  { kind: 'draw', vi: 'Đá dừng đúng chỗ!', en: 'Spot on delivery!' },
  { kind: 'guard', vi: 'Giữ nhà! Chặn đứng rồi!', en: 'Guard holds!' },
  { kind: 'guard', vi: 'Tấm khiên trước nhà!', en: 'Textbook guard!' },
  { kind: 'guard', vi: 'Đứng yên, không nhúc nhích!', en: 'That guard is money!' },
  { kind: 'guard', vi: 'Khóa cửa nhà rồi!', en: 'Door is locked!' },
  { kind: 'freeze', vi: 'Dính chặt như nam châm!', en: 'Frozen solid!' },
  { kind: 'freeze', vi: 'Áp sát không khe hở!', en: 'Stuck to the rock!' },
  { kind: 'freeze', vi: 'Một cú khóa chặt!', en: 'Beautiful freeze!' },
  { kind: 'freeze', vi: 'Sát rạt từng milimet!', en: 'Millimetre freeze!' },
  { kind: 'come-around', vi: 'Lách qua khe hẹp!', en: 'Come-around!' },
  { kind: 'come-around', vi: 'Vòng qua đẹp quá!', en: 'Around the guard!' },
  { kind: 'come-around', vi: 'Cong như cánh cung!', en: 'Perfect curl path!' },
  { kind: 'come-around', vi: 'Len lỏi vào trong!', en: 'Slipping inside!' },
  { kind: 'steal', vi: 'Cướp điểm ngoạn mục!', en: 'A massive steal!' },
  { kind: 'steal', vi: 'Trộm điểm không búa!', en: 'Stealing the end!' },
  { kind: 'steal', vi: 'Không búa vẫn ăn điểm!', en: 'Crafty steal!' },
  { kind: 'blank', vi: 'Trắng ván, giữ búa!', en: 'Blank end, hammer kept!' },
  { kind: 'blank', vi: 'Không ai ăn điểm!', en: 'Going blank!' },
  { kind: 'hammer', vi: 'Búa đổi chủ rồi!', en: 'Hammer changes hands!' },
  { kind: 'hammer', vi: 'Đòn búa cuối ván!', en: 'Last rock hammer!' },
  { kind: 'sweep', vi: 'Quét mạnh lên nào!', en: 'Sweep it hard!' },
  { kind: 'sweep', vi: 'HURRY HARD! Kéo đá đi!', en: 'Hurry hard!' },
  { kind: 'sweep', vi: 'Chổi cháy mặt băng!', en: 'Brooms on fire!' },
  { kind: 'sweep', vi: 'Quét nữa, sắp tới rồi!', en: 'Keep sweeping!' },
  { kind: 'knot', vi: 'Cưỡi nút vàng ngọc!', en: 'Riding the knot!' },
  { kind: 'knot', vi: 'Đá lướt trên sơn mài!', en: 'Gold-leaf glide!' },
  { kind: 'knot', vi: 'Nút thắt tăng tốc!', en: 'Knot boost!' },
  { kind: 'inlay', vi: 'Khảm xà cừ trơn như gương!', en: 'Pearl inlay glide!' },
  { kind: 'inlay', vi: 'Vỏ trứng bẻ cong đường đá!', en: 'Eggshell curl!' },
  { kind: 'miss', vi: 'Ôi, trượt mất rồi!', en: 'Just wide!' },
  { kind: 'miss', vi: 'Thiếu lực một chút!', en: 'A touch light!' },
  { kind: 'miss', vi: 'Quá tay, đá đi xa!', en: 'Heavy handed!' },
  { kind: 'measure', vi: 'Đo từng centimet!', en: 'Down to the measure!' },
  { kind: 'measure', vi: 'Sát nút, cần thước đo!', en: 'Too close to call!' },
  { kind: 'cup', vi: 'Cúp Tết trong tầm tay!', en: 'Tet Cup in reach!' },
  { kind: 'cup', vi: 'Lì xì đang chờ nhà vô địch!', en: 'Li xi for the champion!' },
];

/** Event kind from what actually happened on the ice. */
export function commentaryKind(event) {
  const e = event || {};
  const call = String(e.callId || '').toLowerCase();
  if ((e.removed || 0) >= 2) return 'double';
  if ((e.removed || 0) === 1) return 'takeout';
  if (e.sweep) return 'sweep';
  if (e.cup) return 'cup';
  if (e.hammer) return 'hammer';
  if (e.rodeKnot) return 'knot';
  if (e.inlay) return 'inlay';
  if (call.includes('freeze')) return 'freeze';
  if (call.includes('come')) return 'come-around';
  if (call.includes('guard')) return 'guard';
  if (e.steal) return 'steal';
  if (e.blank) return 'blank';
  if (e.measure) return 'measure';
  if (e.grade === 'C') return 'miss';
  if (call.includes('double') || call.includes('take') || call.includes('peel')) return 'miss';
  return 'draw';
}

/**
 * Pick the caster line for a real event. Deterministic in the event
 * seed (end/stone/call), so replay and live agree on the call.
 */
export function commentaryForEvent(event) {
  const kind = commentaryKind(event);
  const bank = COMMENTARY_LINES.filter((line) => line.kind === kind);
  const pool = bank.length ? bank : COMMENTARY_LINES;
  const seed = seedFrom(`${kind}|${(event && event.seed) || 0}|${(event && event.callId) || ''}`);
  const line = pool[seed % pool.length];
  return { kind, vi: line.vi, en: line.en, text: `${line.vi} · ${line.en}`, age: 0 };
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export function commentaryLine(state) {
  if (!state) return '';
  if (state.commentaryCall && state.commentaryCall.text) return state.commentaryCall.text;
  if (state.shotName === 'replay' || state.shotName === 'takeout'
    || (state.callId === 'double' && state.phase === 'replay')) {
    return commentaryForEvent({
      callId: 'double',
      removed: (state.analysis && state.analysis.removed) || 2,
      seed: state.seed,
    }).text;
  }
  if (state.lastStone && state.callId === 'come') {
    return commentaryForEvent({ callId: 'come', seed: state.seed }).text;
  }
  return state.message || '';
}

/**
 * Commentator bubble with caster avatar (headset bust drawn in
 * canvas): lacquer card, gold ring avatar, bilingual line. The box
 * is caller-placed; records 'commentary-bubble' + 'caster-avatar'.
 */
export function paintCommentatorBubble(ctx, box, call) {
  if (!box || !call || !call.text) return null;
  const { x, y, w, h } = box;
  ctx.save();
  ctx.shadowColor = 'rgba(43, 27, 18, 0.4)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgba(255, 248, 236, 0.96)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#B3261E';
  ctx.stroke();
  const ar = Math.min(20, h / 2 - 5);
  const ax = x + 8 + ar;
  const ay = y + h / 2;
  ctx.beginPath();
  ctx.arc(ax, ay, ar, 0, Math.PI * 2);
  ctx.fillStyle = '#5A1410';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#C9A227';
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, ay, ar - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(ax, ay + ar * 1.05, ar * 0.85, ar * 0.62, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#B3261E';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(ax - ar * 0.3, ay + ar * 0.45);
  ctx.lineTo(ax, ay + ar * 0.95);
  ctx.lineTo(ax + ar * 0.3, ay + ar * 0.45);
  ctx.closePath();
  ctx.fillStyle = '#F4E9D8';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ax, ay - ar * 0.18, ar * 0.46, 0, Math.PI * 2);
  ctx.fillStyle = '#F2C49B';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ax, ay - ar * 0.34, ar * 0.47, Math.PI * 1.02, Math.PI * 1.98);
  ctx.lineTo(ax + ar * 0.47, ay - ar * 0.3);
  ctx.lineTo(ax - ar * 0.47, ay - ar * 0.3);
  ctx.closePath();
  ctx.fillStyle = '#2B1B12';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ax, ay - ar * 0.16, ar * 0.56, Math.PI * 0.95, Math.PI * 2.05);
  ctx.strokeStyle = '#2B1B12';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ax - ar * 0.55, ay - ar * 0.12, ar * 0.17, 0, Math.PI * 2);
  ctx.fillStyle = '#2B1B12';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(ax - ar * 0.55, ay + ar * 0.02);
  ctx.quadraticCurveTo(ax - ar * 0.5, ay + ar * 0.42, ax - ar * 0.14, ay + ar * 0.3);
  ctx.strokeStyle = '#2B1B12';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ax - ar * 0.12, ay + ar * 0.3, ar * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#C9A227';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(x + w - 26, y + h - 2);
  ctx.lineTo(x + w - 8, y + h + 9);
  ctx.lineTo(x + w - 44, y + h - 2);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 248, 236, 0.96)';
  ctx.fill();
  const tx = ax + ar + 10;
  const maxW = x + w - tx - 10;
  text(ctx, 'BLV · CASTER', tx, y + 5, 11, '#B3261E', 'left', '800');
  let size = 17;
  while (size > 12 && labelWidth(size, call.text) > maxW) size -= 0.5;
  ctx.font = `700 ${size}px ${SANS}`;
  text(ctx, call.text, tx, y + h - size - 7, size, '#2B1B12', 'left');
  ctx.restore();
  noteBox('main', { l: x, t: y, r: x + w, b: y + h, kind: 'commentary-bubble' });
  noteBox('main', { l: ax - ar, t: ay - ar, r: ax + ar, b: ay + ar, kind: 'caster-avatar' });
  return box;
}

export function travelReadout(state) {
  const stone = state && state.delivery;
  const speed = stone && stone.moving ? Math.hypot(stone.vx, stone.vy) : 0;
  const sweep = state && state.sweeping ? Math.max(0, state.sweepHeat || 0) : (state && state.sweepHeat) || 0;
  const ice = measureIceTelemetry(state.weight, state.aimY, state.spin, sweep);
  return { speed, seconds: ice.splitSeconds || 0, sweep };
}

export function shotPaths(state) {
  const sweep = state.sweeping || state.sweepHeat ? (state.sweepHeat || 0) : 0;
  const key = `${state.weight}|${state.aimY}|${state.spin}|${sweep}`;
  if (state._pathKey === key && state._paths) return state._paths;
  const shot = { x: SHEET.hackX, y: 0, aimY: state.aimY || 0, weight: state.weight, spin: state.spin || 1 };
  const wet = predictShotTrajectory({ ...shot, sweep });
  const dry = predictShotTrajectory({ ...shot, sweep: 0 });
  state._pathKey = key;
  state._paths = { wet, dry };
  return state._paths;
}

export function yAt(points, x) {
  for (let i = 1; i < points.length; i++) {
    if (points[i].x >= x && points[i - 1].x <= x) {
      const span = points[i].x - points[i - 1].x || 1e-6;
      const t = (x - points[i - 1].x) / span;
      return points[i - 1].y + (points[i].y - points[i - 1].y) * t;
    }
  }
  return null;
}

export function pathBend(wet, dry) {
  let best = 0;
  for (let i = 0; i < dry.length; i += 2) {
    const y = yAt(wet, dry[i].x);
    if (y == null) continue;
    const gap = Math.abs(y - dry[i].y);
    if (gap > best) best = gap;
  }
  return best;
}

/** Completed ends follow the score swing. The open end uses the live call. */
export function winSeries(state) {
  const call = activeCall(state);
  const odds = callOdds(state, call);
  const rows = (state && state.endScores) || [];
  let p = 50;
  const hong = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    p = Math.max(12, Math.min(88, p + ((row.hong || 0) - (row.bach || 0)) * 7));
    hong.push(p);
  }
  const open = state.phase !== 'over' && state.phase !== 'summary' && state.shotName !== 'cup' && state.shotName !== 'summary';
  if (open) hong.push(odds.win);
  const bach = hong.map((value) => 100 - value);
  return { hong, bach, now: hong.length ? hong[hong.length - 1] : odds.win };
}
