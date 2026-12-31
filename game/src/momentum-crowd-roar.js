/** F4 MOMENTUM + CROWD ROAR: shot quality moves a real momentum needle.
 *
 * Every finished delivery is graded from its actual outcome (grade,
 * rival stones cleared, distance to the tee, lying shot, guard/freeze
 * geometry, knot ride, end/stone pressure, score gap). A good shot
 * swings momentum toward the thrower, a poor one swings it away, and
 * late-end / last-stone shots swing harder. The needle is not a label:
 * it feeds back into play as confidence (the hot team's sweepers carry
 * the stone a little farther) and as AI pressure (a trailing skip
 * calls heavier, more aggressive takeouts and sweeps harder), and it
 * drives the 3D crowd: excitement lifts spectators to their feet in a
 * travelling wave, arms up, flags waving, phone flashes popping, with
 * a synthesized WebAudio roar on big shots.
 *
 * Display follows FIX2 G/H: no panel, no extra HUD words. The only UI
 * is a thin bar inside the existing top score bug (cover + live play),
 * Hong filling left from centre, Bach right; the depth story is the
 * standing crowd itself (replay + live). Pure logic + canvas/WebAudio
 * helpers, no THREE/DOM at import time, so the Node playthrough can
 * assert the numbers directly.
 */

// Inside the broadcast score bug (x 400..880, y 5..43): a 5 px bar
// under the team names/digits, centre tick at x 640.
export const MOMENTUM_BAR_RECT = Object.freeze({ x: 408, y: 36, w: 464, h: 6 });

const GRADE_QUALITY = { S: 0.96, A: 0.84, B: 0.66, C: 0.46, D: 0.28, F: 0.12 };

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function num(v, fallback) { return Number.isFinite(v) ? v : fallback; }
function round(v, places) {
  const f = 10 ** places;
  return Math.round(v * f) / f;
}
export function teamSign(team) { return team === 'bach' ? -1 : 1; }

/** Fresh momentum: value -100 (all Bach) .. +100 (all Hong). */
export function createMomentumState() {
  return {
    value: 0,
    excitement: 0.16,
    leader: null,
    lastTeam: null,
    lastQuality: 0,
    lastDelta: 0,
    roar: 0,
    streak: { hong: 0, bach: 0 },
    history: [],
  };
}

/** Ensure state.momentum exists (seeded mildly from the score gap). */
export function ensureMomentum(state) {
  if (!state) return createMomentumState();
  if (!state.momentum || typeof state.momentum.value !== 'number') {
    state.momentum = createMomentumState();
    const totals = state.totals || {};
    const gap = num(totals.hong, 0) - num(totals.bach, 0);
    if (gap) {
      state.momentum.value = clamp(gap * 7, -35, 35);
      state.momentum.leader = gap > 0 ? 'hong' : 'bach';
      state.momentum.excitement = 0.16 + Math.min(0.2, Math.abs(gap) * 0.04);
    }
  }
  if (!state.momentum.streak) state.momentum.streak = { hong: 0, bach: 0 };
  if (!Array.isArray(state.momentum.history)) state.momentum.history = [];
  return state.momentum;
}

/**
 * Shot quality 0..1 from the real outcome event:
 * { grade, removed, hits, bestCm, lying, guard, centreGuard,
 *   freezeGapCm, rodeKnot, out, violation }.
 */
