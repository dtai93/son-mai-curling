import { skipById, RIVAL_SKIPS } from './data-skips.js';
import { FREEZE_GAP_M, FREEZE_MAX_SPEED, PINE_TAP_MAX_REL, doubleLaneBias, SHEET, otherTeam, SKIPS } from './config.js';
import { abilityStoneFlags, chooseAiShot, analyzePlayerHabits, registerAiEvaluators, clamp } from './ai/khoi-shot-planner.js';
import { measureHouseStones } from './camera/house-cam.js';
import { computeWinBlankSteal } from './landing-forecast-monte-carlo.js';
import { applyMomentumToAiPlan } from './momentum-crowd-roar.js';
import { releaseVelocity, stepWorld, laneBiasCached, weightZoneBounds } from './physics-sim.js';
import { mulberry32, seedFrom } from './random.js';
import { scoreEnd, snapshotStones } from './rules/end-scoring-hammer.js';
import { evaluateFreeGuardZone, measureButtonDistances } from './rules.js';
import { findLacquerKnots, laneOwnership } from './lacquer-lanes-remember-every-path.js';

/** F2 SKIP ABILITY CARDS: one once-per-match ability per skip, real physics.
 *
 * Each of the 8 skips owns one ability that can be armed for exactly one
 * throw per match. The card state lives outside the stones:
 *
 *   const abilities = createAbilityState(playerSkipId, rivalSkipId);
 *   armAbility(abilities, 'hong');            // player taps the card
 *   const ability = consumeArmedAbility(abilities, 'hong'); // at release
 *   stone.ability = abilityStoneFlags(ability);             // on the rock
 *
 * Team keys are the game's real team ids: 'hong' (Hồng Hạc, the human by
 * default, state.human) and 'bach' (Bạch Ngọc, the rival skip in
 * state.personality). createAbilityState(player, rival) therefore puts the
 * player on 'hong' and the rival on 'bach'; pass { playerTeam: 'bach' }
 * for hot-seat / swapped sides.
 *
 * Effects are not cosmetic. Error scales shrink the execution error of the
 * armed throw (applyAbilityError / abilityThrowMods; the AI path in
 * khoi-ai-reads-your-habits.js already applies them to its delivery noise),
 * and the stone flags are honoured by the real integrator:
 *   curlScale      physics-sim stepStoneMotion scales lateral curl
 *   settleDrag     physics-sim: extra drag as the rock dies, so a weight
 *                  error overshoots ~30% less in the settle phase
 *   laneReadTwice  physics-sim doubles the lacquer-lane/knot bias deviation
 *   freezeGap      collisions: rock stops dead that many metres (surface
 *                  gap) short of the stone it was about to touch
 *   pineGuard      collisions: a resting guard cannot be moved by a tap
 *                  (closing speed <= PINE_TAP_MAX_REL); a peel still moves it
 *   momentumScale  collisions: first contact transfers that much momentum
 *   carryThrough   collisions: after first contact the striker keeps that
 *                  fraction of its pre-hit velocity (the double window)
 *   tickReach      collisions: first glancing contact connects that many
 *                  metres early (the precise tick window)
 * One-shot contact flags (momentumScale / carryThrough / tickReach /
 * freezeGap) are spent on first use; curlScale / settleDrag / pineGuard /
 * laneReadTwice ride the stone for the whole throw (pineGuard for as long
 * as the guard sits there). Everything is deterministic: no Math.random.
 */




export { FREEZE_GAP_M, FREEZE_MAX_SPEED, PINE_TAP_MAX_REL, doubleLaneBias };
function jacketOf(skipId, fallback) {
  const skip = skipById(skipId);
  return (skip && skip.jacket) || fallback;
}

function defineAbility(skipId, name, icon, short, kinds, flags) {
  const weightErrorScale = flags.weightErrorScale != null ? flags.weightErrorScale : 1;
  const aimErrorScale = flags.aimErrorScale != null ? flags.aimErrorScale : 1;
  return Object.freeze({
    skipId,
    id: skipId,
    name,
    icon,
    color: jacketOf(skipId, '#C9A227'),
    short,
    kinds: Object.freeze(kinds.slice()),
    weightErrorScale,
    aimErrorScale,
    flags: Object.freeze({ ...flags }),
  });
}

/** skipId -> ability card. `kinds` are the shot kinds the card is for
 * (used by the AI to pick its moment; the human may arm it any throw). */
export const SKIP_ABILITIES = Object.freeze({
  mai: defineAbility('mai', 'Lotus Draw', '🪷', '-30% weight error, one throw',
    ['draw', 'freeze', 'corner'],
    { weightErrorScale: 0.7, settleDrag: 0.8 }),
  khoi: defineAbility('khoi', 'Smoke Freeze', '🌫', 'Stops dead 10 cm short of contact',
    ['freeze', 'draw'],
    { freezeGap: FREEZE_GAP_M }),
  lan: defineAbility('lan', 'Jade Raise', '◆', '+20% momentum transfer on contact',
    ['raise', 'takeout', 'hack', 'double'],
    { momentumScale: 1.2 }),
  binh: defineAbility('binh', 'River Takeout', '〰', 'Straighter line: 70% less curl',
    ['takeout', 'hack', 'peel', 'double'],
    { curlScale: 0.3 }),
  tung: defineAbility('tung', 'Pine Guard', '🌲', 'This guard cannot be moved by a tap',
    ['guard'],
    { pineGuard: true }),
  ngoc: defineAbility('ngoc', 'Pearl Tick', '●', 'Precise tick: -75% aim error, wider tick window',
    ['tick', 'takeout', 'hack'],
    { aimErrorScale: 0.25, tickReach: 0.035 }),
  hung: defineAbility('hung', 'Drum Double', '🥁', 'Wider double window: carries through first contact',
    ['double', 'takeout', 'peel'],
    { carryThrough: 0.25 }),
  son: defineAbility('son', 'Lacquer Corner', '◈', 'Reads the lacquer lane twice: lane bias doubled',
    ['corner', 'draw', 'freeze'],
    { laneReadTwice: true }),
});

