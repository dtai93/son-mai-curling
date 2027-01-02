/** Stage 1 gameplay checks: seams, sweep tags, called shots, puzzles, measure, hammer, hack cam. */

import * as THREE from '../game/vendor/three.module.min.js';
import { SHEET } from '../game/src/config.js';
import { HALLS, RIVAL_SKIPS } from '../game/src/data-skips.js';
import {
  predictShotTrajectory, simulateSweepOutcomes, buildSweepSim, stepWorld, SWEEP_OUTCOME_DT,
} from '../game/src/physics-sim.js';
import { scoreEnd, nextHammer } from '../game/src/rules/end-scoring-hammer.js';
import { advanceEndAndHammer } from '../game/src/rules.js';
import { callShotForStone, evaluateCalledShot } from '../game/src/called-shot-plan.js';
import { khoiCalledShotType } from '../game/src/ai/khoi-shot-planner.js';
import { BUTTON, measureHouseStones } from '../game/src/camera/house-cam.js';
import { createHackCam, applyHackCam } from '../game/src/camera/hack-cam.js';
import {
  LAST_STONE_PUZZLES, PLAY_MODES, TOUR_STOPS, TET_STAGES,
  getRealContentCounts, formatContentStrip, startPuzzle, notePuzzleResult,
} from '../game/src/tet-cup.js';

const failures = [];

function check(cond, message) {
  if (!cond) failures.push(message);
}

function yAtX(points, x) {
  let best = points[0];
  let bestD = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = Math.abs(points[i].x - x);
    if (d < bestD) { best = points[i]; bestD = d; }
  }
  return best;
}

// 1. Gold seam physics. Curl is the lateral change from each stone's own start,
// sampled at the x where the off-seam stone stops.
{
  const seams = [{ id: 'straight', points: [{ x: 4, y: 0 }, { x: 42, y: 0 }] }];
  const vx = 1.2;
  const shoot = (y) => predictShotTrajectory({
    x: 26, y, vx, vy: 0, spin: 1, sweep: 0, goldSeams: seams, lanes: [],
  });
  const on = shoot(0);
  const off = shoot(1.4);
  const onLast = on[on.length - 1];
  const offLast = off[off.length - 1];
  const onTravel = Math.hypot(onLast.x - 26, onLast.y);
  const offTravel = Math.hypot(offLast.x - 26, offLast.y - 1.4);
  const gain = (onTravel - offTravel) / offTravel;
  const at = yAtX(on, offLast.x);
  const onCurl = Math.abs(at.y);
  const offCurl = Math.abs(offLast.y - 1.4);
  const ratio = onCurl / offCurl;
  check(on.length > 2 && off.length > 2, 'seam paths empty');
  check(gain >= 0.12 && gain <= 0.25, `seam glide gain ${gain.toFixed(3)} outside 12–25%`);
  check(ratio >= 0.35 && ratio <= 0.65, `seam curl ratio ${ratio.toFixed(3)} outside 35–65%`);
  check(onCurl < offCurl, 'on-seam curl is not smaller');
}

// 2. No-sweep prediction matches an independent stepWorld + scoreEnd.
{
  const state = {
    thrower: 'hong', stones: [], phase: 'aim', goldSeams: [], lanes: [],
    end: 1, stonesThrown: 0, hallId: 'cuu-long', seed: 1,
  };
  const params = { x: SHEET.hackX, y: 0.2, vx: 2.15, vy: 0.04, spin: 1, team: 'hong' };
  const out = simulateSweepOutcomes(state, params);
  const rerun = (sweep) => {
    const sim = buildSweepSim(state, params, sweep);
    for (let i = 0; i < 1800; i++) {
      stepWorld(sim, SWEEP_OUTCOME_DT);
      if (!sim.stones.some((stone) => stone.alive && stone.moving)) break;
    }
    return scoreEnd(sim.stones);
  };
  const sweptScore = rerun(1);
  const dryScore = rerun(0);
  const same = (scored, packed) => scored.team === packed.score.team
    && scored.points === packed.score.points
    && scored.blank === packed.score.blank;
  check(out.swept.path.length > 1 && out.unswept.path.length > 1, 'sweep paths empty');
  check(out.diverges === true, 'sweep paths do not diverge');
  check(typeof out.swept.tag === 'string' && out.swept.tag.length > 0, 'sweep tag empty');
  check(typeof out.unswept.tag === 'string' && out.unswept.tag.length > 0, 'no-sweep tag empty');
  check(same(sweptScore, out.swept), 'swept scoreEnd mismatch');
  check(same(dryScore, out.unswept), 'unswept scoreEnd mismatch');
}