export function shotQuality(event = {}) {
  let q;
  if (Number.isFinite(event.quality)) q = event.quality;
  else {
    const g = String(event.grade || '').trim().toUpperCase().charAt(0);
    q = GRADE_QUALITY[g] != null ? GRADE_QUALITY[g] : 0.5;
  }
  q += Math.min(2, Math.max(0, num(event.removed, 0))) * 0.07;
  if (num(event.hits, 0) >= 2) q += 0.04;
  if (event.lying) q += 0.05;
  const bestCm = num(event.bestCm, 999);
  if (bestCm <= 30) q += 0.05;
  else if (bestCm <= 80) q += 0.04;
  else if (bestCm >= 400) q -= 0.08;
  if (event.centreGuard) q += 0.05;
  else if (event.guard) q += 0.03;
  const freeze = num(event.freezeGapCm, 999);
  if (freeze >= 0 && freeze <= 15) q += 0.06;
  if (event.rodeKnot) q += 0.03;
  if (event.out || event.violation) q -= 0.34;
  return round(clamp(q, 0.02, 1), 4);
}

/** Pressure multiplier: late ends and the last stones swing harder. */
export function pressureFactor(event = {}) {
  const end = clamp(num(event.end, 1), 1, 8);
  const thrown = clamp(num(event.stonesThrown, 0), 0, 16);
  let f = 0.82 + (end - 1) * 0.045;
  if (thrown >= 12) f += (thrown - 11) * 0.07;
  if (event.lastStone || thrown >= 15) f += 0.16;
  const gap = Math.abs(num(event.scoreDiff, 0));
  if (gap <= 1 && end >= 6) f += 0.12; // tied / one-point late game
  return round(clamp(f, 0.7, 1.65), 4);
}

/**
 * Apply one finished shot to the momentum needle. `target` may be a
 * match state (state.momentum is ensured) or a momentum object.
 * Returns { quality, delta, value, excitement, roar, leader, team }.
 * Delta is signed on the Hong-positive axis: a poor Hong shot moves
 * the needle toward Bach.
 */
export function applyShotToMomentum(target, event = {}) {
  const m = target && typeof target.value === 'number' && target.streak
    ? target : ensureMomentum(target);
  const team = event.team === 'bach' ? 'bach' : 'hong';
  const quality = shotQuality(event);
  const pressure = pressureFactor(event);
  const swing = (quality - 0.44) * 40 * pressure
    + Math.min(2, Math.max(0, num(event.removed, 0))) * 3.5 * pressure;
  const delta = round(clamp(teamSign(team) * swing, -46, 46), 2);
  m.value = round(clamp(m.value * 0.86 + delta, -100, 100), 2);
  m.lastTeam = team;
  m.lastQuality = quality;
  m.lastDelta = delta;
  m.leader = m.value > 3 ? 'hong' : m.value < -3 ? 'bach' : null;
  if (quality >= 0.6) {
    m.streak[team] = (m.streak[team] || 0) + 1;
    m.streak[team === 'hong' ? 'bach' : 'hong'] = 0;
  } else if (quality < 0.4) {
    m.streak[team] = 0;
  }
  const streakBoost = Math.min(3, m.streak[team] || 0) * 0.05;
  m.excitement = round(clamp(
    0.12 + Math.abs(delta) / 70 + Math.max(0, quality - 0.55) * 0.45 + streakBoost,
    0.08, 1,
  ), 4);
  m.roar = quality >= 0.62 ? round(clamp(m.excitement, 0, 1), 4)
    : round(m.excitement * 0.35, 4);
  m.history.push({
    team, quality, delta, value: m.value,
    end: num(event.end, null), callId: event.callId || null,
  });
  if (m.history.length > 16) m.history.splice(0, m.history.length - 16);
  return {
    quality, delta, value: m.value, excitement: m.excitement,
    roar: m.roar, leader: m.leader, team, pressure,
  };
}

/** Decay between shots: excitement settles, the needle cools slowly. */
export function tickMomentum(state, dt) {
  const m = state && state.momentum;
  if (!m || !(dt > 0)) return m || null;
  const step = Math.min(dt, 1);
  m.excitement = round(0.14 + (m.excitement - 0.14) * Math.exp(-step / 6), 4);
  m.roar = round((m.roar || 0) * Math.exp(-step / 2.2), 4);
  m.value = round(m.value * Math.exp(-step / 90), 2);
  if (Math.abs(m.value) <= 3) m.leader = null;
  return m;
}

