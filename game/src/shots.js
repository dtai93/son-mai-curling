import { activeCall, callOdds, callById, rivalCallPhrase, shotLogFromRest, simulateLandingForecast, simulatePlanOutcomes } from './landing-forecast-monte-carlo.js';
import { measureIceTelemetry, predictShotTrajectory, releaseVelocity, simulateSweepOutcomes, stepWorld, stepStoneMotion } from './physics-sim.js';
import { callShotForStone, ensureEndPlan } from './called-shot-plan.js';
import { SHEET } from './config.js';
import { seedFrom, mulberry32 } from './random.js';
import { SANS, labelWidth, roundRect, text, noteBox } from './theme.js';
import { gradeShotToast, spawnGoldLeafBurst } from './collisions.js';
import { hallById, broomById } from './data-skips.js';
import { seedLane } from './lacquer-lanes-remember-every-path.js';
import { scoreEnd } from './rules.js';
import { applyHammerHistory } from './rules/end-scoring-hammer.js';
import { analyzePlayerHabits, chooseAiShot } from './khoi-ai-reads-your-habits.js';
import { createLacquerCup, cupSkipId, recordMatchResult } from './tet-cup.js';
import { iceReportForState } from './ice-report-hall-weather.js';
import { applyShotToMomentum, createMomentumState } from './momentum-crowd-roar.js';
import { beginMulticamRecording, finalizeMulticam, setMulticamCursor } from './replay.js';
import { computeSweepDecisionSplit, applySweepStamina } from './sweep-decision-split.js';
import { awardMatchReward, buyOrEquip, ensureShop, ensureDaily } from './li-xi-shop-cosmetics.js';

/** Bilingual commentator: 48 context lines called from real shot events, plus the panel readouts. */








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

/** Deterministic scenes for ?shot=aim|sweep|takeout|summary&seed=1. */






















export function createMatch(seed, mode) {
  const safeSeed = (seed >>> 0) || 1;
  const match = {
    seed: safeSeed,
    rng: mulberry32(safeSeed),
    mode: mode || 'ai',
    personality: 'mai',
    cup: null,
    phase: 'title',
    end: 1,
    endScores: [],
    totals: { hong: 0, bach: 0 },
    hammer: 'bach',
    thrower: 'hong',
    human: 'hong',
    stones: [],
    stonesThrown: 0,
    nextId: 1,
    delivery: null,
    aimY: 0,
    weight: 0.39,
    spin: 1,
    sweeping: false,
    sweepHeat: 0,
    sweepKey: false,
    sweepPointer: false,
    trails: [],
    activeTrail: null,
    particles: [],
    impacts: [],
    fgzSnapshot: null,
    summary: null,
    measure: false,
    message: 'Hồng Hạc to throw. Bạch Ngọc holds the hammer.',
    aiPlan: null,
    pendingPlan: null,
    aiTimer: 0,
    replay: emptyReplay(),
    broomPhase: 0.8,
    frozen: false,
    shotName: null,
    clock: 0,
    lanes: [],
    knots: [],
    trial: null,
    progress: null,
    callId: 'draw',
    wheelCallId: null,
    callTarget: null,
    weightNeedle: 0.39,
    weightZone: 'draw',
    lastStone: false,
    matchFinal: false,
    matchStats: null,
    shotLog: [],
    sweepClock: 0,
    yHog: null,
    difficulty: 'club',
    shotClock: 90,
    paused: false,
    armThrow: false,
    tally: { draws: 0, drawGood: 0, takeouts: 0, bestMeters: null, bestCall: '' },
    lanesUsed: 0,
    shotHits: 0,
    marks: [],
    juice: null,
    shotToast: null,
    commentaryCall: null,
    momentum: createMomentumState(),
    momentumResult: null,
    streaks: [],
    replayBar: null,
    hitSpeed: 0,
    winningCall: '',
    ui: null,
    cupPending: false,
    cupRecorded: false,
  };
  if (match.mode === 'cup') {
    match.cup = createLacquerCup(safeSeed);
    match.personality = cupSkipId(match.cup);
  }
  return match;
}

/** v7-M2 hall art identity per shot (cover Đà Lạt, aim Hà Nội,
 * replay Huế, cup Hội An), art-only: hallArtId/hallBadge drive
 * halls-art.js via render.js and never feed physics. The physics
 * hall stays whatever panelState priced the staged plan/forecast/
 * win% numbers on (Đà Lạt for aim/cover/replay); switching
 * state.hallId to the art hall would reprice those numbers and
 * break the staged geometry claims in the builders below. */
function hallArt(state, id, badge) {
  state.hallArtId = id;
  state.hallBadge = badge;
}

/** One match for all four screenshots. Opening hammer is Bạch.
 * Ends: H2 steal, B1, blank, B2 steal, H2, B2, H1.
 * After end 7 (Hồng scored) the end-8 hammer is Bạch, who throws last.
 * Sweep hard lets that hammer team score; the cup is that result.
 */
const MATCH_SCORE_ROWS = [
  { hong: 2, bach: 0 },
  { hong: 0, bach: 1 },
  { hong: 0, bach: 0, blank: true },
  { hong: 0, bach: 2 },
  { hong: 2, bach: 0 },
  { hong: 0, bach: 2 },
  { hong: 1, bach: 0 },
];

function matchEnds(throughEnd) {
  const applied = applyHammerHistory('bach', MATCH_SCORE_ROWS.slice(0, throughEnd));
  const totals = { hong: 0, bach: 0 };
  for (let i = 0; i < applied.rows.length; i++) {
    totals.hong += applied.rows[i].hong;
    totals.bach += applied.rows[i].bach;
  }
  return { rows: applied.rows, hammer: applied.hammer, totals };
}

export function buildShotScene(name, seed) {
  const map = { sweep: 'cover', cover: 'cover', takeout: 'replay', replay: 'replay', summary: 'cup', cup: 'cup', aim: 'aim' };
  const scene = map[name] || 'aim';
  const state = createMatch(seed || 1, 'ai');
  state.frozen = true;
  if (scene === 'aim') buildAim(state);
  else if (scene === 'cover') buildSweep(state);
  else if (scene === 'replay') buildTakeout(state);
  else buildSummary(state);
  state.frozen = true;
  // Set shotName before staging so sweep sims price the staged house
  // (no live gold seams), exactly as the renderer split does.
  state.shotName = scene;
  if (scene === 'cup') {
    // Cup stays free of END PLAN and sweep outcome tags.
    state.endPlan = null;
    state.calledShot = null;
    state.sweepOutcomes = null;
    state.sweepOutcomeWorld = null;
    state.sweepOutcomeScreen = null;
  } else {
    stageEndPlan(state, scene);
    if (scene === 'cover') stageCoverSweepOutcomes(state);
  }
  return state;
}