/** Ability card for a skip id (or an object carrying one), else null. */
export function abilityForSkip(skipId) {
  const id = skipId && typeof skipId === 'object' ? skipId.id || skipId.skipId : skipId;
  if (typeof id !== 'string') return null;
  return SKIP_ABILITIES[id.toLowerCase()] || null;
}

function slotFor(skipId) {
  const ability = abilityForSkip(skipId);
  return {
    skipId: ability ? ability.skipId : (typeof skipId === 'string' ? skipId : null),
    used: false,
    armed: false,
  };
}

/**
 * Fresh once-per-match card state for both teams.
 * Default sides match the game: player = 'hong', rival = 'bach'.
 * opts.playerTeam ('hong'|'bach') swaps the sides.
 * Returns { hong: {skipId, used, armed}, bach: {skipId, used, armed} }.
 */
export function createAbilityState(playerSkipId, rivalSkipId, opts) {
  const playerTeam = opts && opts.playerTeam === 'bach' ? 'bach' : 'hong';
  const rivalTeam = playerTeam === 'hong' ? 'bach' : 'hong';
  const state = { hong: null, bach: null };
  state[playerTeam] = slotFor(playerSkipId);
  state[rivalTeam] = slotFor(rivalSkipId);
  return state;
}

function slotOf(abilities, team) {
  if (!abilities || (team !== 'hong' && team !== 'bach')) return null;
  const slot = abilities[team];
  return slot && typeof slot === 'object' ? slot : null;
}

/** Arm a team's card for its next throw. False if unknown/used/armed. */
export function armAbility(abilities, team) {
  const slot = slotOf(abilities, team);
  if (!slot || slot.used || slot.armed) return false;
  if (!abilityForSkip(slot.skipId)) return false;
  slot.armed = true;
  return true;
}

/** Un-arm without spending the card (player taps the card again). */
export function disarmAbility(abilities, team) {
  const slot = slotOf(abilities, team);
  if (!slot || !slot.armed) return false;
  slot.armed = false;
  return true;
}

/** The armed, unspent ability card for a team, else null. */
export function activeAbility(abilities, team) {
  const slot = slotOf(abilities, team);
  if (!slot || slot.used || !slot.armed) return null;
  return abilityForSkip(slot.skipId);
}

/**
 * Spend the armed card at release: marks it used and returns the ability
 * card, or null when nothing was armed (the common case). Call exactly
 * once per delivery, when the stone is created.
 */
export function consumeArmedAbility(abilities, team) {
  const slot = slotOf(abilities, team);
  if (!slot || slot.used || !slot.armed) return null;
  const ability = abilityForSkip(slot.skipId);
  if (!ability) return null;
  slot.armed = false;
  slot.used = true;
  return ability;
}

/** True while a team's card is still available (not used). */
export function abilityAvailable(abilities, team) {
  const slot = slotOf(abilities, team);
  return !!slot && !slot.used && !!abilityForSkip(slot.skipId);
}

/**
 * Fresh stone-flag object for an ability (card, skip id, or null):
 * { ...flags, id, skipId, name, icon, color }. Put it on the delivered
 * stone as stone.ability; physics/collisions read the flags and spend
 * the one-shot ones in place, so never share one object between stones.
 */

export { abilityStoneFlags };
export function applyAbilityError(ability, errors) {
  const card = ability && typeof ability === 'object' && ability.flags
    ? ability
    : abilityForSkip(ability);
  const weightErrorScale = card ? card.weightErrorScale : 1;
  const aimErrorScale = card ? card.aimErrorScale : 1;
  const src = errors || {};
  const weightError = Number.isFinite(src.weightError) ? src.weightError : 0;
  const aimError = Number.isFinite(src.aimError) ? src.aimError : 0;
  return {
    weightError: weightError * weightErrorScale,
    aimError: aimError * aimErrorScale,
    weightErrorScale,
    aimErrorScale,
  };
}

/**
 * Merge an ability into a throw-mod object for the delivery code:
 * abilityThrowMods(card, { weight, aimY, weightError, aimError }) returns
 * a copy with errors scaled (when present), the scales attached, and
 * stoneFlags ready for stone.ability. Intended weight/aim are untouched:
 * the card shrinks the error around the call, it does not move the call.
 */
export function abilityThrowMods(ability, mods) {
  const card = ability && typeof ability === 'object' && ability.flags
    ? ability
    : abilityForSkip(ability);
  const out = { ...(mods || {}) };
  const scaled = applyAbilityError(card, out);
  if (Number.isFinite(out.weightError)) out.weightError = scaled.weightError;
  if (Number.isFinite(out.aimError)) out.aimError = scaled.aimError;
  out.weightErrorScale = scaled.weightErrorScale;
  out.aimErrorScale = scaled.aimErrorScale;
  out.ability = card
    ? { skipId: card.skipId, name: card.name, icon: card.icon, color: card.color }
    : null;
  out.stoneFlags = abilityStoneFlags(card);
  return out;
}

