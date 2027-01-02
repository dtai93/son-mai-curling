/** Called shot + a 3-step end plan. Outcomes come from stone positions. */
import { SHEET, otherTeam } from './config.js';
import { scoreEnd } from './rules/end-scoring-hammer.js';

export const SHOT_CALL_TYPES = Object.freeze([
  'draw', 'guard', 'take-out', 'freeze', 'hit-and-roll',
]);

export const SHOT_CALL_META = Object.freeze({
  draw: {
    label: 'DRAW',
    description: 'Draw into the house and lie shot or sit on the button.',
  },
  guard: {
    label: 'GUARD',
    description: 'Park a stone in front of the house, between the hog and the rings.',
  },
  'take-out': {
    label: 'TAKE-OUT',
    description: 'Remove an opponent stone from play or push it out of the house.',
  },
  freeze: {
    label: 'FREEZE',
    description: 'Sit in the house tight to an opponent stone without clearing it.',
  },
  'hit-and-roll': {
    label: 'HIT & ROLL',
    description: 'Move an opponent stone and keep the shooter in or on the house.',
  },
});

const WHEEL_FOR_CALL = Object.freeze({
  draw: 'draw',
  guard: 'guard',
  'take-out': 'peel',
  freeze: 'freeze',
  'hit-and-roll': 'double',
});

export function wheelCallForCalledShot(callType) {
  return WHEEL_FOR_CALL[callType] || 'draw';
}

function distBtn(stone) {
  if (!stone) return Infinity;
  return Math.hypot((stone.x || 0) - SHEET.teeX, stone.y || 0);
}

function radiusOf(stone) {
  return stone && Number.isFinite(stone.r) ? stone.r : SHEET.stoneR;
}

function inHouse(stone) {
  return !!(stone && stone.alive !== false && distBtn(stone) <= SHEET.houseR + radiusOf(stone));
}

function resting(state) {
  return ((state && state.stones) || []).filter((stone) => stone
    && stone.alive !== false && !stone.moving);
}

function nearestToButton(stones) {
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < stones.length; i++) {
    const d = distBtn(stones[i]);
    if (d < bestD) {
      best = stones[i];
      bestD = d;
    }
  }
  return best;
}

function guardFrontX() {
  return SHEET.teeX - SHEET.houseR + 0.25;
}

function isGuardRest(stone) {
  if (!stone || stone.alive === false) return false;
  return stone.x > SHEET.hogX && stone.x < guardFrontX();
}

export function labelForCalledShot(callType, team) {
  if (callType === 'guard') return 'CENTER GUARD';
  if (callType === 'take-out') return otherTeam(team) === 'hong' ? 'TAKE-OUT RED' : 'TAKE-OUT BẠCH';
  if (callType === 'freeze') return 'FREEZE ON SHOT';
  if (callType === 'hit-and-roll') return 'HIT & ROLL IN';
  return 'DRAW TO BUTTON';
}

function targetFor(type, state, team) {
  const tee = { x: SHEET.teeX, y: 0 };
  if (type === 'guard') return { x: SHEET.teeX - SHEET.houseR - 0.55, y: 0 };
  if (type === 'draw') return tee;
  const opp = otherTeam(team);
  const theirs = resting(state).filter((stone) => stone.team === opp);
  const housed = theirs.filter(inHouse);
  const pick = nearestToButton(housed.length ? housed : theirs);
  if (pick) return { x: pick.x, y: pick.y };
  return tee;
}

/** One of the five calls from the stones actually lying, the hammer, and stones left. */
export function recommendCalledShot(state, team) {
  const side = team || (state && state.thrower) || 'hong';
  const opp = otherTeam(side);
  const stones = resting(state);
  const house = stones.filter(inHouse);
  const oppHouse = house.filter((stone) => stone.team === opp);
  const myHouse = house.filter((stone) => stone.team === side);
  const myGuards = stones.filter((stone) => stone.team === side && isGuardRest(stone));
  const thrown = (state && state.stonesThrown) || 0;
  const fgzOpen = thrown < SHEET.fgzRocks;
  const closestOpp = nearestToButton(oppHouse);
  const shot = nearestToButton(house);
  let callType = 'draw';
  if (fgzOpen && myGuards.length === 0 && oppHouse.length === 0) {
    callType = 'guard';
  } else if (!fgzOpen && closestOpp && distBtn(closestOpp) <= 0.55 && myHouse.length) {
    callType = 'hit-and-roll';
  } else if (!fgzOpen && closestOpp && distBtn(closestOpp) <= 0.45) {
    callType = 'freeze';
  } else if (!fgzOpen && closestOpp && distBtn(closestOpp) <= SHEET.houseR) {
    callType = 'take-out';
  } else if (fgzOpen && oppHouse.length === 0) {
    callType = myGuards.length ? 'draw' : 'guard';
  } else if (shot && shot.team === opp && !fgzOpen) {
    callType = 'take-out';
  } else if (closestOpp && !myHouse.length && !fgzOpen) {
    callType = 'freeze';
  }
  return {
    team: side,
    callType,
    label: labelForCalledShot(callType, side),
  };
}