// 3. Called shots: hit and miss for draw, guard, take-out, freeze, plus Khói.
{
  const rock = (id, team, x, y, extra) => ({
    id, team, x, y, alive: true, r: SHEET.stoneR, ...(extra || {}),
  });
  const run = (type, before, after, delivery) => {
    const state = { end: 1, thrower: 'hong', human: 'hong', stones: before, stonesThrown: 4 };
    callShotForStone(state, 'hong', type);
    return evaluateCalledShot(state, before, after, delivery);
  };
  const drawHit = rock(9, 'hong', SHEET.teeX, 0.04);
  const drawHitResult = run('draw', [], [drawHit], drawHit);
  check(drawHitResult.status === 'hit' && drawHitResult.tick === '✓'
    && drawHitResult.consequence === '✓ Shot rock', `draw hit ${drawHitResult.consequence}`);
  const drawMiss = rock(9, 'hong', 20, 0, { alive: false, out: 'hog' });
  const drawMissResult = run('draw', [], [drawMiss], drawMiss);
  check(drawMissResult.status === 'miss' && drawMissResult.tick === '✗'
    && drawMissResult.consequence === '✗ Hogged — out of play', `draw miss ${drawMissResult.consequence}`);

  const guardHit = rock(9, 'hong', 32.2, 0.1);
  const guardHitResult = run('guard', [], [guardHit], guardHit);
  check(guardHitResult.status === 'hit' && guardHitResult.consequence === '✓ Guard set',
    `guard hit ${guardHitResult.consequence}`);
  const guardMiss = rock(9, 'hong', 27, 0);
  const guardMissResult = run('guard', [], [guardMiss], guardMiss);
  check(guardMissResult.status === 'miss' && guardMissResult.tick === '✗'
    && guardMissResult.consequence.length > 0, `guard miss ${guardMissResult.consequence}`);

  const opp = rock(1, 'bach', SHEET.teeX, 0.2);
  const taken = rock(1, 'bach', 40, 0.2, { alive: false, out: 'back' });
  const shooter = rock(9, 'hong', 33, 0);
  const takeHit = run('take-out', [opp], [taken, shooter], shooter);
  check(takeHit.status === 'hit' && takeHit.consequence === '✓ Clean take-out',
    `take-out hit ${takeHit.consequence}`);
  const takeMiss = run('take-out', [opp], [opp, rock(9, 'hong', 28, 0)], rock(9, 'hong', 28, 0));
  check(takeMiss.status === 'miss' && takeMiss.tick === '✗' && takeMiss.consequence.length > 0,
    `take-out miss ${takeMiss.consequence}`);

  const frozenOpp = rock(1, 'bach', SHEET.teeX - 0.1, 0.2);
  const frozenShot = rock(9, 'hong', SHEET.teeX - 0.1, 0.45);
  const freezeHit = run('freeze', [frozenOpp], [frozenOpp, frozenShot], frozenShot);
  check(freezeHit.status === 'hit' && freezeHit.consequence === '✓ Tight freeze',
    `freeze hit ${freezeHit.consequence}`);
  const freezeMissShot = rock(9, 'hong', 28, 0);
  const freezeMiss = run('freeze', [frozenOpp], [frozenOpp, freezeMissShot], freezeMissShot);
  check(freezeMiss.status === 'miss' && freezeMiss.tick === '✗' && freezeMiss.consequence.length > 0,
    `freeze miss ${freezeMiss.consequence}`);

  check(khoiCalledShotType({ kind: 'guard' }) === 'guard', 'khoi guard');
  check(khoiCalledShotType({ kind: 'freeze' }) === 'freeze', 'khoi freeze');
  check(khoiCalledShotType({ kind: 'takeout' }) === 'take-out', 'khoi takeout');
  check(khoiCalledShotType({ kind: 'hitroll' }) === 'hit-and-roll', 'khoi roll');
  check(khoiCalledShotType({ kind: 'draw' }) === 'draw', 'khoi draw');
}

