/** Node checks for the FIX7B stage-1 modules. DOM and WebGL are stubbed; the stone sim and planner are real. */

import * as THREE from '../game/vendor/three.module.min.js';
import { SHEET } from '../game/src/config.js';
import { predictShotTrajectory } from '../game/src/physics-sim.js';
import * as forecast from '../game/src/landing-forecast-monte-carlo.js';
import { createOverheadCam } from '../game/src/camera/overhead-cam.js';
import { createBrushFrostTrail } from '../game/src/render/brush-frost-trail.js';
import { applyTopDownStoneReadability } from '../game/src/render/stone-top-readability.js';
import { createClubScoreboard } from '../game/src/ui/club-scoreboard.js';
import { createWeightZoneMeter } from '../game/src/ui/weight-zone-meter.js';
import { createEndPlanRibbon } from '../game/src/ui/end-plan-ribbon.js';
import { measureRestVsForecast } from '../game/src/physics/rest-vs-forecast.js';
import { formatHammerEv, hammerExpectedValue } from '../game/src/rules/hammer-expected-value.js';
import { frostRibbonWidth } from '../game/src/render/brush-frost-trail.js';
import { readableStoneRadius } from '../game/src/render/stone-top-readability.js';
import { endPlanFromPlanner } from '../game/src/ai/end-plan-from-planner.js';
import * as khoi from '../game/src/khoi-ai-reads-your-habits.js';

const failures = [];

function check(cond, message) {
  if (!cond) failures.push(message);
}