function checklistOpen(plan, end) {
  if (!plan || plan.end !== end || !Array.isArray(plan.steps) || plan.steps.length !== 3) return false;
  if (!plan.steps.every((step) => step && step.stepNum)) return false;
  return plan.steps.some((step) => step.status === 'pending' || step.status === 'active');
}

/** Three-step checklist for this end. A finished trio starts the next trio. closeEnd clears it. */
export function ensureEndPlan(state) {
  if (!state) return null;
  const end = state.end || 1;
  if (checklistOpen(state.endPlan, end)) return state.endPlan;
  const team = state.thrower || 'hong';
  const steps = [0, 1, 2].map((i) => {
    const side = i % 2 === 0 ? team : otherTeam(team);
    const rec = recommendCalledShot(state, side);
    return {
      stepNum: i + 1,
      team: side,
      callType: rec.callType,
      label: rec.label,
      status: i === 0 ? 'active' : 'pending',
      resultText: '',
    };
  });
  state.endPlan = { end, steps, activeIndex: 0 };
  return state.endPlan;
}

export function callShotForStone(state, team, callType, opts = {}) {
  if (!state) return null;
  const type = SHOT_CALL_TYPES.indexOf(callType) >= 0 ? callType : 'draw';
  const side = team || state.thrower || 'hong';
  ensureEndPlan(state);
  const label = opts.label || labelForCalledShot(type, side);
  const target = targetFor(type, state, side);
  const plan = state.endPlan;
  const idx = plan ? (plan.activeIndex || 0) : 0;
  const step = plan && plan.steps ? plan.steps[idx] : null;
  if (step && step.status !== 'hit' && step.status !== 'miss') {
    step.team = side;
    step.callType = type;
    step.label = label;
    step.status = 'active';
  }
  state.calledShot = {
    team: side,
    callType: type,
    label,
    targetX: opts.targetX != null ? opts.targetX : target.x,
    targetY: opts.targetY != null ? opts.targetY : target.y,
    stoneIndex: opts.stoneIndex != null ? opts.stoneIndex : (state.stonesThrown || 0),
    status: 'active',
    resultText: '',
  };
  return state.calledShot;
}

export function calledShotNeedsDefault(state) {
  const shot = state && state.calledShot;
  if (!shot || shot.status !== 'active') return true;
  if (shot.team !== state.thrower) return true;
  if (shot.stoneIndex !== (state.stonesThrown || 0)) return true;
  return false;
}

export function armDefaultCalledShot(state) {
  if (!state) return null;
  const rec = recommendCalledShot(state, state.thrower);
  return callShotForStone(state, state.thrower, rec.callType, {
    label: rec.label,
    stoneIndex: state.stonesThrown || 0,
  });
}

function findById(stones, id) {
  if (id == null) return null;
  for (let i = 0; i < (stones || []).length; i++) {
    if (stones[i] && stones[i].id === id) return stones[i];
  }
  return null;
}

function resolveDelivered(before, after, delivery) {
  const id = delivery && delivery.id;
  const found = findById(after, id);
  if (found) return found;
  const ids = new Set((before || []).map((stone) => stone && stone.id));
  const fresh = (after || []).filter((stone) => stone && !ids.has(stone.id));
  return fresh.length ? fresh[fresh.length - 1] : delivery;
}

function isShotRock(stones, delivered) {
  if (!delivered || delivered.alive === false) return false;
  const house = (stones || []).filter(inHouse);
  const shot = nearestToButton(house);
  return !!(shot && shot.id === delivered.id);
}

function opponentCleared(before, after, team) {
  const opp = otherTeam(team);
  for (let i = 0; i < before.length; i++) {
    const prev = before[i];
    if (!prev || prev.team !== opp || prev.alive === false) continue;
    const now = findById(after, prev.id);
    if (!now || now.alive === false) return true;
    if (inHouse(prev) && !inHouse(now)) return true;
  }
  return false;
}

function opponentDisplaced(before, after, team) {
  const opp = otherTeam(team);
  for (let i = 0; i < before.length; i++) {
    const prev = before[i];
    if (!prev || prev.team !== opp || prev.alive === false) continue;
    const now = findById(after, prev.id);
    if (!now || now.alive === false) return true;
    if (Math.hypot((now.x || 0) - (prev.x || 0), (now.y || 0) - (prev.y || 0)) >= 0.25) return true;
  }
  return false;
}