// 4. Real content counts and a loadable puzzle.
{
  const counts = getRealContentCounts({
    puzzlesSolved: ['one'],
    cup: { match: 2, roundNames: TET_STAGES.map((stage) => stage.name) },
  });
  check(counts.puzzles === LAST_STONE_PUZZLES.length && counts.puzzles >= 24,
    `puzzles ${counts.puzzles}`);
  check(counts.skips === RIVAL_SKIPS.length && counts.skips === 8, `skips ${counts.skips}`);
  check(counts.halls === HALLS.length && counts.halls === 5, `halls ${counts.halls}`);
  check(counts.rinks === HALLS.length, 'rinks');
  check(counts.clubs === TOUR_STOPS.length, 'clubs');
  check(counts.modes === PLAY_MODES.length && counts.modes === 5, `modes ${counts.modes}`);
  check(counts.puzzlesSolved === 1, 'solved');
  check(counts.cupRound === 2, 'cup round');
  check(counts.cupTotalRounds === TET_STAGES.length, 'cup rounds');
  const strip = formatContentStrip({ puzzlesSolved: [] });
  check(strip === `${counts.skips} SKIPS · ${counts.halls} HALLS · ${LAST_STONE_PUZZLES.length} PUZZLES · TẾT CUP · 2P · DAILY`,
    strip);
  const ids = new Set();
  const layouts = new Set();
  let bachHammer = 0;
  for (let i = 0; i < LAST_STONE_PUZZLES.length; i++) {
    const puzzle = LAST_STONE_PUZZLES[i];
    ids.add(puzzle.id);
    check(!!puzzle.title && !!puzzle.hall && !!puzzle.rivalSkip && !!puzzle.callType, puzzle.id);
    check(typeof puzzle.goalDesc === 'string' && puzzle.goalDesc.length > 0, `${puzzle.id} goal`);
    check(Array.isArray(puzzle.stones) && puzzle.stones.length > 0, `${puzzle.id} stones`);
    check(Array.isArray(puzzle.goldSeams) && puzzle.goldSeams.length >= 2, `${puzzle.id} seams`);
    check(puzzle.hammer === 'hong' || puzzle.hammer === 'bach', `${puzzle.id} hammer`);
    if (puzzle.hammer === 'bach') bachHammer += 1;
    layouts.add(puzzle.stones.map((stone) => `${stone.team}:${stone.x}:${stone.y}`).join('|'));
  }
  check(ids.size === LAST_STONE_PUZZLES.length, 'puzzle ids collide');
  check(layouts.size === LAST_STONE_PUZZLES.length, 'puzzle layouts collide');
  check(bachHammer > 0, 'no bach hammer puzzle');
  const state = { seed: 1, end: 1, stones: [], lanes: [], puzzlesSolved: [] };
  startPuzzle(state, 3);
  const puzzle = LAST_STONE_PUZZLES[3];
  check(state.phase === 'aim', 'puzzle phase');
  check(state.stonesThrown === SHEET.rocksPerEnd - 1, 'puzzle is the last stone');
  check(state.thrower === state.human && state.hammer === puzzle.hammer, 'puzzle hammer thrower');
  check(state.calledShot && state.calledShot.callType === puzzle.callType && state.calledShot.status === 'active',
    'puzzle call');
  check(state.goldSeams !== puzzle.goldSeams, 'puzzle seams aliased');
  check(state.goldSeams[0].points[0].y === puzzle.goldSeams[0].points[0].y, 'puzzle seams dropped');
  state.calledShot.status = 'hit';
  notePuzzleResult(state);
  check(state.puzzlesSolved.indexOf(puzzle.id) >= 0, 'puzzle not recorded');
}

