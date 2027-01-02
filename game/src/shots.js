/** Deterministic scenes for ?shot=aim|sweep|takeout|summary&seed=1. */

import { commentaryForEvent, winSeries } from './commentary.js';
import { gradeShotToast, spawnGoldLeafBurst } from './impact-juice-gold-leaf.js';
import { SHEET } from './config.js';
import { hallById } from './data-skips.js';
import { callById, callOdds, rivalCallPhrase, shotLogFromRest, simulateLandingForecast, simulatePlanOutcomes } from './landing-forecast-monte-carlo.js';
import { seedLane } from './lacquer-lanes-remember-every-path.js';
import { releaseVelocity, stepWorld, predictShotTrajectory, stepStoneMotion } from './physics-sim.js';
import { mulberry32 } from './random.js';
import { scoreEnd } from './rules.js';
import { analyzePlayerHabits, chooseAiShot } from './khoi-ai-reads-your-habits.js';
import { createLacquerCup, cupSkipId, recordMatchResult } from './tet-cup.js';
import { iceReportForState } from './ice-report-hall-weather.js';
import { applyShotToMomentum, createMomentumState } from './momentum-crowd-roar.js';
import { beginMulticamRecording, finalizeMulticam, setMulticamCursor } from './replay-multicam-slowmo.js';
import { awardMatchReward, buyOrEquip, ensureShop } from './li-xi-shop-cosmetics.js';
import { ensureDaily } from './daily-challenge-seeded.js';
import { openPuzzleHub } from './puzzle-tournament-hub.js';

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
 * replay Huế, cup Cửu Long), art-only: hallArtId/hallBadge drive
 * halls-art.js via render.js and never feed physics. The physics
 * hall stays whatever panelState priced the staged plan/forecast/
 * win% numbers on (Đà Lạt for aim/cover/replay); switching
 * state.hallId to the art hall would reprice those numbers and
 * break the staged geometry claims in the builders below. */
function hallArt(state, id, badge) {
  state.hallArtId = id;
  state.hallBadge = badge;
}

export function buildShotScene(name, seed) {
  const map = { sweep: 'cover', cover: 'cover', takeout: 'replay', replay: 'replay', puzzles: 'replay', summary: 'cup', cup: 'cup', aim: 'aim' };
  const scene = map[name] || 'aim';
  const state = createMatch(seed || 1, 'ai');
  state.frozen = true;
  if (scene === 'aim') buildAim(state);
  else if (scene === 'cover') buildSweep(state);
  else if (scene === 'replay') { buildTakeout(state); stagePuzzleHub(state); }
  else buildSummary(state);
  state.frozen = true;
  state.shotName = scene;
  return state;
}