function knockedOpponentOut(before, after, team) {
  const opp = otherTeam(team);
  for (let i = 0; i < before.length; i++) {
    const prev = before[i];
    if (!prev || prev.team !== opp || prev.alive === false || !inHouse(prev)) continue;
    const now = findById(after, prev.id);
    if (!now || now.alive === false || !inHouse(now)) return true;
  }
  return false;
}

function nearFreeze(delivered, after, team) {
  if (distBtn(delivered) <= 0.45) return true;
  const opp = otherTeam(team);
  for (let i = 0; i < (after || []).length; i++) {
    const stone = after[i];
    if (!stone || stone.alive === false || stone.team !== opp) continue;
    if (stone.id === delivered.id) continue;
    if (Math.hypot(stone.x - delivered.x, stone.y - delivered.y) <= 0.45) return true;
  }
  return false;
}

function nearButtonOrTarget(delivered, call) {
  if (distBtn(delivered) <= 0.70) return true;
  if (call && Number.isFinite(call.targetX) && Number.isFinite(call.targetY)) {
    return Math.hypot(delivered.x - call.targetX, delivered.y - call.targetY) <= 0.70;
  }
  return false;
}

function missConsequence(delivered, after, team) {
  if (!delivered || delivered.alive === false) {
    if (delivered && (delivered.out === 'back' || delivered.x > SHEET.teeX)) {
      return '✗ Heavy — slid through';
    }
    return '✗ Hogged — out of play';
  }
  if (delivered.out === 'back' || delivered.x >= SHEET.teeX + SHEET.houseR - 0.05) {
    return '✗ Heavy — slid through';
  }
  if (delivered.x <= SHEET.teeX - SHEET.houseR) {
    return '✗ Short — left lane open';
  }
  const scored = scoreEnd(after || []);
  if (scored.team && scored.team !== team && scored.points) {
    return `✗ Missed — rival lies ${scored.points}`;
  }
  if (delivered.x > SHEET.teeX) return '✗ Heavy — slid through';
  return '✗ Short — left lane open';
}

function judge(type, team, before, after, delivered, call) {
  const alive = delivered && delivered.alive !== false;
  let hit = false;
  if (type === 'guard') {
    hit = isGuardRest(delivered);
  } else if (type === 'take-out') {
    hit = opponentCleared(before, after, team);
  } else if (type === 'freeze') {
    hit = alive && inHouse(delivered) && nearFreeze(delivered, after, team)
      && !knockedOpponentOut(before, after, team);
  } else if (type === 'hit-and-roll') {
    hit = opponentDisplaced(before, after, team)
      && alive && distBtn(delivered) <= SHEET.houseR + 0.4;
  } else {
    hit = alive && inHouse(delivered)
      && (isShotRock(after, delivered) || nearButtonOrTarget(delivered, call));
  }
  if (hit) {
    const consequence = type === 'guard' ? '✓ Guard set'
      : type === 'take-out' ? '✓ Clean take-out'
        : type === 'freeze' ? '✓ Tight freeze'
          : type === 'hit-and-roll' ? '✓ Rolled to cover'
            : '✓ Shot rock';
    return { status: 'hit', tick: '✓', consequence };
  }
  return { status: 'miss', tick: '✗', consequence: missConsequence(delivered, after, team) };
}

function recordOnPlan(state, result, call) {
  const plan = state && state.endPlan;
  if (!plan || !Array.isArray(plan.steps)) return;
  const idx = plan.activeIndex || 0;
  const step = plan.steps[idx];
  if (!step || step.status === 'hit' || step.status === 'miss') return;
  step.status = result.status;
  step.resultText = result.consequence;
  step.team = (call && call.team) || step.team;
  step.callType = (call && call.callType) || step.callType;
  step.label = (call && call.label) || step.label;
  const next = idx + 1;
  if (next < plan.steps.length) {
    plan.activeIndex = next;
    if (plan.steps[next].status === 'pending') plan.steps[next].status = 'active';
  }
}

/** Objective hit/miss from the stones before the throw and the stones after it. */
export function evaluateCalledShot(state, beforeStones, afterStones, delivery) {
  const before = beforeStones || [];
  const after = afterStones || [];
  const call = (state && state.calledShot) || {};
  const type = SHOT_CALL_TYPES.indexOf(call.callType) >= 0 ? call.callType : 'draw';
  const team = (delivery && delivery.team) || call.team || (state && state.thrower) || 'hong';
  const delivered = resolveDelivered(before, after, delivery);
  const result = judge(type, team, before, after, delivered, call);
  if (state && state.calledShot) {
    state.calledShot.status = result.status;
    state.calledShot.resultText = result.consequence;
  }
  if (state) recordOnPlan(state, result, state.calledShot || { team, callType: type });
  return result;
}