// 5. End measurement: sorted, distM is centre-to-button, cm is the edge gap.
{
  const stones = [
    { id: 'a', team: 'bach', x: SHEET.teeX + 0.2, y: 0.1, alive: true, r: 0.292 },
    { id: 'b', team: 'hong', x: SHEET.teeX - 0.45, y: -0.25, alive: true, r: 0.292 },
    { id: 'c', team: 'hong', x: SHEET.teeX + 0.8, y: 0.55, alive: true, r: 0.292 },
  ];
  const rows = measureHouseStones(stones);
  check(rows.length === 3, 'measure count');
  for (let i = 1; i < rows.length; i++) {
    check(rows[i].distM >= rows[i - 1].distM, 'measure sort');
  }
  for (let i = 0; i < rows.length; i++) {
    const dist = Math.hypot(rows[i].x - BUTTON.x, rows[i].y - BUTTON.y);
    check(rows[i].distM === dist, `distM ${rows[i].id}`);
    check(rows[i].cm === Math.round((dist - 0.292) * 100), `cm ${rows[i].id} ${rows[i].cm}`);
  }
}

// 6. Hammer: the scorer gives it up. A blank end keeps it.
{
  check(nextHammer('hong', { team: 'hong', points: 2, blank: false }) === 'bach', 'scorer keeps hammer');
  check(nextHammer('bach', { team: 'bach', points: 1, blank: false }) === 'hong', 'bach scorer keeps hammer');
  check(nextHammer('hong', { team: null, points: 0, blank: true }) === 'hong', 'blank gives hammer away');
  check(nextHammer('bach', { blank: true }) === 'bach', 'blank from bach');
  const scored = {
    end: 1, endScores: [], hammer: 'hong', stones: [], lanes: [],
    trails: [], particles: [], impacts: [],
  };
  advanceEndAndHammer(scored, { team: 'hong', points: 1, blank: false });
  check(scored.hammer === 'bach', `advance scored hammer ${scored.hammer}`);
  const blank = {
    end: 1, endScores: [], hammer: 'bach', stones: [], lanes: [],
    trails: [], particles: [], impacts: [],
  };
  advanceEndAndHammer(blank, { team: null, points: 0, blank: true });
  check(blank.hammer === 'bach', `advance blank hammer ${blank.hammer}`);
}

// 7. Hack camera sits behind the hack and looks toward the button.
// The oracle is the vector from the camera to the button, not the lookAt target.
{
  const cam = createHackCam(THREE, SHEET, { aspect: 1280 / 800, fov: 46 });
  const dir = new THREE.Vector3();
  cam.getWorldDirection(dir);
  const toButton = new THREE.Vector3(SHEET.teeX, 0, 0).sub(cam.position).normalize();
  const dot = dir.dot(toButton);
  check(cam.position.x < SHEET.hackX, `hack cam x ${cam.position.x} is not behind the hack`);
  check(Math.abs(cam.position.x - (SHEET.hackX - 2.6)) < 1e-6, 'hack cam x offset');
  check(Math.abs(cam.position.y - 1.85) < 1e-6, 'hack cam height');
  check(Math.abs(cam.position.z) < 1e-6, 'hack cam not on centre');
  check(Math.abs(cam.fov - 46) < 1e-6, `hack fov ${cam.fov}`);
  check(dir.x > 0.9, `hack look x ${dir.x.toFixed(3)}`);
  check(dot > 0.98, `hack faces button ${dot.toFixed(3)}`);
  const again = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
  applyHackCam(again, { cameraMode: 'hack' }, SHEET, { aspect: 1280 / 800, fov: 46 });
  check(Math.abs(again.position.x - cam.position.x) < 1e-6, 'applyHackCam drifted');
  const againDir = new THREE.Vector3();
  again.getWorldDirection(againDir);
  check(againDir.dot(dir) > 0.999, 'applyHackCam look drifted');
}

if (failures.length) {
  console.error(`fix8 selftest FAILED (${failures.length})`);
  for (let i = 0; i < failures.length; i++) console.error(`- ${failures[i]}`);
  process.exit(1);
}
console.log('fix8 selftest passed');
console.log(`puzzles ${LAST_STONE_PUZZLES.length} skips ${RIVAL_SKIPS.length} halls ${HALLS.length} modes ${PLAY_MODES.length}`);