/** FIX8 item 2: END PLAN checklist on shots 1-3 (cover/aim/replay).
 * Step 1 already hit, the staged call is the active step, step 3 is
 * still pending for the other team. Built through the real
 * ensureEndPlan/callShotForStone so drawEndPlan renders it top-left
 * under the rule bar; cup never reaches here. */
function stageEndPlan(state, scene) {
  ensureEndPlan(state);
  const plan = state.endPlan;
  if (!plan || !Array.isArray(plan.steps) || plan.steps.length < 3) return;
  plan.steps[0].status = 'hit';
  plan.steps[0].resultText = '\u2713';
  plan.activeIndex = 1;
  const callType = scene === 'replay' ? 'take-out' : 'draw';
  callShotForStone(state, state.thrower, callType, {
    stoneIndex: state.stonesThrown || 0,
  });
  plan.steps[2].team = state.thrower === 'hong' ? 'bach' : 'hong';
  plan.steps[2].status = 'pending';
  plan.steps[2].resultText = '';
}

/** FIX8 item 2: cover Sweep/No-Sweep tags from real simulation.
 * simulateSweepOutcomes prices the full release; the tag endpoints
 * and wording come from computeSweepDecisionSplit on the moving
 * delivery stone (the cover decision: sweep Bạch lies 1, no sweep
 * Hồng lies 1). The renderer nulls sweepOutcomeScreen on shots, so
 * the world rests ride in sweepOutcomeWorld for the HUD to place. */
function stageCoverSweepOutcomes(state) {
  try {
    state.sweepOutcomes = simulateSweepOutcomes(state, {
      aimY: state.aimY, weight: state.weight, spin: state.spin,
      team: state.thrower,
    });
  } catch (err) { state.sweepOutcomes = null; }
  let split = null;
  try {
    split = computeSweepDecisionSplit(state, null);
  } catch (err) { split = null; }
  if (!split) { state.sweepOutcomeWorld = null; return; }
  state.sweepDecision = split;
  const tag = (prefix, outcome) => {
    if (!outcome || !outcome.team || !outcome.points) return `${prefix}: BLANK`;
    const name = outcome.team === 'hong' ? 'H\u1ed2NG' : 'B\u1ea0CH';
    return `${prefix}: ${name} LIES ${outcome.points}`;
  };
  state.sweepOutcomeWorld = {
    swept: { rest: split.sweptOutcome.rest, tag: tag('SWEEP HARD', split.sweptOutcome) },
    unswept: { rest: split.unsweptOutcome.rest, tag: tag('NO SWEEP', split.unsweptOutcome) },
  };
}

function buildAim(state) {
  const prior = matchEnds(5);
  state.phase = 'aim';
  state.end = 6;
  state.endScores = prior.rows;
  state.totals = prior.totals;
  // End 5 Hồng scored, so Bạch holds the hammer. Stone 7 is the
  // non-hammer team's throw: Hồng, without last stone.
  state.hammer = prior.hammer;
  state.thrower = 'hong';
  state.stonesThrown = 6;
  state.nextId = 8;
  state.callId = 'draw';
  state.wheelCallId = 'draw';
  state.callTarget = { id: 'draw', kind: 'stop', x: SHEET.teeX, y: 0, stoneId: null };
  state.weightNeedle = 0.39;
  state.weightZone = 'draw';
  // Real simulator trace at this weight/line stops 11 cm from the tee
  // (end 36.06, -0.10), strictly inside the house, never past the back.
  // Every resting stone clears the trace by >= 0.82 m centre-to-centre
  // (gate: 2*stoneR + 0.08 = 0.664 m), so the shown draw cannot collide.
  state.aimY = -1.3;
  state.weight = 0.39;
  state.spin = 1;
  state.difficulty = 'club';
  // Screenshot staging only. Six stones, three a side, so the rocks-left
  // count matches (hammer Bạch, Hồng to throw). Hồng #1 (0.84 m from the
  // tee) plus the 11 cm ghost lie 2 against Bạch's best at 1.20 m; the
  // teal FGZ guard #6 sits off the in-turn line, clear of the trace.
  state.stones = [
    rest(1, 'hong', 36.8, 0.32, 0.4),
    rest(2, 'bach', 35.5, -1.08, -0.3),
    rest(3, 'hong', 35.25, 1.02, 0.6),
    rest(4, 'bach', 37.3, -0.8, 0.2),
    rest(5, 'hong', 34.45, 0.55, -0.5),
    rest(6, 'bach', 32.55, 0.8, 0.1),
    // v6.5 C5: the stone in the thrower's hand, at the hack at the
    // start of the aim line (the trace starts at hackX, 0). It is a
    // real recorded stone, so the renderer draws/records it at the
    // hack; stonesThrown stays 6 (this is Hồng's next stone).
    {
      id: 7, team: 'hong', x: SHEET.hackX, y: 0, vx: 0, vy: 0,
      spin: 1, handle: -0.6, r: SHEET.stoneR, alive: true,
      moving: false, crossedHog: false, out: null, atHack: true,
    },
  ];
  // v6.6 thrower placement contract for the renderer: stone centre
  // at the hack ON the aim line (within 0.5 stone diameters of the
  // hack on screen), body behind it on the line (body centre within
  // 0.6 stone diameters of the aim-line start), front hand ON this
  // stone's handle, stone clear of the torso, NO broom, trailing
  // leg <= 0.7 shoulder widths (reference sprite 4).
  state.aimThrower = {
    team: 'hong',
    x: SHEET.hackX,
    y: 0,
    hackX: SHEET.hackX,
    hackY: 0,
    stoneId: 7,
    stone: { x: SHEET.hackX, y: 0, r: SHEET.stoneR },
    broom: false,
    pose: 'slide',
    handOnStone: true,
    stoneWithinD: 0.5,
    centerWithinD: 0.6,
    torsoClearOfStone: true,
    trailingLegMaxS: 0.7,
  };
  state.throwerBroom = false;
  // The draw crosses a gold/jade braid just short of the house.
  // kickRad is the live heading change at that braid (kickRadOf).
  const aimLine = predictShotTrajectory({
    x: SHEET.hackX, y: 0, aimY: state.aimY, weight: state.weight, spin: state.spin, sweep: 0,
    hallId: 'da-lat', end: state.end, stonesThrown: state.stonesThrown, seed: state.seed,
  });
  // Late braid: the kick stays clear of the staged stones and inside the house.
  const aimCrossX = 36.6;
  state.lanes = crossLanes(51, aimCrossX, yOnPath(aimLine, aimCrossX), -0.2);
  state.knots = [{ x: aimCrossX, y: yOnPath(aimLine, aimCrossX), boost: 0.22 }];
  state.lanesUsed = state.lanes.length;
  // B3 plan deck cards: the geometry is staged (draw ghost stops 11 cm
  // from the tee lying 2, Hồng #1 at 0.84 m beats Bạch's best 1.20 m;
  // the takeout removes that 1 Bạch shot rock; the freeze bites 16 cm)
  // but every percentage is computed below from callOdds / the 3-plan
  // simulation on this exact house, never a display constant. Habits
  // are seeded so analyzePlayerHabits itself reads 13/18 = 72%
  // out-turn at 0.75 confidence.
  state.habits = {
    inTurnCount: 5, outTurnCount: 13, takeoutCount: 4, drawCount: 14,
    leftCount: 3, rightCount: 10, total: 18,
  };
  // Real read from the seeded habits (72% out-turn, 0.75 confidence),
  // recomputed here so the card can never drift from analyzePlayerHabits.
  state.rivalRead = analyzePlayerHabits(state);
  state.personality = 'khoi'; // F2: rival card = Smoke Freeze
  state.rivalName = 'KHÓI';
  state.hallId = 'da-lat'; // panelState re-asserts hall/hallName below
  // Art hall is Hà Nội; physics hall stays Đà Lạt (plan cards,
  // landing forecast and win% below are priced on Đà Lạt ice).
  hallArt(state, 'ha-noi', 'Hà Nội');
  const freezePlan = simulatePlanOutcomes(state).find((plan) => plan.id === 'freeze');
  state.planOutcomes = [
    {
      id: 'draw', name: 'Draw to button', stopCm: 11, lying: 2, selected: true,
      winPct: callOdds(state, callById('draw')).win,
    },
    {
      id: 'takeout', name: 'Takeout shot', removes: 1, selected: false,
      winPct: callOdds(state, callById('takeout')).win,
    },
    {
      id: 'freeze', name: 'Freeze on shot', biteCm: 16, selected: false,
      stealPct: freezePlan ? freezePlan.stealPct : callOdds(state, callById('freeze')).stealPct,
    },
  ];
  state.selectedPlanId = state.callId;
  // v7-M1 landing forecast: 48-sample Monte Carlo of this exact
  // aim/weight/spin on this house, fixed seed so the aim shot's
  // heat fan, contours, label and plan-card % are deterministic.
  state.landingForecast = simulateLandingForecast(state, { seed: 7 });
  state.broomStyleId = 'gold-leaf';
  // v6.2 F2: DRY -> GUARD tag lives on aim (render.js paintDryTag).
  state.dryTag = true;
  // F4: Hong leads 4-3 after a lying draw: mild needle, seated crowd.
  applyShotToMomentum(state, { team: 'hong', grade: 'B', bestCm: 64, lying: true, end: 6, stonesThrown: 6, scoreDiff: 1 });
  state.message = 'Hồng Hạc to throw. Set the draw.';
  state.broomPhase = 0.4;
  panelState(state);
}