/** Does this card fit a shot kind ('draw', 'guard', 'double', ...)? */
export function abilityFitsShot(ability, kind) {
  const card = ability && typeof ability === 'object' && ability.flags
    ? ability
    : abilityForSkip(ability);
  if (!card || !kind) return false;
  return card.kinds.indexOf(kind) >= 0;
}

/**
 * Lacquer Corner: read the lane twice. Doubles a lane/knot bias deviation
 * from neutral (drag 0.88 -> 0.76, curl 1.15 -> 1.30; knot drag 0.78 ->
 * 0.56, curl 1.22 -> 1.44), clamped so the rock stays physical. Marks
 * laneDoubled so physics never doubles the same bias twice. Null-safe.
 */

/** FIX6 PART4: live AI next-shot intent. Real chooseAiShot on a */









export const AI_INTENT_PILL_RECT=Object.freeze({x:880,y:754,w:240,h:38});const cache=new WeakMap();
const TARGETS='takeout double peel hack freeze tick raise';

function boardKey(s,rival){const stones=(s.stones||[]).filter(t=>t&&t.alive)
   .map(t=>`${t.id}:${t.team}:${t.x.toFixed(3)},${t.y.toFixed(3)}`).join('|');
 return [s.seed,s.end,s.stonesThrown,s.thrower,rival,s.personality,s.hammer,
   s.difficulty,(s.habits||{}).total||0,s.iceWear?s.iceWear.version:-1,
   s.pendingPlan?`p:${s.pendingPlan.kind}`:'',stones].join('#');}
/* Clone minus rng: live state never touched. */
function snapshot(s,rival){const {rng,...rest}=s;const snap=JSON.parse(JSON.stringify(rest));
 snap.thrower=rival; snap.pendingPlan=null; snap.delivery=null;if(s.thrower!==rival)
   snap.stonesThrown=Math.min(SHEET.rocksPerEnd-1,(s.stonesThrown||0)+1);
 snap.stones=(snap.stones||[]).map(t=>({...t,vx:0,vy:0,moving:false}));return snap;}
function simulatePlan(s,rival,plan){const snap=snapshot(s,rival);const resting=snap.stones.filter(t=>t.alive);
 const v=releaseVelocity(SHEET.hackX,0,plan.aimY,plan.weight,plan.spin);
 const d={id:'intent',team:rival,x:SHEET.hackX,y:0,vx:v.vx,vy:v.vy,spin:plan.spin,
   handle:plan.spin>0?-0.5:0.5,r:SHEET.stoneR,alive:true,moving:true,crossedHog:false,out:null};
 const sim={...snap,stones:resting.concat(d),delivery:d,phase:'slide',sweeping:false,
   sweepHeat:0,sweepPower:plan.sweepPower||1,trails:[],particles:[],impacts:[],
   fastSim:true,forecastOnly:true,fgzSnapshot:snapshotStones(resting),rng:mulberry32(4242)};for(let t=0;t<22;t+=1/30){
   if(!sim.stones.some(u=>u.alive&&u.moving))break;
   sim.sweeping=plan.sweepFrom!=null&&d.alive&&d.moving&&d.x>=plan.sweepFrom;stepWorld(sim,1/30);}
 return scoreEnd(sim.stones);}
const diff=(sc,team)=>!sc.team?0:sc.team===team?sc.points:-sc.points;

/** {skipName,callLabel,targetStoneRank,winSwingPct,habitRead,...} */
export function computeAiIntentPreview(s){if(!s)return null;
 const rival=otherTeam(s.human||'hong'),key=boardKey(s,rival);const hit=cache.get(s);
 if(hit&&hit.key===key)return hit.intent;const snap=snapshot(s,rival);
 const plan=s.pendingPlan&&s.thrower===rival?s.pendingPlan
   :applyMomentumToAiPlan(snap,chooseAiShot(snap,mulberry32(seedFrom(key))));const skip=skipById(s.personality);
 const skipName=((skip&&skip.name)||(plan.personality&&plan.personality.name)||'Rival').toUpperCase();
 const target=TARGETS.includes(plan.kind)
   ?measureHouseStones(s.stones).find(e=>e.inHouse&&e.team!==rival):null;
 const callLabel=(plan.signature&&plan.signature.name?plan.signature.name.toUpperCase()
   :(plan.kind==='hack'?'TAKEOUT':String(plan.kind||'draw').toUpperCase()))
   +(target?` #${target.rank}`:'');const after=simulatePlan(s,rival,plan);const quality=Math.max(-1,Math.min(1,
   (diff(after,rival)-diff(scoreEnd(s.stones||[]),rival))/2));const pct=w=>w.hammer===rival?w.winPct:w.stealPct;
 const winSwingPct=pct(computeWinBlankSteal(snap,quality))-pct(computeWinBlankSteal(snap,0));
 const read=plan.read||{};const habitRead=!read.total?'no habit read yet'
   :read.confidence>=0.6?`counters your ${read.pct}% ${read.dominantTurn}`
   :`reads ${read.pct}% ${read.dominantTurn}`;const intent={skipName,skipId:s.personality||null,
   badgeColour:(skip&&skip.jacket)||'#37474F',team:rival,kind:plan.kind,callLabel,
   targetStoneRank:target?target.rank:null,winSwingPct,habitRead,
   projected:{team:after.team,points:after.points},
   provisional:s.thrower!==rival,plan};cache.set(s,{key,intent});return intent;}