/**
 * Confidence/pressure read for one team, wired into physics + AI:
 * confidence -1..1 (positive = this team is hot), sweepBoost scales
 * sweep carry, aggression 0..1 rises when trailing the needle.
 */
export function momentumPressureFor(state, team) {
  const m = ensureMomentum(state || {});
  const confidence = clamp(teamSign(team) * m.value / 100, -1, 1);
  return {
    value: m.value,
    confidence: round(confidence, 4),
    sweepBoost: round(1 + confidence * 0.05, 4),
    aggression: round(clamp(0.5 - confidence * 0.55, 0, 1), 4),
    excitement: m.excitement,
  };
}

/**
 * AI pressure: a skip trailing the momentum needle calls it heavier.
 * Mutates and returns the plan (weight/sweepPower bounded), recording
 * plan.momentum so the adjustment is auditable, never a fake label.
 */
export function applyMomentumToAiPlan(state, plan) {
  if (!plan) return plan;
  const team = (state && state.thrower) || 'bach';
  const p = momentumPressureFor(state, team);
  const heavy = ['takeout', 'double', 'peel', 'hitroll'].includes(plan.kind);
  const weightBump = heavy ? (p.aggression - 0.5) * 0.05 : (p.aggression - 0.5) * 0.015;
  if (Number.isFinite(plan.weight)) {
    plan.weight = round(clamp(plan.weight + weightBump, 0.06, 0.98), 4);
  }
  plan.sweepPower = round(clamp(
    num(plan.sweepPower, 1) * (0.96 + p.aggression * 0.1), 0.8, 1.2,
  ), 4);
  plan.momentum = { value: p.value, confidence: p.confidence, aggression: p.aggression };
  return plan;
}

/**
 * Crowd reaction for the 3D stands at time t. Standing/wave/flag/
 * phone fractions derive from excitement + needle; the replay shot
 * freezes the roar moment (crowd on its feet), the cover keeps the
 * crowd mostly seated so the climax frame stays clean (bar tells it).
 */
export function crowdReactionFor(state, t) {
  const m = ensureMomentum(state || {});
  const shot = state && state.shotName;
  let excitement = clamp(num(m.excitement, 0.16), 0, 1);
  if (shot === 'replay') excitement = Math.max(excitement, 0.88);
  if (shot === 'cup') excitement = Math.max(excitement, 0.8);
  let standing = clamp((excitement - 0.3) * 1.35, 0, 0.92);
  if (shot === 'cover') standing = Math.min(standing, 0.14);
  if (shot === 'aim') standing = Math.min(standing, 0.2);
  return {
    value: m.value,
    leader: m.leader,
    excitement: round(excitement, 4),
    standing: round(standing, 4),
    wave: round(clamp(standing * 0.9, 0, 0.85), 4),
    flags: round(clamp(0.12 + excitement * 0.5, 0, 0.62), 4),
    phones: round(clamp(0.1 + excitement * 0.45, 0, 0.55), 4),
    flash: round(clamp(excitement * excitement, 0, 1), 4),
    roar: round(num(m.roar, 0), 4),
    t: num(t, 0),
  };
}

/**
 * Draw the thin momentum bar inside the score bug. No text (H text
 * budget): dark track, gold centre tick, Hong red-gold fill growing
 * left from centre, Bach teal fill growing right, white tip spark.
 */