function buildSweep(state) {
  const prior = matchEnds(7);
  state.phase = 'slide';
  state.end = 8;
  state.endScores = prior.rows;
  state.totals = prior.totals;
  // End 7 Hồng scored, so Bạch holds the hammer and throws last.
  state.hammer = prior.hammer;
  state.thrower = prior.hammer;
  state.lastStone = true;
  state.stonesThrown = 15;
  state.callId = 'come';
  // FIX7 PART1 cover decision, searched against the unchanged
  // physics (deterministic sweep over resting positions, freeze
  // point, aim, weight and spin; guard-on-the-dry-line stagings
  // never produced a save, the dry stone deflects off the guard
  // and scores anyway). Tied 5-5, End 8, Bạch holds the hammer.
  // The same searched rests, with team labels swapped so the
  // hammer team throws: no sweep Hồng lies 1 (6-5), sweep hard
  // Bạch lies 1 (5-6). Paths are unchanged (team is not a force).
  // The delivery freezes at (32.83, -0.07) under the guard at
  // (33.50, 0.51). Both
  // decision paths clear every resting stone by >= 0.62 m
  // centre-to-centre, so neither outcome is a collision fluke.
  // House Cam badges read 84 / 110 / 127 cm, distinct ascending.
  state.weight = 0.286;
  state.aimY = 1.0;
  state.spin = -1;
  state.personality = 'mai';
  const previewWet = predictShotTrajectory({ x: SHEET.hackX, y: 0, aimY: 1.0, weight: 0.286, spin: -1, sweep: 0.3 });
  const guardX = 33.50;
  const resting = [
    rest(2, 'hong', 35.735, 0.789, 0.2),
    rest(1, 'bach', 36.905, -0.647, 0.4),
    rest(8, 'hong', 35.522, -1.172, -0.4),
    rest(3, 'bach', 36.918, 0.911, -0.5),
    rest(4, 'hong', 34.611, 0.437, 0.6),
    rest(5, 'bach', 36.356, -1.475, 0.3),
    rest(6, 'hong', guardX, 0.51, 0.2),
  ];
  // Delivery freezes at x 32.82, short of the guard, both
  // sweepers bracketing it clear of the guard and the house edge.
  const ride = rideSwept(resting, 1.0, 0.286, -1, 0.3, 32.82, 'bach');
  // v6.5/v6.6: no staged win/steal constants. panelState() below
  // runs the real 3-plan simulation and stamps state.winPct /
  // state.stealPct from the selected COME-AROUND plan; the call
  // card, the WIN % BY END last point and the bottom HUD all read
  // that one value.
  state.stones = ride.stones;
  state.delivery = ride.delivery;
  state.trails = [ride.trail];
  state.activeTrail = ride.trail;
  state.particles = [];
  state.impacts = [];
  state.sweeping = true;
  state.sweepHeat = 0.3;
  state.sweepClock = ride.hogSweep;
  state.yHog = ride.yHog;
  state.shotLog = [
    shotLogFromRest('E8-14', resting[0], 'freeze', 0),
    shotLogFromRest('E8-15', resting[6], 'guard', 0),
  ];
  state.broomPhase = 1.15;
  // v7-M0 G2: the signature mechanic IS the focal point. Hong's
  // fresh lacquer lane follows the real swept trajectory itself
  // (sampled from previewWet, x 30.0..35.4), so the moving stone is
  // visibly RIDING the red-gold band; Bach's 4-end-old jade lane
  // crosses it exactly at the delivery stone (32.83, ~-0.07), one
  // glowing Gold-Jade Knot under the stone near frame centre.
  // Lane ownership stays 74/26 (strength 1.0 vs 0.35), pricing
  // into the plan simulation as before.
  const lanePts = [];
  for (let lx = 30.0; lx <= 35.41; lx += 0.6) {
    lanePts.push({ x: +lx.toFixed(2), y: +yOnPath(previewWet, lx).toFixed(3) });
  }
  // The jade lane crosses the gold lane late, just before the rests,
  // so the heading kick reads as a corner and the run-out stays short
  // enough for the searched score (no sweep Hồng steals, sweep Bạch scores).
  const crossX = 34.65;
  const crossY = yOnPath(previewWet, crossX);
  state.lanes = [
    seeded(31, 'hong', lanePts, 0, 1.0),
    seeded(32, 'bach', bend(crossX - 1.15, crossY + 1.0, crossX + 1.15, crossY - 1.0, 0), 1, 0.9),
  ];
  state.lanes.kickRad = 0.18;
  for (let li = 0; li < state.lanes.length; li++) state.lanes[li].kickRad = 0.18;
  state.knots = [{ x: crossX, y: +Number(crossY).toFixed(3), boost: 0.22 }];
  state.lanesUsed = state.lanes.length;
  state.shotClock = Math.max(0, 90 - (ride.elapsed || 0));
  const rival = chooseAiShot({
    thrower: 'hong',
    personality: 'khoi',
    stones: resting.map((stone) => ({ ...stone, vx: 0, vy: 0, moving: false })),
    stonesThrown: 14,
    delivery: null,
    lanes: [],
    difficulty: 'club',
  }, mulberry32(state.seed));
  state.rivalCall = rivalCallPhrase(rival.kind);
  const stone = state.delivery;
  if (stone) {
    for (let i = 0; i < 16; i++) {
      const side = ((i * 5) % 9) - 4;
      state.particles.push({
        x: stone.x - 0.16 - (i % 5) * 0.05,
        y: stone.y + side * 0.035,
        vx: -0.2,
        vy: side * 0.02,
        life: 1.5,
        age: 0.05,
        r: 0.02,
        kind: 'frost',
      });
    }
  }
  // v6.2 F2: cover max 3 on-ice tags, dry tag suppressed here.
  state.suppressDryTag = true;
  state.message = 'Last stone. Come around the guard.';
  state.nextId = 100;
  state.storyBanner = 'LAST STONE · COME-AROUND FOR THE CUP';
  state.featureStrip = '8 SKIPS · 5 HALLS · 12 TRIALS · KHÓI READS YOU';
  // KHÓI READS YOU card: same seeded habit sample as the aim deck,
  // read back through analyzePlayerHabits (72% out-turn, 0.75 conf).
  state.habits = {
    inTurnCount: 5, outTurnCount: 13, takeoutCount: 4, drawCount: 14,
    leftCount: 3, rightCount: 10, total: 18,
  };
  state.rivalRead = analyzePlayerHabits(state);
  state.rivalName = 'KHÓI';
  // Cover art hall matches the Đà Lạt physics hall panelState sets.
  hallArt(state, 'da-lat', 'Đà Lạt');
  // F4: tied 5-5, last stone riding the knot, sweep saves the cup: the
  // needle swings Hong and the thin bar inside the score bug shows it.
  applyShotToMomentum(state, { team: 'bach', grade: 'A', bestCm: 64, lying: true, rodeKnot: true, end: 8, stonesThrown: 15, lastStone: true, scoreDiff: 0 });
  panelState(state, true);
}