/* Plan for match-loop to execute verbatim; null if board moved. */
export function cachedAiIntentPlan(s){if(!s||s.thrower!==otherTeam(s.human||'hong'))return null;
 const hit=cache.get(s);return hit&&hit.key===boardKey(s,s.thrower)?hit.intent.plan:null;}
/** Pill <=240x38: badge,"KHÓI NEXT: TAKEOUT #1",swing,habit read. */
export function drawAiIntentPill(g,intent,rect=AI_INTENT_PILL_RECT){
 if(!g||!intent||!rect)return{drawn:false,label:''};
 const{x,y,w,h}=rect,label=`${intent.skipName} NEXT: ${intent.callLabel}`;
 const swing=`${intent.winSwingPct>0?'+':''}${intent.winSwingPct}%`;g.save();g.beginPath();g.moveTo(x+10,y);
 g.arcTo(x+w,y,x+w,y+h,10);g.arcTo(x+w,y+h,x,y+h,10);g.arcTo(x,y+h,x,y,10);g.arcTo(x,y,x+w,y,10);g.closePath();
 g.fillStyle='rgba(22,16,14,0.88)';g.fill();g.strokeStyle=intent.badgeColour;g.lineWidth=1.6;g.stroke();
 g.beginPath();g.arc(x+17,y+h/2,11,0,Math.PI*2);g.fillStyle=intent.badgeColour;g.fill();
 g.textBaseline='middle';g.textAlign='left';let size=13;g.font=`bold ${size}px system-ui,sans-serif`;
 while(size>9&&g.measureText(label).width>w-82){size-=0.5;g.font=`bold ${size}px system-ui,sans-serif`;}
 g.fillStyle='#F4E9D8';g.fillText(label,x+34,y+12);
 g.font='10.5px system-ui,sans-serif';g.fillStyle='rgba(244,233,216,0.78)';g.fillText(intent.habitRead,x+34,y+h-10);
 g.textAlign='right';g.font='bold 13px system-ui,sans-serif';g.fillStyle=intent.winSwingPct>=0?'#F2D16B':'#9FB4C7';
 g.fillText(swing,x+w-9,y+h/2);g.restore();return{drawn:true,label:`${label} · ${swing}`};}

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
    text: shown.length ? `PLAN: ${shown.join(' → ')}` : 'PLAN:',
    shots: { guard, draw, take },
  };
}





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

/** KH\u00d3I candidate evaluators: every draw, takeout, guard,
 * lane-ride and signature candidate is simulated on the real physics
 * and graded from the resting house. */










export { analyzePlayerHabits, chooseAiShot };

export function selectAiPersonality(id) {
  const list = Array.isArray(RIVAL_SKIPS) ? RIVAL_SKIPS : [];
  let profile = null;
  for (let i = 0; i < list.length; i++) if (list[i].id === id) profile = list[i];
  if (!profile && id === 'vang') {
    for (let i = 0; i < list.length; i++) if (list[i].id === 'lan') profile = list[i];
  }
  if (!profile && list.length) profile = list[0];
  if (profile) return normalizeProfile(profile);
  for (let i = 0; i < SKIPS.length; i++) if (SKIPS[i].id === id) return normalizeProfile(SKIPS[i]);
  return normalizeProfile(SKIPS[2]);
}

export function evaluateDrawTarget(state) {
  const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
  const lines = [
    { aimY: -0.85, spin: 1 },
    { aimY: -0.15, spin: 1 },
    { aimY: 0.15, spin: -1 },
    { aimY: 0.85, spin: -1 },
  ];
  const weights = [clamp(zones.draw + 0.02, 0.12, 0.92), clamp(zones.draw + 0.14, 0.14, 0.95)];
  let best = null;
  for (let a = 0; a < lines.length; a++) {
    for (let w = 0; w < weights.length; w++) {
      for (let s = 0; s < 1; s++) {
        const sim = simulateCandidate(state, lines[a].aimY, weights[w], lines[a].spin, null);
        const score = gradeSim(state, sim);
        if (!best || score > best.score) {
          best = {
            aimY: lines[a].aimY,
            weight: weights[w],
            spin: lines[a].spin,
            score,
            kind: 'draw',
            sweepFrom: null,
            rideLane: sim.laneTicks > 6,
            rideKnot: sim.knotTicks > 0,
          };
        }
      }
    }
  }
  if (best) {
    const carried = simulateCandidate(state, best.aimY, best.weight, best.spin, SHEET.hogX + 0.4);
    const carriedScore = gradeSim(state, carried);
    if (carriedScore > best.score + 0.4) {
      best = { ...best, score: carriedScore, sweepFrom: SHEET.hogX + 0.4 };
    }
  }
  return best;
}