function buildAim(state) {
  state.phase = 'aim';
  state.end = 6;
  state.endScores = [
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 2, blank: false, hammer: 'hong' },
    { hong: 2, bach: 0, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
    { hong: 0, bach: 1, blank: false, hammer: 'bach' },
  ];
  state.totals = { hong: 4, bach: 3 };
  state.hammer = 'bach';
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
  state.lanes = knotLanes(51, 1);
  state.knots = [{ x: 20, y: 1.05, boost: 0.22 }];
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
  state.phase = 'slide';
  state.end = 8;
  // FIX9 Part J: linescore history must obey the hammer rule
  // (scoring team loses the hammer, blank keeps it): the hammer
  // team scores every end, so it flips each end and Hong holds it
  // for end 8 tied 5-5.
  state.endScores = [
    { hong: 0, bach: 2, blank: false, hammer: 'bach' },
    { hong: 2, bach: 0, blank: false, hammer: 'hong' },
    { hong: 0, bach: 1, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
    { hong: 0, bach: 1, blank: false, hammer: 'bach' },
    { hong: 2, bach: 0, blank: false, hammer: 'hong' },
    { hong: 0, bach: 1, blank: false, hammer: 'bach' },
  ];
  state.totals = { hong: 5, bach: 5 };
  state.hammer = 'hong';
  state.thrower = 'hong';
  state.lastStone = true;
  state.stonesThrown = 15;
  state.callId = 'come';
  // v7-M0 G2 staging: the delivery freezes RIDING THROUGH the
  // Gold-Jade Knot on the lacquer lane near frame centre (world
  // 32.85, screen ~(535, 395) in the G1 cover camera), not in an
  // empty corner. Weight/aim/sweep searched against the real
  // physics: swept (0.30 heat) ends 36.18, -0.11 (27 cm from the
  // tee, inside the 4-ft ring); unswept dies at 33.45, -0.40.
  // Aim/weight tuned at v7-M0 integration so the dry guard sits
  // low enough (y -0.39) for both sweepers' brushes and handles
  // to clear it while the delivery rides the knot.
  state.weight = 0.32;
  state.aimY = 1.2;
  state.spin = -1;
  state.personality = 'mai';
  const previewDry = predictShotTrajectory({ x: SHEET.hackX, y: 0, aimY: 1.2, weight: 0.32, spin: -1, sweep: 0 });
  const previewWet = predictShotTrajectory({ x: SHEET.hackX, y: 0, aimY: 1.2, weight: 0.32, spin: -1, sweep: 0.3 });
  // Teal FGZ guard #6 sits exactly ON the unswept dry trajectory
  // (y = yOnPath(previewDry, x) = -0.39 at x 33.40, before the dry
  // stone would stop at 33.45), so the white dashed unswept curve
  // terminates smoothly at the guard. The swept line at the guard's
  // x is y 0.17: 0.56 m (61 px at 109 px/m) above the guard centre,
  // curving around its upper side into the house. The gold swept /
  // white unswept lines diverge by ~0.46 m at the delivery stone.
  // House ring stones all clear the swept line; centres stay at
  // least a stone-diameter apart on screen. FIX5 item 1: the three
  // counting stones sit at distinct radii (1.22 / 1.29 / 1.34 m from
  // the tee, same angles as the old 1.35 m ring) so the House Cam
  // footer reads three different ascending distances (93 / 100 /
  // 105 cm) matching badges 1/2/3, instead of 106 cm three times.
  const guardX = 33.40;
  const resting = [
    rest(1, 'hong', 37.36, 0, 0.4),
    rest(2, 'bach', 36.836, 0.907, 0.2),
    rest(3, 'hong', 35.879, 1.343, -0.5),
    rest(4, 'bach', 34.928, -0.794, 0.6),
    rest(5, 'hong', 35.879, -1.343, 0.3),
    rest(6, 'bach', guardX, yOnPath(previewDry, guardX), 0.2),
    rest(8, 'bach', 36.883, -0.959, -0.4),
  ];
  // Delivery freezes at x 32.85 on the knot (see lanes below),
  // 0.55 m short of the guard, both sweepers bracketing it clear of
  // the guard and the house edge.
  const ride = rideSwept(resting, 1.2, 0.32, -1, 0.3, guardX - 0.55);
  // FIX9 Part L: how many Hồng scores if the swept come-around is
  // made, from the real end scoring of the staged stones plus the
  // swept physics endpoint. The PLAN bar ("COME-AROUND FOR n") and
  // the footer forecast ("SWEEP: LIES n") both read this one value.
  {
    const wetEnd = previewWet[previewWet.length - 1];
    const scored = scoreEnd([...resting, rest(7, 'hong', wetEnd.x, wetEnd.y, 0)]);
    state.coverSweptLies = scored.team === 'hong' ? scored.points : 0;
  }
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
    shotLogFromRest('E8-14', resting[1], 'freeze', 0),
    shotLogFromRest('E8-15', resting[5], 'guard', 0),
  ];
  state.broomPhase = 1.15;
  // v7-M0 G2: the signature mechanic IS the focal point. Hong's
  // fresh lacquer lane follows the real swept trajectory itself
  // (sampled from previewWet, x 30.0..35.4), so the moving stone is
  // visibly RIDING the red-gold band; Bach's 4-end-old jade lane
  // crosses it exactly at the delivery stone (32.85, ~0.30), one
  // glowing Gold-Jade Knot under the stone near frame centre.
  // Lane ownership stays 74/26 (strength 1.0 vs 0.35), pricing
  // into the plan simulation as before.
  const lanePts = [];
  for (let lx = 30.0; lx <= 35.41; lx += 0.6) {
    lanePts.push({ x: +lx.toFixed(2), y: +yOnPath(previewWet, lx).toFixed(3) });
  }
  state.lanes = [
    seeded(31, 'hong', lanePts, 0, 1.0),
    seeded(32, 'bach', bend(30.0, 1.22, 35.6, -0.78, 0), 4, 0.35),
  ];
  const knotY = yOnPath(previewWet, guardX - 0.55);
  state.knots = [{ x: guardX - 0.55, y: +knotY.toFixed(3), boost: 0.22 }];
  state.lanesUsed = state.lanes.length;
  state.shotClock = Math.max(0, 90 - (ride.elapsed || 0));
  const rival = chooseAiShot({
    thrower: 'bach',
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
  // F4: tied 5-5, last stone riding the knot, Hong lying shot: the
  // needle swings Hong and the thin bar inside the score bug shows it.
  applyShotToMomentum(state, { team: 'hong', grade: 'A', bestCm: 27, lying: true, rodeKnot: true, end: 8, stonesThrown: 15, lastStone: true, scoreDiff: 0 });
  panelState(state, true);
}

function buildTakeout(state) {
  state.phase = 'slide';
  state.end = 7;
  state.endScores = [
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 2, blank: false, hammer: 'hong' },
    { hong: 2, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 1, blank: false, hammer: 'hong' },
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 2, blank: false, hammer: 'hong' },
  ];
  state.totals = { hong: 4, bach: 5 };
  state.hammer = 'bach';
  state.thrower = 'hong';
  state.stonesThrown = 10;
  state.callId = 'double';
  state.weight = 0.98;
  state.aimY = -0.4;
  state.spin = 1;
  const line = predictShotTrajectory({
    x: SHEET.hackX,
    y: 0,
    aimY: -0.4,
    weight: 0.98,
    spin: 1,
    sweep: 0,
  });
  const py = yOnPath(line, 35.55);
  const resting = [
    rest(1, 'bach', 35.55, py + 0.34, 0.2),
    rest(2, 'bach', 36.33, py + 0.5, -0.4),
    rest(7, 'hong', 34.78, 0.06, 0.3),
  ];
  const beforeScore = scoreEnd(resting);
  const sim = simulateDelivery(resting, -0.4, 0.98, 1, null, (delivery, simState, steps, hitAt, secondAt) => {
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
    beforeGhosts: resting.filter((stone) => stone.team === 'bach').map(pose),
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
  state.sweeping = false;
  state.sweepHeat = 0;
  state.callId = 'double';
  state.weight = 0.98;
  state.aimY = -0.4;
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
  state.message = 'Double takeout.';
  state.tetBanner = 'TẾT CUP 2027 · HỘI AN FINAL · LÌ XÌ UNLOCKED';
  state.nextId = 100;
  // Art hall is Huế; physics hall stays Đà Lạt via panelState, so
  // the staged double and its win% are priced exactly as before.
  hallArt(state, 'hue', 'Huế');
  panelState(state, false, false);
}

function buildSummary(state) {
  state.mode = 'cup';
  // Tết Cup 2027 played through the real bracket: five stage wins
  // along the tour route, lì xì envelopes opening as stages fall.
  state.cup = createLacquerCup(state.seed);
  const stageScores = [[7, 4], [6, 5], [7, 3], [6, 4], [6, 5]];
  // FIX2 F6: the staged wallet is earned through the real reward
  // formula for each stage win, then spent on real shop items that
  // are equipped on the celebrating team / stones in this shot.
  ensureShop(state);
  for (const [hong, bach] of stageScores) {
    state.liXiRewarded = false;
    awardMatchReward(state, { winner: 'hong', hong, bach });
    recordMatchResult(state.cup, { winner: 'hong', hong, bach });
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
  // Cup art hall is Cửu Long, and no simulation runs after this
  // builder, so the real hall fields can match the art safely.
  state.hallId = 'cuu-long';
  state.hall = hallById(state.hallId);
  state.hallName = 'Cửu Long';
  hallArt(state, 'cuu-long', 'Cửu Long');
  state.personality = 'son';
  state.phase = 'over';
  state.matchFinal = true;
  state.end = 8;
  state.endScores = [
    { hong: 2, bach: 0, blank: false, hammer: 'bach' },
    { hong: 0, bach: 1, blank: false, hammer: 'hong' },
    { hong: 0, bach: 2, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
    { hong: 0, bach: 2, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
    { hong: 1, bach: 0, blank: false, hammer: 'bach' },
    { hong: 1, bach: 0, blank: false, hammer: 'hong' },
  ];
  state.totals = { hong: 6, bach: 5 };
  state.hammer = 'bach';
  state.thrower = 'bach';
  state.stonesThrown = 16;
  state.measure = false;
  state.stones = [
    rest(1, 'hong', SHEET.teeX, 0.14, 0.2),
    rest(2, 'bach', 36.38, -0.46, -0.5),
    rest(3, 'hong', 35.35, 0.88, 0.8),
    rest(4, 'bach', 35.2, -0.78, 0.35),
    rest(5, 'bach', 36.78, 0.62, -0.9),
    rest(6, 'hong', 34.55, -1.15, 0.4),
  ];
  state.summary = scoreEnd(state.stones);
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
  applyShotToMomentum(state, { team: 'hong', grade: 'S', bestCm: 14, lying: true, end: 8, stonesThrown: 16, lastStone: true, scoreDiff: 1 });
  state.message = 'Hồng Hạc wins the Tết Cup 2027 at Hội An.';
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

function rideSwept(resting, aimY, weight, spin, sweep, stopX) {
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
  const stones = resting.map((stone) => ({ ...stone }));
  stones.push(delivery);
  const trail = { points: [], team: 'hong', alpha: 1, fresh: true };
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
    sweepHeat: 0.15,
    trails: [],
    activeTrail: null,
    particles: [],
    impacts: [],
    rng: mulberry32(1),
  };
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

/** FIX9 Part F: screenshot 3 is the real Puzzle & Tournament Hub
 * opened over the staged replay scene (the live multicam replay is
 * untouched; closing the hub in live play returns to the match). The
 * cup progress is played through the real bracket: the opening win
 * over Mai is recorded with recordMatchResult, so the ladder row and
 * the next-match stage are the bracket's own state. Trial stars match
 * the staged double's 14/36 banked total. */
function stagePuzzleHub(state) {
  state.cup = createLacquerCup(state.seed);
  recordMatchResult(state.cup, { winner: 'hong', hong: 6, bach: 4 });
  state.tetCup = state.cup;
  state.trialStarsTotal = 14;
  state.progress = { feats: 12, featsTotal: 18, trials: 14, trialsTotal: 36, knots: 3 };
  openPuzzleHub(state, { showcase: true });
}