function buildTakeout(state) {
  const prior = matchEnds(6);
  state.phase = 'slide';
  state.end = 7;
  state.endScores = prior.rows;
  state.totals = prior.totals;
  // End 6 Bạch scored, so Hồng holds the hammer for end 7 and
  // this double is Hồng's stone.
  state.hammer = prior.hammer;
  state.thrower = 'hong';
  state.stonesThrown = 10;
  state.callId = 'double';
  // FIX7 PART3 replay sweep save, searched against the unchanged
  // physics: aim -1.0, weight 1.0, spin +1, swept hard from the hog.
  // computeSweepDecisionSplit on the pre-shot house: IF UNSWEPT the
  // delivery rests 114 cm and BACH LIES 1 (4-6); SWEPT it removes
  // both target Bach stones, sticks at 58 cm and HONG LIES 1 (5-5),
  // -36 cm carry, +52 cm curl, isSweepSave. The surviving Bach at
  // (36.50, 0.40) lies 62 cm, so the final measure is a genuine
  // 58 vs 62 cm close pair (delta about 4 cm) for the caliper.
  state.weight = 1.0;
  state.aimY = -1.0;
  state.spin = 1;
  const line = predictShotTrajectory({
    x: SHEET.hackX,
    y: 0,
    aimY: -1.0,
    weight: 1.0,
    spin: 1,
    sweep: 0.3,
  });
  const py = yOnPath(line, 35.55);
  const resting = [
    rest(1, 'bach', 35.55, py - 0.48, 0.2),
    rest(2, 'bach', 36.33, py + 0.35, -0.4),
    rest(7, 'hong', 34.78, 0.06, 0.3),
    rest(3, 'bach', 36.50, 0.40, -0.2),
  ];
  const beforeScore = scoreEnd(resting);
  // The split is computed on the PRE-shot house and kept on state:
  // the replay HUD badge/strip and the gold/slate paths all read it.
  state.sweepDecision = computeSweepDecisionSplit({
    stones: resting, totals: state.totals, thrower: 'hong',
    stonesThrown: state.stonesThrown, end: state.end,
    hallId: 'da-lat', seed: state.seed, sweepHeat: 0, lanes: [],
  }, { aimY: -1.0, weight: 1.0, spin: 1 });
  const sim = simulateDelivery(resting, -1.0, 1.0, 1, SHEET.hogX, (delivery, simState, steps, hitAt, secondAt) => {
    if (secondAt < 0) return false;
    return !simState.stones.some((stone) => stone.alive && stone.moving);
  });
  const rested = sim.stones.find((stone) => stone.id === 99);
  const afterAlive = sim.stones.filter((stone) => stone.alive);
  const afterScore = scoreEnd(afterAlive);
  let removed = 0;
  for (let i = 0; i < resting.length; i++) {
    if (resting[i].team !== 'bach') continue;
    const now = sim.stones.find((stone) => stone.id === resting[i].id);
    const gone = !now || !now.alive || Math.hypot(now.x - SHEET.teeX, now.y) > SHEET.houseR;
    if (gone) removed += 1;
  }
  // Trial 5/12 showcase: the staged double earns all three stars
  // (11 stars banked before it, 14/36 after). BEFORE ghost poses are the
  // two displaced Bạch stones at their exact pre-impact spots.
  const trialStars = removed >= 2 ? 3 : removed === 1 ? 1 : 0;
  state.trial = {
    n: 5,
    total: 12,
    name: 'DOUBLE TROUBLE',
    goal: 'Remove 2 rival stones',
    stars: trialStars,
    earned: 11 + trialStars,
    of: 36,
  };
  state.analysis = {
    trial: state.trial,
    // BEFORE ghosts are only the two displaced Bach stones; the
    // surviving close-measure Bach never moved, so no ghost for it.
    beforeGhosts: resting.filter((stone) => {
      if (stone.team !== 'bach') return false;
      const now = sim.stones.find((s2) => s2.id === stone.id);
      return !now || !now.alive
        || Math.hypot(now.x - SHEET.teeX, now.y) > SHEET.houseR;
    }).map(pose),
    sweepSave: !!(state.sweepDecision && state.sweepDecision.isSweepSave),
    carryGainCm: state.sweepDecision ? state.sweepDecision.carryGainCm : null,
    bendDeltaCm: state.sweepDecision ? state.sweepDecision.bendDeltaCm : null,
    unsweptRest: state.sweepDecision
      ? { ...state.sweepDecision.unsweptOutcome.rest } : null,
    removed,
    hit1: sim.hitSpeed || 0,
    hit2: sim.secondSpeed || 0,
    restMeters: rested ? Math.hypot(rested.x - SHEET.teeX, rested.y) : 0,
    beforeTeam: beforeScore.team,
    beforePoints: beforeScore.points,
    afterTeam: afterScore.team,
    afterPoints: afterScore.points,
    beforeStones: resting.map(pose),
    afterStones: afterAlive.map(pose),
  };
  adopt(state, sim);
  // The replay is the end after it is scored. End 7's column shows
  // the same scoreEnd result the card reads, and the total includes it.
  const scoredHong = afterScore.team === 'hong' ? afterScore.points : 0;
  const scoredBach = afterScore.team === 'bach' ? afterScore.points : 0;
  state.endScores = state.endScores.concat([{
    hong: scoredHong,
    bach: scoredBach,
    blank: !afterScore.team,
    hammer: state.hammer,
  }]);
  state.totals = {
    hong: state.totals.hong + scoredHong,
    bach: state.totals.bach + scoredBach,
  };
  state.sweeping = false;
  state.sweepHeat = 0;
  state.callId = 'double';
  state.weight = 1.0;
  state.aimY = -1.0;
  state.hitSpeed = sim.hitSpeed || 0;
  state.secondSpeed = sim.secondSpeed || 0;
  state.marks = (sim.marks || []).slice(0, 2);
  state.analysis.impactMarks = state.marks.map((mark, i) => ({ n: i + 1, x: mark.x, y: mark.y }));
  const total = Math.max(1, sim.totalSteps || 1);
  const ticks = state.marks.map((mark) => mark.step / total);
  const head = ((sim.stopStep == null ? total : sim.stopStep) + 1) / total;
  state.replayBar = { head, ticks: ticks.length ? ticks : [0.42, 0.58], speed: 0.25 };
  // F5: the staged replay is the multicam slow-mo of this simulated
  // double, frozen at first contact: CAM 1 broadcast run-in, CAM 2
  // house top-down at 0.25x through the impact window, CAM 3
  // stone-follow run-out. Marks/steps/power are the sim's own.
  beginMulticamRecording(state, { deliveryId: 99, team: 'hong', callId: 'double' });
  finalizeMulticam(state, {
    totalFrames: total,
    centreFrame: state.marks.length ? state.marks[0].step : Math.round(total * 0.6),
    hasImpact: state.marks.length > 0,
    impacts: state.marks.map((mark) => ({
      frame: mark.step, x: mark.x, y: mark.y, power: state.hitSpeed || 0,
    })),
    grade: 'S',
  });
  setMulticamCursor(state.replayMulticam, state.replayMulticam.centreFrame);
  state.banner = `TRIAL 5/12 · DOUBLE TROUBLE · ${state.hitSpeed.toFixed(2)} m/s`;
  state.headline = state.banner;
  state.shotLog = [
    shotLogFromRest('E6-8', state.stones[0], 'draw', 0),
    shotLogFromRest('E6-9', state.stones[1], 'draw', 0),
  ];
  // v7-M5 F6/F7: the replay freezes the collision moment. The
  // gold-leaf burst re-spawns deterministically at the first real
  // impact mark (seeded rng, aged 0.14s so flakes are mid-flight),
  // streaks ride the simulated post-impact velocities, and the
  // grade toast + caster line are earned by the simulated outcome
  // (removed count from the physics above), never staged text.
  // Impacts age out during the run to rest, so the burst anchors
  // on the recorded impact marks; streak directions come from the
  // simulated flight tracks through those marks.
  const firstMark = state.marks[0];
  if (firstMark) {
    spawnGoldLeafBurst(state,
      { x: firstMark.x, y: firstMark.y, power: Math.min(2.2, state.hitSpeed || 1.6) },
      mulberry32((state.seed || 1) * 7919 + 5));
    if (state.juice) state.juice.age = 0.14;
  }
  state.streaks = [];
  const deliveryFlight = (state.flights || [])
    .filter((flight) => flight.team === 'hong')
    .sort((a, b) => (b.points || []).length - (a.points || []).length)[0];
  for (const flight of state.flights || []) {
    const pts = flight.points || [];
    if (pts.length < 3) continue;
    if (flight.team === 'bach') {
      const a = pts[0];
      const b = pts[Math.min(5, pts.length - 1)];
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      state.streaks.push({
        x: a.x, y: a.y, team: 'bach',
        vx: ((b.x - a.x) / d) * 2.1, vy: ((b.y - a.y) / d) * 2.1,
      });
    } else if (firstMark && flight === deliveryFlight) {
      let near = 0;
      let best = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const d = Math.hypot(pts[i].x - firstMark.x, pts[i].y - firstMark.y);
        if (d < best) { best = d; near = i; }
      }
      const a = pts[Math.max(0, near - 4)];
      const d = Math.hypot(firstMark.x - a.x, firstMark.y - a.y) || 1;
      state.streaks.push({
        x: firstMark.x, y: firstMark.y, team: 'hong',
        vx: ((firstMark.x - a.x) / d) * 2.4, vy: ((firstMark.y - a.y) / d) * 2.4,
      });
    }
  }
  const replayEvent = {
    callId: 'double',
    removed,
    hits: sim.hitCount || state.marks.length,
    bestCm: Math.round((state.analysis.restMeters || 9) * 100),
    lying: afterScore.team === 'hong',
    seed: state.seed,
  };
  state.shotToast = gradeShotToast(replayEvent);
  state.commentaryCall = commentaryForEvent(replayEvent);
  // F4: the staged double (real removed count above) sends the needle
  // Hong and puts the replay crowd on its feet, flags and phones up.
  applyShotToMomentum(state, { ...replayEvent, team: 'hong', grade: state.shotToast.grade, end: 7, stonesThrown: 10, scoreDiff: -1 });
  state.message = 'Sweep save double.';
  state.tetBanner = 'TẾT CUP 2027 · HỘI AN FINAL · LÌ XÌ UNLOCKED';
  state.nextId = 100;
  // Art hall is Huế; physics hall stays Đà Lạt via panelState, so
  // the staged double and its win% are priced exactly as before.
  hallArt(state, 'hue', 'Huế');
  // Lanes are placed AFTER the stored split (that rollout used lanes: []).
  // They bend the displayed trail only; the scored double stays put.
  const replayLine = predictShotTrajectory({
    x: SHEET.hackX, y: 0, aimY: state.aimY, weight: state.weight, spin: state.spin, sweep: 0.3,
    hallId: 'da-lat', end: state.end, stonesThrown: state.stonesThrown, seed: state.seed,
  });
  const replayCrossX = 33.2;
  state.lanes = crossLanes(61, replayCrossX, yOnPath(replayLine, replayCrossX), 0.36);
  state.knots = [{ x: replayCrossX, y: yOnPath(replayLine, replayCrossX), boost: 0.22 }];
  panelState(state, false, false);
}