export function evaluateTakeoutTarget(state) {
  const opp = otherTeam(state.thrower);
  let best = null;
  const targets = state.stones
    .filter((stone) => stone.alive && stone.team === opp)
    .sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y) - Math.hypot(b.x - SHEET.teeX, b.y))
    .slice(0, 3);
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
    const weights = [clamp(zones.take + 0.22, 0.3, 0.95), clamp(zones.take + 0.46, 0.35, 0.97)];
    const spin = target.y >= 0 ? 1 : -1;
    for (let w = 0; w < weights.length; w++) {
      const sim = simulateCandidate(state, target.y, weights[w], spin, null);
      let score = gradeSim(state, sim);
      const now = findId(sim.stones, target.id);
      const before = Math.hypot(target.x - SHEET.teeX, target.y);
      if (!now || !now.alive) score += 18 + Math.max(0, 2.2 - before) * 6;
      else score += (Math.hypot(now.x - SHEET.teeX, now.y) - before) * 5;
      if (!best || score > best.score) {
        best = {
          aimY: target.y,
          weight: weights[w],
          spin,
          score,
          kind: weights[w] > 0.78 ? 'peel' : 'hack',
          sweepFrom: null,
          target: target.id,
          rideLane: sim.laneTicks > 6,
          rideKnot: sim.knotTicks > 0,
        };
      }
    }
  }
  return best;
}

export function evaluateGuardTarget(state, read) {
  const habits = read || analyzePlayerHabits(state);
  // Out-turn curls toward the right lane, in-turn toward the left: park the
  // guard on the approach the player has been favouring.
  const side = habits.dominantTurn === 'out-turn' ? -1 : 1;
  const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
  const guardWeight = clamp(zones.draw - 0.07, 0.1, 0.85);
  const aims = [side * 0.55, side * 0.2, 0];
  let best = null;
  for (let a = 0; a < aims.length; a++) {
    const spin = aims[a] >= 0 ? 1 : -1;
    const sim = simulateCandidate(state, aims[a], guardWeight, spin, null);
    const delivery = sim.delivery;
    let score = gradeSim(state, sim);
    const front = SHEET.teeX - SHEET.houseR;
    if (delivery.alive && delivery.x >= SHEET.hogX && delivery.x <= front + 0.2) {
      score += 16 - Math.abs(delivery.y - side * 0.45) * 6;
    } else {
      score -= 18;
    }
    if (!best || score > best.score) {
      best = {
        aimY: aims[a],
        weight: guardWeight,
        spin,
        score,
        kind: 'guard',
        sweepFrom: null,
        guardSide: side < 0 ? 'right' : 'left',
      };
    }
  }
  return best;
}

export function evaluateLaneRideTarget(state) {
  const lanes = (state && state.lanes) || [];
  if (!lanes.length) return null;
  const personality = selectAiPersonality(state.personality);
  let knots = [];
  try {
    knots = findLacquerKnots(lanes) || [];
  } catch (err) {
    void err;
    knots = [];
  }
  const targets = [];
  for (let i = 0; i < knots.length; i++) targets.push({ x: knots[i].x, y: knots[i].y, knot: true });
  const own = safeOwnership(lanes);
  for (let i = 0; i < lanes.length && targets.length < 3; i++) {
    const lane = lanes[i];
    if (!lane.points || lane.points.length < 2) continue;
    const mid = lane.points[Math.floor(lane.points.length / 2)];
    if (mid.x > SHEET.hogX - 2) targets.push({ x: mid.x, y: mid.y, knot: false });
  }
  if (!targets.length) return null;
  let best = null;
  for (let t = 0; t < targets.length; t++) {
    const target = targets[t];
    const spins = [target.y >= 0 ? -1 : 1];
    for (let s = 0; s < spins.length; s++) {
      // Aim wide of the knot/lane entry so the curl carries the stone onto it.
      const aimY = clamp(target.y - spins[s] * 0.85, -1.35, 1.35);
      const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
      const rideWeight = clamp(zones.draw, 0.12, 0.9);
      const sim = simulateCandidate(state, aimY, rideWeight, spins[s], SHEET.hogX + 0.2);
      let score = gradeSim(state, sim);
      score += sim.knotTicks * 2.4 + Math.min(8, sim.laneTicks * 0.35);
      score += personality.laneRide * (target.knot ? 7 : 3.5);
      score += ((own[state.thrower] || 0) - (own[otherTeam(state.thrower)] || 0)) * 4;
      if (!best || score > best.score) {
        best = {
          aimY,
          weight: rideWeight,
          spin: spins[s],
          score,
          kind: 'draw',
          sweepFrom: SHEET.hogX + 0.2,
          rideKnot: target.knot || sim.knotTicks > 0,
          rideLane: true,
        };
      }
    }
  }
  return best;
}


/** The skip's signature shot as a simulated candidate. Each kind aims
 * at its own target family and earns a kind-specific bonus on top of
 * the generic grade: freeze gap, raise into the house, guards parked,
 * tick displacement, stones removed. Deterministic: same state and
 * parameters always return the same candidate. */