export function drawMomentumBar(g, momentum, rect) {
  const r = rect || MOMENTUM_BAR_RECT;
  const value = clamp(num(momentum && momentum.value, 0), -100, 100);
  const info = {
    rect: { ...r }, value, leader: value > 3 ? 'hong' : value < -3 ? 'bach' : null,
    fill: round(Math.abs(value) / 100, 4),
    excitement: round(clamp(num(momentum && momentum.excitement, 0), 0, 1), 4),
  };
  if (!g) return info;
  const cx = r.x + r.w / 2;
  g.save();
  g.fillStyle = 'rgba(20,8,6,0.72)';
  g.fillRect(r.x, r.y, r.w, r.h);
  const half = r.w / 2;
  const fillW = Math.abs(value) / 100 * half;
  if (fillW > 0.5) {
    const grad = g.createLinearGradient
      ? g.createLinearGradient(value > 0 ? cx - fillW : cx, 0, value > 0 ? cx : cx + fillW, 0)
      : null;
    if (grad && grad.addColorStop) {
      if (value > 0) { grad.addColorStop(0, '#FFD95E'); grad.addColorStop(1, '#FF8A75'); }
      else { grad.addColorStop(0, '#7CF2D3'); grad.addColorStop(1, '#F2D16B'); }
      g.fillStyle = grad;
    } else {
      g.fillStyle = value > 0 ? '#FF6B5E' : '#3ED6B5';
    }
    g.fillRect(value > 0 ? cx - fillW : cx, r.y, fillW, r.h);
    g.fillStyle = '#FFF8EC';
    const tipX = value > 0 ? cx - fillW : cx + fillW;
    g.fillRect(tipX - 1, r.y - 1, 3, r.h + 2);
    // Diamond spark at the needle tip so the bar reads at thumbnail size.
    g.beginPath();
    g.moveTo(tipX, r.y - 4);
    g.lineTo(tipX + 4, r.y + r.h / 2);
    g.lineTo(tipX, r.y + r.h + 4);
    g.lineTo(tipX - 4, r.y + r.h / 2);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#F2D16B';
  g.fillRect(cx - 1, r.y - 1, 2, r.h + 2);
  g.restore();
  return info;
}

let roarCtx = null;
let roarNoise = null;

/**
 * Crowd roar, synthesized in WebAudio: two band-passed noise swells
 * (cheer formants ~600/1100 Hz) with a fast attack and a long decay,
 * plus a few whistle chirps at high intensity. No samples. Returns
 * the peak gain played, or 0 when audio is locked/unavailable (shot
 * captures stay silent). opts.ctx injects a context for tests.
 */
export function playCrowdRoar(intensity, opts = {}) {
  const level = clamp(num(intensity, 0), 0, 1);
  if (level <= 0.05) return 0;
  let ctx = opts.ctx || roarCtx;
  if (!ctx) {
    if (typeof window === 'undefined' || !globalThis.__sonMaiAudioUnlocked) return 0;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return 0;
    ctx = new AC();
    roarCtx = ctx;
  }
  if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
  const rate = ctx.sampleRate || 44100;
  if (!roarNoise || roarNoise.sampleRate !== rate) {
    const seconds = 2.4;
    roarNoise = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = roarNoise.getChannelData(0);
    let seed = 0x2f6e2b1;
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const white = ((seed >>> 8) & 255) / 128 - 1;
      last = last * 0.72 + white * 0.28; // pinkish: crowd, not hiss
      data[i] = last * 2.4;
    }
  }
  const t = ctx.currentTime;
  const peak = 0.03 + level * 0.17;
  const dur = 1.1 + level * 1.3;
  for (const [from, to, share] of [[480, 820, 1], [950, 1450, 0.55]]) {
    const src = ctx.createBufferSource();
    src.buffer = roarNoise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.65;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + dur * 0.35);
    filter.frequency.exponentialRampToValueAtTime(from * 0.9, t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * share), t + 0.16 + level * 0.1);
    gain.gain.setValueAtTime(Math.max(0.0002, peak * share * 0.82), t + dur * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.05);
  }
  if (level > 0.62 && ctx.createOscillator) {
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = t + 0.22 + i * 0.31;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2100 + i * 260, at);
      osc.frequency.exponentialRampToValueAtTime(2600 + i * 260, at + 0.14);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.012 * level, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.2);
    }
  }
  return round(peak, 4);
}