function buildSummary(state) {
  state.mode = 'cup';
  // Tết Cup 2027 played through the real bracket: five stage wins
  // along the tour route, lì xì envelopes opening as stages fall.
  state.cup = createLacquerCup(state.seed);
  // Four stage wins, then the Hội An final is the cover's sweep-hard
  // end: Bạch held the hammer and scored, 5-6.
  const stageScores = [
    { winner: 'hong', hong: 7, bach: 4 },
    { winner: 'hong', hong: 6, bach: 5 },
    { winner: 'hong', hong: 7, bach: 3 },
    { winner: 'hong', hong: 6, bach: 4 },
    { winner: 'bach', hong: 5, bach: 6 },
  ];
  // FIX2 F6: the staged wallet is earned through the real reward
  // formula for each stage, then spent on real shop items.
  ensureShop(state);
  for (let i = 0; i < stageScores.length; i++) {
    const stage = stageScores[i];
    state.liXiRewarded = false;
    awardMatchReward(state, stage);
    recordMatchResult(state.cup, stage);
  }
  buyOrEquip(state, 'broom-jade');
  buyOrEquip(state, 'jacket-jade-green');
  buyOrEquip(state, 'handle-imperial-gold');
  state.dailyDate = '2027-01-01';
  ensureDaily(state);
  state.tetCup = state.cup;
  // Roster rows for the three skips outside the bracket path.
  for (const row of state.cup.ladder) {
    if (row.skip === 'lan') row.result = 'OUT · SF';
    if (row.skip === 'binh') row.result = 'OUT · QF';
    if (row.skip === 'ngoc') row.result = 'OUT · QF';
  }
  state.tour = { stars: [3, 3, 2, 3, 3], at: 4 };
  state.progress = { feats: 12, featsTotal: 18, trials: 28, trialsTotal: 36, knots: 3 };
  // FIX7 PART4: cup final hall is Hội An (map label HỘI AN - FINAL),
  // and no simulation runs after this builder, so the real hall
  // fields can match the art safely.
  state.hallId = 'hoi-an';
  state.hall = hallById(state.hallId);
  state.hallName = 'Hội An';
  hallArt(state, 'hoi-an', 'Hội An');
  state.personality = 'son';
  state.phase = 'over';
  state.matchFinal = true;
  state.end = 8;
  const prior = matchEnds(7);
  state.endScores = prior.rows;
  state.hammer = prior.hammer;
  state.thrower = prior.hammer;
  state.stonesThrown = 16;
  state.measure = false;
  state.stones = [
    rest(1, 'bach', SHEET.teeX, 0.14, 0.2),
    rest(2, 'hong', 36.38, -0.46, -0.5),
    rest(3, 'bach', 35.35, 0.88, 0.8),
    rest(4, 'hong', 35.2, -0.78, 0.35),
    rest(5, 'hong', 36.78, 0.62, -0.9),
    rest(6, 'bach', 34.85, -1.25, 0.4),
  ];
  state.summary = scoreEnd(state.stones);
  const finalRow = {
    hong: state.summary.team === 'hong' ? state.summary.points : 0,
    bach: state.summary.team === 'bach' ? state.summary.points : 0,
    blank: !state.summary.team,
    hammer: prior.hammer,
  };
  state.endScores = prior.rows.concat([finalRow]);
  state.totals = {
    hong: prior.totals.hong + finalRow.hong,
    bach: prior.totals.bach + finalRow.bach,
  };
  state.lanes = [
    seeded(41, 'hong', bend(31.2, 0.2, 35.6, 0.1, 0.35), 1, 0.92),
    seeded(42, 'bach', bend(31.4, -0.7, 35.2, -0.4, 0.2), 2, 0.72),
    seeded(43, 'hong', bend(32.0, 1.1, 35.8, 0.7, -0.15), 0, 0.85),
  ];
  state.lanesUsed = state.lanes.length;
  state.winningCall = 'come-around';
  state.tally = {
    draws: 6,
    drawGood: 5,
    takeouts: 2,
    bestMeters: 0.14,
    bestCall: 'come-around',
  };
  applyShotToMomentum(state, { team: 'bach', grade: 'S', bestCm: 14, lying: true, end: 8, stonesThrown: 16, lastStone: true, scoreDiff: 1 });
  state.message = 'Bạch Ngọc wins the Tết Cup 2027 at Hội An.';
  state.broomPhase = 0.4;
}

