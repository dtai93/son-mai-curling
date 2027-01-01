/** Momentum core: the live needle state, shot quality, pressure and */
export const MOMENTUM_BAR_RECT = Object.freeze({ x: 408, y: 36, w: 464, h: 6 });

export const GRADE_QUALITY = { S: 0.96, A: 0.84, B: 0.66, C: 0.46, D: 0.28, F: 0.12 };

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function num(v, fallback) { return Number.isFinite(v) ? v : fallback; }
export function round(v, places) {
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

/** Shot quality 0..1 from the real outcome event: */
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

/** AI pressure: a skip trailing the momentum needle calls it heavier. */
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

/** Crowd reaction for the 3D stands at time t. Standing/wave/flag/ */

/** Draw the thin momentum bar inside the score bug. No text (H text */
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

