export function endPlanFromPlanner(state, planner) {
  const ai = planner || khoi;
  const read = typeof ai.analyzePlayerHabits === 'function' ? ai.analyzePlayerHabits(state) : null;
  const guard = typeof ai.evaluateGuardTarget === 'function' ? ai.evaluateGuardTarget(state, read) : null;
  const draw = typeof ai.evaluateDrawTarget === 'function' ? ai.evaluateDrawTarget(state) : null;
  const take = typeof ai.evaluateTakeoutTarget === 'function' ? ai.evaluateTakeoutTarget(state) : null;
  const family = shotFamily(state);
  const steps = [];
  if (family !== 'take' && guard) steps.push(guardLabel(guard));
  if (family !== 'take' && draw) steps.push(drawLabel(draw, state));
  if (family !== 'draw' && take) steps.push(takeLabel(take));
  const shown = steps.slice(0, 3);
  return {
    steps: shown,
    text: shown.length ? `PLAN: ${shown.join(' -> ')}` : 'PLAN:',
    shots: { guard, draw, take },
  };
}

import { SHEET } from '../config.js';
import * as khoi from '../khoi-ai-reads-your-habits.js';
import { scoreEnd } from '../rules.js';

function shotFamily(state) {
  const call = String((state && (state.callId || state.shotCall)) || '');
  if (/take|peel|double|hit/.test(call)) return 'take';
  if (call) return 'draw';
  const weight = Number(state && state.weight);
  if (!Number.isFinite(weight)) return 'any';
  if (weight >= 0.62) return 'take';
  return 'draw';
}

function guardLabel(shot) {
  const side = shot.guardSide === 'left' || shot.guardSide === 'right' ? shot.guardSide : 'corner';
  return `${side} guard`;
}

function drawLabel(shot, state) {
  const goal = scoreGoal(state);
  const wide = Math.abs(shot.aimY || 0) >= 0.55;
  const frontGuard = hasFrontGuard(state);
  if (wide && frontGuard) return `come-around for ${goal}`;
  if (shot.kind === 'freeze') return 'freeze';
  return `draw for ${goal}`;
}

function takeLabel(shot) {
  if (shot.kind === 'peel') return 'peel';
  if (shot.kind === 'double') return 'double';
  return 'takeout';
}

function scoreGoal(state) {
  const scored = scoreEnd((state && state.stones) || []);
  const thrower = (state && state.thrower) || 'hong';
  if (scored.team === thrower && scored.points > 0) return scored.points + 1;
  return 1;
}

function hasFrontGuard(state) {
  const stones = (state && state.stones) || [];
  const front = SHEET.teeX - SHEET.houseR;
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (!stone || stone.alive === false) continue;
    if (stone.x >= SHEET.hogX && stone.x <= front + 0.15) return true;
  }
  return false;
}