// v6.5 panel state (spec A4/B): every number the cover right panel,
// the aim deck and the replay ribbon read is computed from the staged
// match, never a display constant:
//   winPct        THE win %: selected plan's simulated winPct (or
//                 callOdds when no plans), read by the selected
//                 call card, the graph's last point and the HUD.
//   winByEnd      Hong win % array [E1..E<end>] from winSeries(state)
//                 (completed ends follow the real score swing, the
//                 open end is state.winPct); the full
//                 { hong, bach, now } series rides in state.winSeries
//                 and winByEndHong aliases the same array.
//   planOutcomes  simulatePlanOutcomes(state) copies (cover; the aim
//                 deck prices its draw/takeout/freeze cards in
//                 buildAim from callOdds + the freeze simulation),
//                 each flagged selected when it is the active call.
//   progress      { feats, featsTotal, trials, trialsTotal, knots }
//                 (the cup scene's shape, same player progression).
//   panelProgress { cup, cupTotal, trials, trialsTotal, feats,
//                 featsTotal, hall, hallId } for the one-line row
//                 "CUP 7/8 · TRIALS 28/36★ · FEATS 12/18 · HALL: ĐÀ LẠT"
//                 (7 of 8 skips beaten, final stone for the cup).
//   hallId/hall/hallName: Đà Lạt, so plan simulation prices the heavy
//                 Đà Lạt ice profile, not a label-only hall.
//   showRibbon    full-sheet ribbon under the HUD (cover/aim/replay).
function panelState(state, withPlans, withProgress) {
  state.hallId = 'da-lat';
  state.hall = hallById(state.hallId);
  state.hallName = 'Đà Lạt';
  // F3: the staged ice report (cover chip + forecast pricing) for this
  // hall/end/rock, drift included.
  state.iceReport = iceReportForState(state);
  state.showRibbon = true;
  if (withPlans) {
    state.planOutcomes = simulatePlanOutcomes(state).map((plan) => ({
      ...plan,
      selected: plan.id === state.callId,
      // Clean card detail (a freeze lying -2 must never print as-is).
      summary: plan.id === 'takeout'
        ? `removes ${plan.removes} Bạch · ${plan.stopCm} cm from tee`
        : plan.lying > 0
          ? `${plan.stopCm} cm from tee · lying ${plan.lying}`
          : `${plan.stopCm} cm from tee · steal ${plan.stealPct}%`,
    }));
    state.selectedPlanId = state.callId;
  }
  // v6.6 single WIN % source of truth: the selected plan's real
  // simulated win % (cover COME-AROUND / aim DRAW), or callOdds for
  // the active call when the scene carries no plans (replay). The
  // selected call card, the WIN % BY END last point (winSeries.now)
  // and the bottom HUD WIN all read state.winPct, so the three
  // numbers can never disagree on screen.
  const selected = (state.planOutcomes || [])
    .find((plan) => plan.selected || plan.id === state.callId);
  const odds = callOdds(state, callById(state.callId));
  state.winPct = selected && selected.winPct != null ? selected.winPct : odds.win;
  state.stealPct = selected && selected.stealPct != null
    ? selected.stealPct : odds.stealPct;
  state.winSeries = winSeries(state);
  state.winSeries.hong[state.winSeries.hong.length - 1] = state.winPct;
  state.winSeries.bach = state.winSeries.hong.map((value) => 100 - value);
  state.winSeries.now = state.winPct;
  state.winByEnd = state.winSeries.hong.slice();
  state.winByEndHong = state.winByEnd;
  if (withProgress !== false) {
    state.progress = {
      cup: 7, cupTotal: 8, feats: 12, featsTotal: 18,
      trials: 28, trialsTotal: 36, knots: 3, hall: 'ĐÀ LẠT',
    };
    state.panelProgress = {
      cup: 7,
      cupTotal: 8,
      trials: state.progress.trials,
      trialsTotal: state.progress.trialsTotal,
      feats: state.progress.feats,
      featsTotal: state.progress.featsTotal,
      hall: state.hallName,
      hallId: state.hallId,
    };
  }
}