export function evaluateSignatureShot(state, personality) {
  const profile = personality || selectAiPersonality(state.personality);
  const sig = profile.signature;
  if (!sig) return null;
  const zones = weightZoneBounds(state.hallId || state.hall, state.end, state.stonesThrown);
  const opp = otherTeam(state.thrower);
  const alive = (state.stones || []).filter((stone) => stone.alive);
  const byButton = (a, b) => Math.hypot(a.x - SHEET.teeX, a.y) - Math.hypot(b.x - SHEET.teeX, b.y);
  const oppStones = alive.filter((stone) => stone.team === opp).sort(byButton);
  const ownStones = alive.filter((stone) => stone.team === state.thrower).sort(byButton);
  const front = SHEET.teeX - SHEET.houseR;
  const candidates = [];
  const add = (aimY, weight, spin, bonusOf) => {
    const w = clamp(weight + (sig.weightBias || 0), 0.08, 0.97);
    const sweepFrom = sig.sweepFrom == null ? null : SHEET.hogX + sig.sweepFrom;
    const sim = simulateCandidate(state, clamp(aimY, -1.4, 1.4), w, spin, sweepFrom);
    let score = gradeSim(state, sim);
    if (score > -40 && bonusOf) score += bonusOf(sim);
    candidates.push({
      aimY: clamp(aimY, -1.4, 1.4), weight: w, spin, score,
      kind: sig.kind, signature: sig.name, sweepFrom,
      rideLane: sim.laneTicks > 6, rideKnot: sim.knotTicks > 0,
    });
  };
  const removed = (sim) => oppStones.filter((t) => {
    const now = findId(sim.stones, t.id);
    return !now || !now.alive;
  }).length;
  switch (sig.kind) {
    case 'freeze': {
      const target = oppStones.find((stone) => Math.hypot(stone.x - SHEET.teeX, stone.y) <= SHEET.houseR) || oppStones[0];
      if (!target) return null;
      for (const dw of [-0.06, -0.02, 0.02]) for (const da of [-0.35, 0, 0.35]) {
        add(target.y + da, zones.draw + dw, target.y >= 0 ? 1 : -1, (sim) => {
          const d = sim.delivery;
          if (!d.alive) return -8;
          const gap = Math.hypot(d.x - target.x, d.y - target.y);
          return 15 - Math.abs(gap - 0.64) * 16 + (d.x < target.x ? 4 : -4);
        });
      }
      break;
    }
    case 'raise': {
      const target = ownStones.find((stone) => stone.x >= SHEET.hogX && stone.x < front + 0.4) || ownStones[0];
      if (!target) return null;
      for (const dw of [-0.08, 0, 0.08]) for (const da of [-0.2, 0, 0.2]) {
        add(target.y + da, zones.take + dw, target.y >= 0 ? 1 : -1, (sim) => {
          const now = findId(sim.stones, target.id);
          if (!now || !now.alive) return -6;
          const dist = Math.hypot(now.x - SHEET.teeX, now.y);
          return (dist <= SHEET.houseR ? 17 : 0) + Math.max(0, 2.4 - dist) * 3;
        });
      }
      break;
    }
    case 'takeout': {
      if (!oppStones.length || state.stonesThrown < SHEET.fgzRocks) return null;
      const target = oppStones[0];
      add(target.y, zones.take + 0.1, target.y >= 0 ? 1 : -1,
        (sim) => removed(sim) * 9 + (sim.delivery.alive ? 3 : 0));
      break;
    }
    case 'double': {
      if (oppStones.length < 2 || state.stonesThrown < SHEET.fgzRocks) return null;
      const a = oppStones[0];
      const b = oppStones[1];
      add((a.y + b.y) / 2, zones.take + 0.16, a.y >= 0 ? 1 : -1,
        (sim) => removed(sim) * 11);
      add(a.y, zones.take + 0.2, a.y >= 0 ? 1 : -1,
        (sim) => removed(sim) * 11);
      break;
    }
    case 'guard': {
      for (const side of [1, -1]) {
        add(side * Math.abs(sig.aimBias || 0.45), zones.draw - 0.04, side > 0 ? 1 : -1, (sim) => {
          const d = sim.delivery;
          if (!d.alive) return -8;
          const parked = d.x >= SHEET.hogX && d.x <= front + 0.2;
          return parked ? 15 - Math.abs(Math.abs(d.y) - 0.45) * 6 : -10;
        });
      }
      break;
    }
    case 'tick': {
      const target = oppStones.find((stone) => stone.x >= SHEET.hogX && stone.x < front + 0.4) || oppStones[0];
      if (!target || state.stonesThrown < SHEET.fgzRocks) return null;
      const side = target.y >= 0 ? 1 : -1;
      for (const off of [0.35, 0.55, 0.75]) for (const dw of [-0.02, 0.06]) add(target.y + side * off, zones.draw + dw, -side, (sim) => {
        const now = findId(sim.stones, target.id);
        if (!now || !now.alive) return 6;
        const moved = Math.hypot(now.x - target.x, now.y - target.y);
        const sweet = moved >= 0.2 && moved <= 1.4 ? 14 : moved > 0.05 ? 5 : -4;
        return sweet + (sim.delivery.alive ? 4 : 0);
      });
      break;
    }
    case 'corner': {
      for (const side of [1, -1]) {
        add(side * Math.abs(sig.aimBias || 0.95), zones.draw + 0.03, -side, (sim) => {
          const d = sim.delivery;
          if (!d.alive) return -8;
          const dist = Math.hypot(d.x - SHEET.teeX, d.y);
          const corner = Math.abs(d.y) >= 0.75 && dist <= SHEET.houseR;
          return corner ? 15 - dist * 3 : dist <= SHEET.houseR ? 4 : -6;
        });
      }
      break;
    }
    default: { // draw: Lotus Draw, soft weight, late sweep
      for (const aimY of [-0.4, 0, 0.4]) {
        add(aimY, zones.draw + 0.02, aimY >= 0 ? -1 : 1, (sim) => {
          const d = sim.delivery;
          if (!d.alive) return -8;
          const dist = Math.hypot(d.x - SHEET.teeX, d.y);
          return Math.max(0, 12 - dist * 7) + sim.knotTicks * 1.5;
        });
      }
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].score > -89 ? candidates[0] : null;
}

function normalizeProfile(profile) {
  const accuracy = profile.accuracy != null ? profile.accuracy : 1 - (profile.noise || 0.06) * 2.4;
  const aggression = profile.aggression != null ? profile.aggression : profile.take != null ? profile.take : 0.45;
  const styleText = String(profile.style || '').toLowerCase();
  let style = 'hammer';
  if (styleText.indexOf('draw') >= 0 || styleText.indexOf('freeze') >= 0 || styleText.indexOf('guard') >= 0) style = 'draw';
  else if (styleText.indexOf('peel') >= 0 || styleText.indexOf('takeout') >= 0 || styleText.indexOf('double') >= 0 || styleText.indexOf('raise') >= 0 || styleText.indexOf('tick') >= 0) style = 'peel';
  else if (profile.style === 'draw' || profile.style === 'peel' || profile.style === 'hammer') style = profile.style;
  const rawName = String(profile.name || 'Mai');
  return {
    ...profile,
    id: profile.id || 'mai',
    name: rawName.indexOf('Skip ') === 0 ? rawName : `Skip ${rawName}`,
    accuracy: clamp(accuracy, 0.3, 0.98),
    aggression: clamp(aggression, 0, 1),
    guardBias: clamp(profile.guardBias != null ? profile.guardBias : 0.45, 0, 1),
    sweepPower: clamp(profile.sweepPower != null ? profile.sweepPower : 0.85, 0.4, 1.3),
    laneRide: clamp(profile.laneRide != null ? profile.laneRide : 0.5, 0, 1),
    style,
    styleLabel: profile.style || style,
    signature: profile.signature || { name: 'Lotus Draw', kind: 'draw', aimBias: 0, weightBias: 0, spin: 0, commit: 6, sweepFrom: null },
    noise: clamp((1 - accuracy) * 0.34, 0.015, 0.16),
    take: clamp(aggression, 0.05, 0.92),
  };
}

function deliveryStone(state, aimY, weight, spin) {
  const vel = releaseVelocity(SHEET.hackX, 0, aimY, weight, spin);
  return {
    id: state.stonesThrown + 1,
    team: state.thrower,
    x: SHEET.hackX,
    y: 0,
    vx: vel.vx,
    vy: vel.vy,
    spin,
    handle: spin > 0 ? -0.5 : 0.5,
    r: SHEET.stoneR,
    alive: true,
    moving: true,
    crossedHog: false,
    out: null,
  };
}

function simulateCandidate(state, aimY, weight, spin, sweepFrom) {
  const resting = [];
  for (let i = 0; i < state.stones.length; i++) {
    const s = state.stones[i];
    resting.push({ ...s, vx: 0, vy: 0, moving: false });
  }
  const delivery = deliveryStone(state, aimY, weight, spin);
  const lanes = cloneLanes(state.lanes);
  const sim = {
    stones: resting.concat(delivery),
    delivery,
    thrower: state.thrower,
    stonesThrown: state.stonesThrown,
    phase: 'slide',
    sweeping: false,
    sweepHeat: 0,
    sweepPower: selectAiPersonality(state.personality).sweepPower,
    trails: [],
    activeTrail: null,
    particles: [],
    impacts: [],
    rng: mulberry32(4242),
    fgzSnapshot: snapshotStones(resting),
    lanes,
    lanesUsed: lanes.length,
    hall: state.hall || null,
    hallId: state.hallId || null,
    end: state.end || 1,
    broomStyle: state.broomStyle || null,
    broomStyleId: state.broomStyleId || null,
    laneTicks: 0,
    knotTicks: 0,
    fastSim: true,
  };
  let time = 0;
  while (time < 22) {
    if (!anyMoving(sim.stones)) break;
    sim.sweeping = sweepFrom != null && delivery.alive && delivery.moving && delivery.x >= sweepFrom;
    if (delivery.alive && delivery.moving && delivery.x >= SHEET.hogX - 3) {
      const bias = safeLaneBias(lanes, delivery);
      if (bias) {
        sim.laneTicks += 1;
        if (bias.knot) sim.knotTicks += 1;
      }
    }
    stepWorld(sim, 1 / 30);
    time += 1 / 30;
  }
  return sim;
}

function cloneLanes(lanes) {
  const out = [];
  const list = lanes || [];
  for (let i = 0; i < list.length; i++) {
    const lane = list[i];
    out.push({
      ...lane,
      points: (lane.points || []).map((point) => ({ x: point.x, y: point.y })),
    });
  }
  return out;
}

function safeLaneBias(lanes, stone) {
  try {
    return laneBiasCached(lanes, stone);
  } catch (err) {
    void err;
    return null;
  }
}

function safeOwnership(lanes) {
  try {
    const own = laneOwnership(lanes || []);
    if (own && typeof own === 'object') return own;
  } catch (err) {
    void err;
  }
  return { hong: 0, bach: 0, depth: 0 };
}

function anyMoving(stones) {
  for (let i = 0; i < stones.length; i++) if (stones[i].alive && stones[i].moving) return true;
  return false;
}

function gradeSim(state, sim) {
  const fgz = evaluateFreeGuardZone(sim, sim.fgzSnapshot);
  if (fgz.violation) return -90;
  const delivery = sim.delivery;
  if (!delivery.crossedHog || !delivery.alive) return -36;
  const measured = measureButtonDistances(sim.stones);
  const me = state.thrower;
  let myBest = 99;
  let oppBest = 99;
  for (let i = 0; i < measured.length; i++) {
    const m = measured[i];
    if (!m.inHouse) continue;
    if (m.team === me && m.meters < myBest) myBest = m.meters;
    if (m.team !== me && m.meters < oppBest) oppBest = m.meters;
  }
  let score = myBest < 90 ? -myBest * 5 : -14;
  if (myBest < oppBest) score += 28 + (oppBest - myBest) * 7;
  else if (oppBest < 90) score -= 6;
  if (state.stonesThrown < SHEET.fgzRocks && delivery.x < SHEET.teeX) {
    const fromTee = Math.hypot(delivery.x - SHEET.teeX, delivery.y);
    if (fromTee > SHEET.houseR && delivery.x > SHEET.hogX) score += 10;
  }
  return score;
}

function findId(stones, id) {
  for (let i = 0; i < stones.length; i++) if (stones[i].id === id) return stones[i];
  return null;
}

/** F2: should the AI spend its once-per-match card on this pick?
 * Returns the ability card or null. Requires coordinator-owned
 * state.abilities (createAbilityState) with an unused card for the
 * throwing team whose skip matches this personality; without it the AI
 * never fires, so legacy states and playthroughs are unchanged.
 * Deterministic: reads only state/pick, draws no rng. Situational cards
 * (raise/tick/double/takeout/pine guard) fire when their situation is
 * the pick; draw-family cards wait for pressure (opponent lying shot,
 * late end, or the signature shot itself) instead of burning rock one. */
export function aiAbilityIntent(state, personality, pick, ctx) {
  if (!state || !personality || !pick) return null;
  const slot = state.abilities && state.abilities[state.thrower];
  if (!slot || slot.used) return null;
  const card = abilityForSkip(personality.id);
  if (!card || slot.skipId !== card.skipId) return null;
  if (slot.armed) return card; // already committed by the coordinator
  const kind = pick.kind || 'draw';
  const fits = abilityFitsShot(card, kind);
  if (!fits) return null;
  const context = ctx || {};
  const thrown = state.stonesThrown || 0;
  const end = state.end || 1;
  const late = end >= 7 || thrown >= 12;
  const lastChance = end >= 8 && !!context.lastRock;
  const pressure = !!context.oppBest || late || thrown >= 8;
  const signaturePick = !!pick.signature;
  switch (card.skipId) {
    case 'mai': // Lotus Draw: a draw that matters
      return signaturePick && pressure || kind === 'draw' && pressure || lastChance ? card : null;
    case 'khoi': // Smoke Freeze: freeze to a stone, or late draw
      return kind === 'freeze' || (kind === 'draw' && context.oppBest) || lastChance ? card : null;
    case 'lan': // Jade Raise: the raise itself, or a hit that must move stone
      return kind === 'raise' || !!context.oppBest || lastChance ? card : null;
    case 'binh': // River Takeout: a takeout on a stone that is lying well
      return (context.oppBest && context.oppBest.meters < 0.9) || late || lastChance ? card : null;
    case 'tung': // Pine Guard: root an early guard they cannot tap away
      return kind === 'guard' && (thrown < 8 || signaturePick) ? card : null;
    case 'ngoc': // Pearl Tick: the tick itself
      return kind === 'tick' || lastChance ? card : null;
    case 'hung': // Drum Double: the double, or two opponent stones in house
      return kind === 'double' || (context.oppInHouse || 0) >= 2 || lastChance ? card : null;
    case 'son': // Lacquer Corner: riding a lane/knot, or a late corner draw
      return pick.rideLane || pick.rideKnot || (signaturePick && pressure) || lastChance ? card : null;
    default:
      return null;
  }
}


registerAiEvaluators({
  evaluateDrawTarget, evaluateTakeoutTarget, evaluateGuardTarget,
  evaluateLaneRideTarget, evaluateSignatureShot, aiAbilityIntent, selectAiPersonality, abilityForSkip,
});
const khoi = {
  abilityForSkip,
  createAbilityState,
  armAbility,
  disarmAbility,
  activeAbility,
  consumeArmedAbility,
  abilityAvailable,
  applyAbilityError,
  abilityThrowMods,
  abilityFitsShot,
  computeAiIntentPreview,
  cachedAiIntentPlan,
  drawAiIntentPill,
  endPlanFromPlanner,
  selectAiPersonality,
  evaluateDrawTarget,
  evaluateTakeoutTarget,
  evaluateGuardTarget,
  evaluateLaneRideTarget,
  evaluateSignatureShot,
  aiAbilityIntent,
  SKIP_ABILITIES,
  AI_INTENT_PILL_RECT,
  FREEZE_GAP_M,
  FREEZE_MAX_SPEED,
  PINE_TAP_MAX_REL,
  doubleLaneBias,
  abilityStoneFlags,
  analyzePlayerHabits,
  chooseAiShot,
};