function installDom() {
  const all = [];
  function createElement(tag) {
    const el = {
      tagName: String(tag).toUpperCase(),
      className: '',
      id: '',
      textContent: '',
      hidden: false,
      dataset: {},
      style: {},
      children: [],
      parentElement: null,
      attributes: {},
      appendChild(child) {
        if (child.parentElement && child.parentElement.removeChild) child.parentElement.removeChild(child);
        child.parentElement = el;
        el.children.push(child);
        return child;
      },
      removeChild(child) {
        const index = el.children.indexOf(child);
        if (index >= 0) el.children.splice(index, 1);
        child.parentElement = null;
        return child;
      },
      insertBefore(child, before) {
        if (child.parentElement && child.parentElement.removeChild) child.parentElement.removeChild(child);
        const index = before ? el.children.indexOf(before) : el.children.length;
        child.parentElement = el;
        el.children.splice(index < 0 ? el.children.length : index, 0, child);
        return child;
      },
      setAttribute(key, value) { el.attributes[key] = String(value); },
      getAttribute(key) { return el.attributes[key]; },
    };
    all.push(el);
    return el;
  }
  const head = createElement('head');
  const body = createElement('body');
  globalThis.document = {
    createElement,
    getElementById(id) {
      for (let i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
      return null;
    },
    head,
    body,
    documentElement: body,
  };
}

function walk(node, visit) {
  if (!node) return;
  visit(node);
  const kids = node.children || [];
  for (let i = 0; i < kids.length; i++) walk(kids[i], visit);
}

function lastStop(weight, aimY, spin) {
  const pts = predictShotTrajectory({
    x: SHEET.hackX, y: 0, aimY: aimY || 0, weight, spin: spin || 0, sweep: 0,
  });
  return pts[pts.length - 1];
}

installDom();

const cam = createOverheadCam(THREE, SHEET, { aspect: 1280 / 800, viewWidth: 1280, viewHeight: 800 });
const house = cam.measure();
check(house.pitchDeg >= 65 && house.pitchDeg <= 72, `frameHouse pitch ${house.pitchDeg}`);
check(house.ringEllipseRatio >= 0.9, `frameHouse ellipse ${house.ringEllipseRatio}`);
check(house.houseInside, 'frameHouse keeps the 12-ft ring inside the frame');
check(house.screenRightIsPlusX, 'sheet +X is screen right');
check(house.farSideIsUp, 'far side of the sheet is toward the top of the frame');
check(house.teeFrac.x >= 0.68 && house.teeFrac.x <= 0.72, `house tee x ${house.teeFrac.x}`);
check(house.ringOfAvailable >= 0.55 && house.ringOfAvailable <= 0.65, `ring of available ${house.ringOfAvailable}`);
check(house.hogFrac > 0.02 && house.hogFrac < house.teeFrac.x, `approach on the left ${house.hogFrac}`);
check(!house.secondSheetVisible, 'second sheet house is outside the house frame');

const hog = cam.frameSheetFromHog();
check(hog.pitchDeg >= 65 && hog.pitchDeg <= 72, `frameSheetFromHog pitch ${hog.pitchDeg}`);
check(hog.hogFrac < 0.2 && hog.backFrac > 0.8, `hog span ${hog.hogFrac}..${hog.backFrac}`);
check(hog.houseInside, 'hog frame keeps the house inside');
check(hog.ringEllipseRatio >= 0.9, `hog ellipse ${hog.ringEllipseRatio}`);
check(!hog.secondSheetVisible, 'second sheet is outside the hog frame');

const aim = cam.frameAim();
check(aim.pitchDeg >= 60 && aim.pitchDeg <= 70, `frameAim pitch ${aim.pitchDeg}`);
check(aim.hogFrac < 0.2 && aim.backFrac > 0.8, `aim span ${aim.hogFrac}..${aim.backFrac}`);
check(aim.houseInside, 'aim frame keeps the house inside');
check(aim.ringEllipseRatio >= 0.9, `aim ellipse ${aim.ringEllipseRatio}`);
check(aim.teeFrac.x >= 0.68 && aim.teeFrac.x <= 0.72, `aim tee x ${aim.teeFrac.x}`);

const cele = cam.frameCelebration();
check(cele.pitchDeg >= 65 && cele.pitchDeg <= 72, `frameCelebration pitch ${cele.pitchDeg}`);
check(cele.houseInside, 'celebration keeps the house inside');
check(cele.ringEllipseRatio >= 0.9, `celebration ellipse ${cele.ringEllipseRatio}`);
check(cele.bounds.z0 < -SHEET.halfWidth, `celebration far-side room z0 ${cele.bounds.z0}`);
check(!cele.secondSheetVisible, 'second sheet is outside the celebration frame');

const scene = new THREE.Scene();
const trail = createBrushFrostTrail(THREE, scene);
const width = frostRibbonWidth();
check(Math.abs(width - 0.29 * 1.15 * 0.6) < 1e-9, `frost width formula ${width}`);
check(Math.abs(trail.width - width) < 1e-6, `frost width ${trail.width} want ${width}`);
for (let i = 0; i < 12; i++) trail.record({ x: 30 + i * 0.2, y: 0.1 * i }, true);
for (let i = 0; i < 10; i++) trail.record({ x: 32 + i * 0.25, y: -0.4 }, false);
check(trail.sweptPoints().length >= 8, 'swept points recorded');
check(trail.unsweptPoints().length >= 6, 'unswept points recorded');
const frost = trail.group.getObjectByName('frost-ribbon');
check(!!frost, 'frost ribbon mesh exists');
const pos = frost.geometry.attributes.position.array;
const side = Math.hypot(pos[0] - pos[3], pos[1] - pos[4], pos[2] - pos[5]);
check(Math.abs(side - width) < 0.02, `frost cross-section ${side} want ${width}`);
check(trail.group.children.length > 2, 'unswept dashes are separate meshes');
trail.clear();
check(trail.sweptPoints().length === 0 && trail.group.children.length === 0, 'clear() drops the trail');

const stone = new THREE.Group();
applyTopDownStoneReadability(THREE, stone, 'hong');
applyTopDownStoneReadability(THREE, stone, 'bach');
const top = stone.getObjectByName('lacquer-top');
const handle = stone.getObjectByName('bright-handle');
const outline = stone.getObjectByName('outline-ring');
const shadows = [];
stone.getObjectByName('top-down-readability').traverse((obj) => {
  if (obj.name === 'contact-shadow') shadows.push(obj);
});
check(top && top.material.color.getHexString() === '1fa88b', `jade top ${top && top.material.color.getHexString()}`);
check(handle && handle.material.color.getHexString() === 'ffffff', 'handle is bright white');
check(outline && outline.material.color.getHexString() === '140c0a', 'outline is dark');
check(shadows.length === 3, `soft shadow layers ${shadows.length}`);
const redStone = new THREE.Group();
applyTopDownStoneReadability(THREE, redStone, 'hong');
const red = redStone.getObjectByName('lacquer-top').material.color.getHexString();
check(red === 'd7263d', `hong top ${red}`);
check(red !== top.material.color.getHexString(), 'red and jade tops differ');
top.geometry.computeBoundingSphere();
const topR = top.geometry.boundingSphere.radius;
check(Math.abs(topR - readableStoneRadius() * 0.9) < 1e-4, `top radius ${topR}`);
check(readableStoneRadius() <= (0.29 / 2) * 1.15 + 1e-9, 'stone radius stays within 1.15x true scale');

const board = createClubScoreboard(document.body);
const endNumbers = [];
walk(board.element, (el) => {
  if (el.dataset && el.dataset.endNumber) endNumbers.push(el.dataset.endNumber);
});
check(endNumbers.join(',') === '1,2,3,4,5,6,7,8', `end numbers ${endNumbers.join(',')}`);
const heightPx = Number.parseFloat(board.element.style.height);
check(heightPx <= 800 * 0.11, `scoreboard height ${heightPx}`);
board.update({
  end: 7,
  hammer: 'hong',
  lastStone: false,
  endScores: [
    { hong: 2, bach: 0 },
    { hong: 0, bach: 1 },
    { hong: 0, bach: 0, blank: true },
    { hong: 1, bach: 0 },
    { hong: 0, bach: 2 },
    { hong: 3, bach: 0 },
  ],
  totals: { hong: 6, bach: 3 },
  hammerExpected: 0.8,
});
check(board.element.dataset.end === '7', 'END 7');
check(board.element.dataset.hammer === 'hong', 'hammer team');
check(board.element.dataset.score === '6-3', `score ${board.element.dataset.score}`);
let hammerText = '';
let evText = '';
let hongCard = '';
walk(board.element, (el) => {
  if (el.className === 'hammer-word' && el.parentElement && !el.parentElement.hidden) hammerText = el.textContent;
  if (el.dataset && el.dataset.slot === 'hammer-ev' && el.textContent) evText = el.textContent;
  if (el.dataset && el.dataset.team === 'hong' && el.dataset.end === '1') hongCard = el.textContent;
});
check(hammerText === 'HAMMER', `hammer word ${hammerText}`);
check(evText === '+0.8 pts', `ev text ${evText}`);
check(formatHammerEv(1.661) === '+1.7 pts', formatHammerEv(1.661));
check(formatHammerEv(0.069) === '+0.1 pts', formatHammerEv(0.069));
check(hongCard === '2', `hung card ${hongCard}`);

const meter = createWeightZoneMeter(document.body, { predictShotTrajectory });
const zones = meter.zones;
check(zones.map((z) => z.label).join(',') === 'GUARD,DRAW,TAP,TAKEOUT,PEEL', `zones ${zones.map((z) => z.label)}`);
for (let i = 0; i < zones.length; i++) {
  check(zones[i].lo < zones[i].hi, `${zones[i].label} width ${zones[i].lo}..${zones[i].hi}`);
  if (i > 0) check(Math.abs(zones[i].lo - zones[i - 1].hi) < 1e-9, `${zones[i].label} continues from the previous zone`);
}
const front = SHEET.teeX - SHEET.houseR;
const atDraw = lastStop(zones[1].lo, 0, 0);
const early = lastStop(zones[0].lo, 0, 0);
const atTap = lastStop(zones[2].lo, 0, 0);
const atTake = lastStop(zones[3].lo, 0, 0);
check(early.x < front, `guard weight still short of the 12-ft (${early.x} vs ${front})`);
check(atDraw.x >= front - 0.05, `draw boundary reaches the 12-ft (${atDraw.x})`);
check(atTap.x >= SHEET.backX - 0.08, `tap boundary is just past the back line (${atTap.x})`);
check(atTake.x >= SHEET.backBoard - 0.08, `takeout boundary reaches the back board (${atTake.x})`);
meter.update({ weight: 0.39, aimY: -1.3, spin: 1 });
const aimed = predictShotTrajectory({ x: SHEET.hackX, y: 0, aimY: -1.3, weight: 0.39, spin: 1, sweep: 0 });
const aimedLast = aimed[aimed.length - 1];
const aimedCm = Math.round(Math.hypot(aimedLast.x - SHEET.teeX, aimedLast.y) * 100);
check(meter.stopCm === aimedCm, `meter stop ${meter.stopCm} vs sim ${aimedCm}`);
check(meter.labelText === `DRAW · stops ${aimedCm} cm from button`, meter.labelText);

const ribbon = createEndPlanRibbon(document.body);
ribbon.update({ steps: ['corner guard', 'come-around', 'draw for 2', 'extra'] });
check(ribbon.steps.length === 3, `ribbon steps ${ribbon.steps.length}`);
check(ribbon.element.textContent === 'PLAN: corner guard -> come-around -> draw for 2', ribbon.element.textContent);

const exact = measureRestVsForecast({ x: 36, y: 0.1 }, { x: 36, y: 0.13 });
check(exact.cm === 3 && exact.label === 'rest 3 cm from forecast', exact.label);
const diagonal = measureRestVsForecast({ mean: { x: 1, y: 2 } }, { x: 1.03, y: 2.04 });
const expectCm = Math.round(Math.hypot(0.03, 0.04) * 100);
check(diagonal.cm === expectCm, `diagonal cm ${diagonal.cm} want ${expectCm}`);

const planState = {
  seed: 1,
  end: 7,
  stonesThrown: 10,
  thrower: 'hong',
  hammer: 'hong',
  human: 'hong',
  personality: 'khoi',
  hallId: 'ha-noi',
  lanes: [],
  aimY: 0,
  weight: 0.39,
  spin: 1,
  phase: 'aim',
  stones: [
    { id: 1, team: 'bach', x: SHEET.teeX + 0.4, y: 0.35, alive: true, moving: false, r: SHEET.stoneR },
    { id: 2, team: 'bach', x: SHEET.teeX - 0.2, y: -0.55, alive: true, moving: false, r: SHEET.stoneR },
    { id: 3, team: 'hong', x: SHEET.teeX + 0.7, y: -0.4, alive: true, moving: false, r: SHEET.stoneR },
    { id: 4, team: 'bach', x: SHEET.hogX + 1.2, y: 0.4, alive: true, moving: false, r: SHEET.stoneR },
  ],
};
const plans = forecast.simulatePlanOutcomes(planState);
let weightSum = 0;
let acc = 0;
for (let i = 0; i < plans.length; i++) {
  const weight = Number(plans[i].winPct);
  if (weight > 0) {
    acc += weight * Number(plans[i].lying || 0);
    weightSum += weight;
  }
}
const manual = weightSum > 0 ? acc / weightSum : 0;
const ev = hammerExpectedValue(planState, forecast);
check(Number.isFinite(ev), `hammer EV ${ev}`);
check(Math.abs(ev - manual) < 1e-9, `EV ${ev} vs planner blend ${manual}`);

const plan = endPlanFromPlanner(planState, khoi);
check(Array.isArray(plan.steps) && plan.steps.length >= 1 && plan.steps.length <= 3, `plan steps ${plan.steps && plan.steps.length}`);
check(plan.text.startsWith('PLAN:'), plan.text);
check(plan.shots && plan.shots.draw && Number.isFinite(plan.shots.draw.score), 'draw evaluation came from Khói');
ribbon.update(plan);
check(ribbon.steps.length === plan.steps.length, 'ribbon follows the planner sequence');

if (failures.length) {
  console.error(`fix7b selftest FAILED (${failures.length})`);
  for (let i = 0; i < failures.length; i++) console.error(`- ${failures[i]}`);
  process.exit(1);
}
console.log('fix7b selftest passed');
console.log(`house pitch ${house.pitchDeg.toFixed(2)} ellipse ${house.ringEllipseRatio.toFixed(3)}`);
console.log(`hog pitch ${hog.pitchDeg.toFixed(2)} celebration pitch ${cele.pitchDeg.toFixed(2)}`);
console.log(`zones ${zones.map((z) => `${z.label} ${z.lo.toFixed(3)}`).join(' | ')}`);
console.log(`meter ${meter.labelText}`);
console.log(`hammer EV ${ev.toFixed(3)}`);
console.log(`plan ${plan.text}`);