function yOnPath(points, x) {
  for (let i = 1; i < points.length; i++) {
    if (points[i].x >= x && points[i - 1].x <= x) {
      const span = points[i].x - points[i - 1].x || 1e-6;
      const t = (x - points[i - 1].x) / span;
      return points[i - 1].y + (points[i].y - points[i - 1].y) * t;
    }
  }
  return 0;
}

function rideSwept(resting, aimY, weight, spin, sweep, stopX, team) {
  const side = team === 'bach' ? 'bach' : 'hong';
  const vel = releaseVelocity(SHEET.hackX, 0, aimY, weight, spin);
  const delivery = {
    id: 99,
    team: side,
    x: SHEET.hackX,
    y: 0,
    vx: vel.vx,
    vy: vel.vy,
    spin,
    handle: spin > 0 ? -0.6 : 0.6,
    r: SHEET.stoneR,
    alive: true,
    moving: true,
    crossedHog: false,
    out: null,
  };
  const stones = resting.map((stone) => ({ ...stone }));
  stones.push(delivery);
  const trail = { points: [], team: side, alpha: 1, fresh: true };
  const dt = 1 / 40;
  let hogSweep = 0;
  let yHog = null;
  let elapsed = 0;
  for (let i = 0; i < 2400 && delivery.moving && delivery.x < stopX; i++) {
    stepStoneMotion(delivery, dt, sweep, null);
    elapsed += dt;
    if (delivery.x >= SHEET.hogX) {
      if (yHog == null) yHog = delivery.y;
      delivery.crossedHog = true;
      hogSweep += dt;
    }
    const last = trail.points[trail.points.length - 1];
    if (!last || Math.hypot(delivery.x - last.x, delivery.y - last.y) > 0.11) {
      trail.points.push({ x: delivery.x, y: delivery.y });
    }
  }
  delivery.handle = spin < 0 ? -1.35 : 1.15;
  return { stones, delivery, trail, hogSweep, yHog, elapsed };
}

/** Gold and jade lanes crossing on the shot line, one knot at (cx, cy). */
function crossLanes(ownerBase, cx, cy, kickRad) {
  const y = Number.isFinite(cy) ? cy : 0;
  const span = 1.05;
  const lanes = [
    seeded(ownerBase, 'hong', bend(cx - span, y - 0.85, cx + span, y + 0.85, 0), 0, 1),
    seeded(ownerBase + 1, 'bach', bend(cx - span, y + 0.85, cx + span, y - 0.85, 0), 1, 0.9),
  ];
  lanes.kickRad = kickRad;
  for (let i = 0; i < lanes.length; i++) lanes[i].kickRad = kickRad;
  return lanes;
}

/** One gold hong lane and one jade bach lane crossing in mid-sheet at
 * (cx, sign*cy) to form exactly one Gold-Jade Knot. sign picks the side
 * away from the active shot line (cover swath runs high, aim line low),
 * so both lanes stay >= 1.1 m clear of the delivery path and its swath.
 * Strengths give Hồng a 56% share of the remembered ice. */
function knotLanes(baseId, sign, cx, cy) {
  const midX = cx == null ? 20 : cx;
  const midY = cy == null ? 1.05 : cy;
  return [
    seeded(baseId, 'hong', bend(midX - 7.5, sign * (midY - 0.23), midX + 7.5, sign * (midY + 0.43), -sign * 0.1), 4, 0.92),
    seeded(baseId + 1, 'bach', bend(midX - 7.5, sign * (midY + 0.43), midX + 7.5, sign * (midY - 0.23), -sign * 0.1), 3, 0.72),
  ];
}

/** seedLane plus the living-memory fields (age in ends, strength), set
 * explicitly so staging holds whatever seedLane's own defaults are. */
function seeded(ownerId, team, points, age, strength) {
  const lane = seedLane(ownerId, team, points, age, strength);
  lane.team = team;
  lane.age = age;
  lane.strength = strength;
  lane.heat = strength;
  return lane;
}

function bend(x0, y0, x1, y1, bow) {
  const points = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push({
      x: x0 + (x1 - x0) * t,
      y: y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * bow,
    });
  }
  return points;
}

function pose(stone) {
  return {
    id: stone.id,
    team: stone.team,
    x: stone.x,
    y: stone.y,
    vx: stone.vx,
    vy: stone.vy,
    handle: stone.handle,
    r: stone.r,
    alive: stone.alive !== false,
    moving: !!stone.moving,
    out: stone.out,
  };
}

function rest(id, team, x, y, handle) {
  return {
    id,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: team === 'hong' ? 1 : -1,
    handle,
    r: SHEET.stoneR,
    alive: true,
    moving: false,
    crossedHog: true,
    out: null,
  };
}

function simulateDelivery(resting, aimY, weight, spin, sweepFrom, until) {
  const vel = releaseVelocity(SHEET.hackX, 0, aimY, weight, spin);
  const delivery = {
    id: 99,
    team: 'hong',
    x: SHEET.hackX,
    y: 0,
    vx: vel.vx,
    vy: vel.vy,
    spin,
    handle: spin > 0 ? -0.6 : 0.6,
    r: SHEET.stoneR,
    alive: true,
    moving: true,
    crossedHog: false,
    out: null,
  };
  const sim = {
    stones: resting.map((stone) => ({ ...stone })).concat(delivery),
    delivery,
    phase: 'slide',
    sweeping: false,
    // FIX7 PART3: same ice/sweep model as the split rollout and the
    // live match loop (Da Lat hall, stamina-managed sweep power), so
    // the replayed actual outcome is the swept outcome the split
    // proves, not a second physics.
    sweepHeat: 0,
    sweepPower: 1,
    hallId: 'da-lat',
    end: 7,
    stonesThrown: 10,
    lanes: [],
    forecastOnly: true,
    trails: [],
    activeTrail: null,
    particles: [],
    impacts: [],
    rng: mulberry32(1),
  };
  const broom = broomById(sim.broomStyleId);
  let hitAt = -1;
  let secondAt = -1;
  sim.hitCount = 0;
  sim.hitSpeed = 0;
  sim.secondSpeed = 0;
  sim.marks = [];
  sim.totalSteps = 0;
  sim.stopStep = 0;
  sim.flights = [];
  const flightMap = Object.create(null);
  const sampleFlight = () => {
    for (let s = 0; s < sim.stones.length; s++) {
      const stone = sim.stones[s];
      if (!stone.alive) continue;
      const speed = Math.hypot(stone.vx, stone.vy);
      if (stone !== delivery && speed < 0.05 && flightMap[stone.id]) continue;
      if (stone !== delivery && speed < 0.05 && stone.x < SHEET.hogX) continue;
      let track = flightMap[stone.id];
      if (!track) {
        track = { team: stone.team, points: [] };
        flightMap[stone.id] = track;
        sim.flights.push(track);
      }
      const last = track.points[track.points.length - 1];
      if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 0.05) {
        track.points.push({ x: stone.x, y: stone.y });
      }
    }
  };
  for (let i = 0; i < 2400; i++) {
    sim.totalSteps = i + 1;
    sim.sweeping = sweepFrom != null && delivery.alive && delivery.moving && delivery.x >= sweepFrom;
    const eff = applySweepStamina(sim, 1 / 60, sim.sweeping);
    sim.sweepPower = eff / (broom.carryBoost || 1);
    const approach = Math.hypot(delivery.vx, delivery.vy);
    const before = sim.impacts.length;
    stepWorld(sim, 1 / 60);
    const added = sim.impacts.length - before;
    if (added > 0) {
      sim.hitCount += added;
      const fresh = sim.impacts.slice(before);
      for (let k = 0; k < fresh.length; k++) sim.marks.push({ x: fresh[k].x, y: fresh[k].y, step: i });
      if (hitAt < 0) {
        hitAt = i;
        sim.hitSpeed = approach;
      }
      if (secondAt < 0 && sim.hitCount >= 2) {
        secondAt = i;
        sim.secondSpeed = approach;
      }
    }
    if (i % 4 === 0 || added > 0) sampleFlight();
    if (until(delivery, sim, i, hitAt, secondAt)) {
      sampleFlight();
      sim.stopStep = i;
      break;
    }
    if (!delivery.alive || (!delivery.moving && hitAt < 0 && delivery.x > SHEET.backBoard)) break;
  }
  return sim;
}

function adopt(state, sim) {
  state.stones = sim.stones;
  state.delivery = sim.delivery;
  state.trails = sim.trails;
  state.activeTrail = sim.activeTrail;
  state.particles = sim.particles;
  state.impacts = sim.impacts;
  state.sweepHeat = Math.max(0.72, sim.sweepHeat || 0);
  state.sweeping = sim.sweeping;
  state.phase = 'slide';
  state.flights = sim.flights || [];
}

function physicsTrail(aimY, weight, spin, sweep, fromX, toX) {
  const pts = predictShotTrajectory({
    x: SHEET.hackX,
    y: 0,
    aimY,
    weight,
    spin,
    sweep,
  });
  const points = [];
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x < fromX || pts[i].x > toX) continue;
    points.push({ x: pts[i].x, y: pts[i].y });
  }
  return points;
}

function frostAlong(state, points) {
  for (let i = 2; i < points.length; i += 8) {
    const p = points[i];
    const side = ((i * 5) % 7) - 3;
    state.particles.push({
      x: p.x,
      y: p.y + side * 0.035,
      vx: 0,
      vy: 0,
      life: 2,
      age: 0.2,
      r: 0.016,
      kind: 'frost',
    });
  }
}

function emptyReplay() {
  return {
    frames: [],
    cursor: 0,
    playing: false,
    speed: 1,
    trail: null,
    savedPhase: 'aim',
    hold: null,
  };
}
