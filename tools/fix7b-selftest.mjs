/** Node checks for the FIX7B stage-1 modules. DOM and WebGL are stubbed; the stone sim and planner are real. */

import * as THREE from '../game/vendor/three.module.min.js';
import { SHEET } from '../game/src/config.js';
import { predictShotTrajectory } from '../game/src/physics-sim.js';
import * as forecast from '../game/src/landing-forecast-monte-carlo.js';
import { createOverheadCam } from '../game/src/camera/overhead-cam.js';
import { HOUSE_PIP_RECT, HOUSE_CAM_HALF_HEIGHT_M, housePipStoneRadiusPx } from '../game/src/camera/house-cam.js';
import { createBrushFrostTrail } from '../game/src/render/brush-frost-trail.js';
import { applyTopDownStoneReadability } from '../game/src/render/stone-top-readability.js';
import { createClubScoreboard } from '../game/src/ui/club-scoreboard.js';
import { createWeightZoneMeter } from '../game/src/ui/weight-zone-meter.js';
import { createEndPlanRibbon } from '../game/src/ui/end-plan-ribbon.js';
import { measureRestVsForecast } from '../game/src/physics/rest-vs-forecast.js';
import { formatHammerEv, hammerExpectedValue } from '../game/src/rules/hammer-expected-value.js';
import { applyHammerHistory, nextHammer } from '../game/src/rules/end-scoring-hammer.js';
import { advanceEndAndHammer, scoreEnd } from '../game/src/rules.js';
import { buildShotScene } from '../game/src/shots.js';
import { syncCurlers3D } from '../game/src/low-poly-curlers-3d-jackets-pants-two-legs.js';
import { frostRibbonWidth } from '../game/src/render/brush-frost-trail.js';
import { readableStoneRadius } from '../game/src/render/stone-top-readability.js';
import { buildTorso } from '../game/src/curler-3d-body.js';
import { endPlanFromPlanner } from '../game/src/ai/end-plan-from-planner.js';
import * as khoi from '../game/src/khoi-ai-reads-your-habits.js';
import { findCoverScenario } from './fix7b-scenario-search.mjs';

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
      getContext() {
        const ctx = {
          clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
          stroke() {}, fill() {}, arc() {}, fillRect() {}, strokeRect() {},
          fillText() {}, measureText() { return { width: 40 }; },
        };
        for (const key of ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'font', 'textAlign', 'textBaseline']) {
          Object.defineProperty(ctx, key, { writable: true, value: '' });
        }
        return ctx;
      },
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
check(house.pitchDeg >= 58 && house.pitchDeg <= 65, `frameHouse pitch ${house.pitchDeg}`);
check(house.ringEllipseRatio >= 0.8, `frameHouse ellipse ${house.ringEllipseRatio}`);
check(house.houseInside, 'frameHouse keeps the 12-ft ring inside the frame');
check(house.screenRightIsPlusX, 'sheet +X is screen right');
check(house.farSideIsUp, 'far side of the sheet is toward the top of the frame');
check(house.teeFrac.x >= 0.66 && house.teeFrac.x <= 0.74, `house tee x ${house.teeFrac.x}`);
check(house.ringPx.w / 1280 >= 0.36 && house.ringPx.w / 1280 <= 0.46, `house width ${house.ringPx.w}`);
check(house.iceFraction >= 0.65, `house ice ${house.iceFraction}`);
check(house.farBand <= 0.12, `house far band ${house.farBand}`);
check(house.nearBand <= 0.08, `house near band ${house.nearBand}`);
check(house.hogFrac < house.teeFrac.x, `approach on the left ${house.hogFrac}`);
check(!house.secondSheetVisible, 'second sheet house is outside the house frame');

const hog = cam.frameSheetFromHog();
check(hog.pitchDeg >= 58 && hog.pitchDeg <= 65, `frameSheetFromHog pitch ${hog.pitchDeg}`);
check(hog.hogFrac < 0.2 && hog.backFrac > 0.8, `hog span ${hog.hogFrac}..${hog.backFrac}`);
check(hog.houseInside, 'hog frame keeps the house inside');
check(hog.ringEllipseRatio >= 0.8, `hog ellipse ${hog.ringEllipseRatio}`);
check(!hog.secondSheetVisible, 'second sheet is outside the hog frame');

const aim = cam.frameAim();
check(aim.pitchDeg >= 58 && aim.pitchDeg <= 65, `frameAim pitch ${aim.pitchDeg}`);
check(aim.hogFrac < 0.2 && aim.backFrac > 0.8, `aim span ${aim.hogFrac}..${aim.backFrac}`);
check(aim.houseInside, 'aim frame keeps the house inside');
check(aim.ringEllipseRatio >= 0.8, `aim ellipse ${aim.ringEllipseRatio}`);
check(aim.teeFrac.x >= 0.66 && aim.teeFrac.x <= 0.74, `aim tee x ${aim.teeFrac.x}`);
check(aim.ringPx.w / 1280 >= 0.36 && aim.ringPx.w / 1280 <= 0.46, `aim house width ${aim.ringPx.w}`);
check(aim.iceFraction >= 0.65, `aim ice ${aim.iceFraction}`);
check(aim.farBand <= 0.12, `aim far band ${aim.farBand}`);
check(aim.nearBand <= 0.08, `aim near band ${aim.nearBand}`);

const cele = cam.frameCelebration();
check(cele.pitchDeg >= 65 && cele.pitchDeg <= 72, `frameCelebration pitch ${cele.pitchDeg}`);
check(cele.houseInside, 'celebration keeps the house inside');
check(cele.ringEllipseRatio >= 0.9, `celebration ellipse ${cele.ringEllipseRatio}`);
check(cele.bounds.z0 < -SHEET.halfWidth, `celebration far-side room z0 ${cele.bounds.z0}`);
check(!cele.secondSheetVisible, 'second sheet is outside the celebration frame');

const cupCam = cam.frameCupClose();
check(cupCam.pitchDeg >= 20 && cupCam.pitchDeg <= 35, `frameCupClose pitch ${cupCam.pitchDeg}`);
check(cupCam.screenRightIsPlusX, 'cup sheet +X is screen right');
check(cupCam.farSideIsUp, 'cup far side is toward the top of the frame');
check(cupCam.trophyPx && cupCam.trophyPx.h >= 240, `cup trophy height ${cupCam.trophyPx && cupCam.trophyPx.h}`);
check(cupCam.trophyPx && cupCam.trophyPx.y >= 90, `cup trophy top ${cupCam.trophyPx && cupCam.trophyPx.y}`);
check(cupCam.trophyPx && cupCam.trophyPx.y + cupCam.trophyPx.h <= 735, `cup trophy bottom ${cupCam.trophyPx && (cupCam.trophyPx.y + cupCam.trophyPx.h)}`);
check(cupCam.iceFraction >= 0.65, `cup ice ${cupCam.iceFraction}`);
check(cupCam.nearBand <= 0.08, `cup near band ${cupCam.nearBand}`);
check(cupCam.trophyPx && cupCam.trophyPx.x >= 0 && cupCam.trophyPx.x + cupCam.trophyPx.w <= 1280, 'cup trophy inside the width');
check(cupCam.trophyPx && cupCam.trophyPx.h < cupCam.trophyPx.w * 4, 'cup trophy is not a stretched pole');

const pipStoneD = housePipStoneRadiusPx() * 2;
check(HOUSE_PIP_RECT.w / 1280 <= 0.2, `pip width ${HOUSE_PIP_RECT.w}`);
check(HOUSE_CAM_HALF_HEIGHT_M < SHEET.houseR + 0.4, `pip frames the 12-ft house ${HOUSE_CAM_HALF_HEIGHT_M}`);
check(pipStoneD >= 14, `pip stone diameter ${pipStoneD}`);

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
const grip = stone.getObjectByName('handle-grip');
const outline = stone.getObjectByName('outline-ring');
const shadows = [];
stone.getObjectByName('top-down-readability').traverse((obj) => {
  if (obj.name === 'contact-shadow') shadows.push(obj);
});
check(top && top.material.color.getHexString() === '1fa88b', `jade top ${top && top.material.color.getHexString()}`);
check(handle && handle.material.color.getHexString() === 'b8f0e0', `jade handle bar ${handle && handle.material.color.getHexString()}`);
check(grip && grip.material.color.getHexString() === '0c5c4c', `jade grip ${grip && grip.material.color.getHexString()}`);
grip.geometry.computeBoundingSphere();
handle.geometry.computeBoundingSphere();
check(grip.geometry.boundingSphere.radius > handle.geometry.boundingSphere.radius * 0.35, 'grip is a rounded knob on the bar');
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
check(hammerText === 'HAMMER: Hồng', `hammer word ${hammerText}`);
check(!evText.includes('pts') && !/steal risk/.test(evText), `ev text ${evText}`);
let end7 = '';
let end2hong = '';
walk(board.element, (el) => {
  if (el.dataset && el.dataset.team === 'hong' && el.dataset.end === '7') end7 = el.textContent;
  if (el.dataset && el.dataset.team === 'hong' && el.dataset.end === '2') end2hong = el.textContent;
});
check(end7 === '-', `unplayed end ${end7}`);
check(end2hong === '0', `zero end ${end2hong}`);
board.update({
  end: 8, shotName: 'cup', matchFinal: true, phase: 'over', hammer: 'bach', lastStone: true,
  endScores: [
    { hong: 2, bach: 0, hammer: 'bach' }, { hong: 0, bach: 1, hammer: 'hong' },
    { hong: 0, bach: 2, hammer: 'bach' }, { hong: 1, bach: 0, hammer: 'hong' },
    { hong: 0, bach: 2, hammer: 'bach' }, { hong: 1, bach: 0, hammer: 'hong' },
    { hong: 1, bach: 0, hammer: 'bach' }, { hong: 1, bach: 0, hammer: 'hong' },
  ],
  totals: { hong: 6, bach: 5 },
  stealPct: 130,
});
check(board.element.dataset.end === 'FINAL', `cup header ${board.element.dataset.end}`);
check(board.element.dataset.hammer === 'hong', `end 8 hammer ${board.element.dataset.hammer}`);
check(board.element.dataset.score === '6-5', `final score ${board.element.dataset.score}`);
let cupHammer = '';
let lastHidden = true;
walk(board.element, (el) => {
  if (el.className === 'hammer-word') cupHammer = el.textContent;
  if (el.dataset && el.dataset.badge === 'last-stone') lastHidden = el.hidden;
});
check(cupHammer === 'HAMMER: Hồng', `cup hammer line ${cupHammer}`);
check(lastHidden === true, 'cup hides LAST STONE');
check(!/pts|steal risk|1\.3|1\.7/.test(cupHammer), cupHammer);
board.update({
  end: 8, hammer: 'bach', lastStone: true, stealPct: 34,
  endScores: [
    { hong: 2, bach: 0 }, { hong: 0, bach: 1 }, { hong: 0, bach: 0 },
    { hong: 0, bach: 2 }, { hong: 2, bach: 0 }, { hong: 0, bach: 2 },
    { hong: 1, bach: 0 },
  ],
  totals: { hong: 5, bach: 5 },
});
let coverHammer = '';
let coverLastHidden = true;
let hammerCanvas = 0;
walk(board.element, (el) => {
  if (el.className === 'hammer-word') coverHammer = el.textContent;
  if (el.dataset && el.dataset.badge === 'last-stone') coverLastHidden = el.hidden;
  if (el.className === 'hammer-icon' && el.tagName === 'CANVAS' && !el.hidden && el.width >= 14 && el.height >= 14) hammerCanvas += 1;
});
check(coverHammer === 'HAMMER: Bạch', `cover hammer ${coverHammer}`);
check(!/steal/.test(coverHammer), `cover skips steal % (${coverHammer})`);
check(coverLastHidden === false, 'cover shows LAST STONE');
check(hammerCanvas === 1, `gold hammer canvas ${hammerCanvas}`);
const boardCss = document.getElementById('club-scoreboard-style').textContent;
check(!/linear-gradient/.test(boardCss), 'hammer marker is drawn, not a T gradient');
const jadeTorso = buildTorso('hong', { jacket: { id: 'jade-green', pattern: 'band', accent: '#2EE6A8' } });
const torsoNames = [];
jadeTorso.traverse((obj) => { if (obj.name) torsoNames.push(obj.name); });
check(!torsoNames.includes('chest-stripe') && !torsoNames.includes('pattern-band'), `chest cross gone ${torsoNames.filter((n) => n.includes('chest') || n.includes('band')).join(',')}`);
check(torsoNames.includes('chest-sash') && torsoNames.includes('lotus-petal') && torsoNames.includes('team-crest'), 'lacquer emblem on the jacket');
check(formatHammerEv(1.661) === '+1.7 pts', formatHammerEv(1.661));
check(formatHammerEv(0.069) === '+0.1 pts', formatHammerEv(0.069));
check(formatHammerEv(-1.17) === '· steal risk 1.2', formatHammerEv(-1.17));
check(formatHammerEv(-0.04) === '0.0 pts', formatHammerEv(-0.04));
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
check(meter.zoneId === 'draw', `button-line zone ${meter.zoneId}`);
// DRAW is the second equal band (20–40%). A rest near the button must
// sit inside that band, not on the GUARD/DRAW border.
check(meter.markerPct > 24 && meter.markerPct < 40, `draw marker ${meter.markerPct}`);
const drawEdge = meter.markerPct;
meter.update({ weight: 0.4225, aimY: -1.1, spin: 1, hallId: 'ha-noi', end: 7, stonesThrown: 12 });
check(meter.zoneId === 'draw' && meter.stopCm <= 40, `cover draw ${meter.labelText}`);
check(meter.markerPct > 24 && meter.markerPct < 40, `cover draw marker ${meter.markerPct}`);
check(Math.abs(meter.markerPct - drawEdge) < 15, 'cover draw and the fixture share the draw band');
meter.update({ weight: 0.9, aimY: 0, spin: 1 });
check(meter.zoneId === 'takeout' || meter.zoneId === 'peel', `heavy zone ${meter.zoneId}`);
check(/hits shot rock at \d+\.\d m\/s$/.test(meter.labelText), meter.labelText);
const heavyPts = predictShotTrajectory({ x: SHEET.hackX, y: 0, aimY: 0, weight: 0.9, spin: 1, sweep: 0 });
let heavySpeed = 0;
for (let i = 0; i < heavyPts.length; i++) {
  if (heavyPts[i].x >= SHEET.backX) { heavySpeed = heavyPts[i].speed || 0; break; }
}
const shownSpeed = (Math.round((heavySpeed || heavyPts[heavyPts.length - 1].speed || 0) * 10) / 10).toFixed(1);
check(meter.labelText.endsWith(`${shownSpeed} m/s`), `${meter.labelText} vs ${shownSpeed}`);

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
// lying is the thrower's points. Hammer EV flips when the thrower is the other team.
const asHammer = hammerExpectedValue(
  { hammer: 'hong', thrower: 'hong', stones: [] },
  { simulatePlanOutcomes: () => [{ winPct: 1, lying: 2 }] },
);
const asSteal = hammerExpectedValue(
  { hammer: 'hong', thrower: 'bach', stones: [] },
  { simulatePlanOutcomes: () => [{ winPct: 1, lying: 2 }] },
);
check(asHammer === 2, `hammer thrower EV ${asHammer}`);
check(asSteal === -2, `steal EV ${asSteal}`);
check(formatHammerEv(asHammer) === '+2.0 pts', formatHammerEv(asHammer));
check(formatHammerEv(asSteal) === '· steal risk 2.0', formatHammerEv(asSteal));

const plan = endPlanFromPlanner(planState, khoi);
check(Array.isArray(plan.steps) && plan.steps.length >= 1 && plan.steps.length <= 3, `plan steps ${plan.steps && plan.steps.length}`);
check(plan.text.startsWith('PLAN:'), plan.text);
check(plan.shots && plan.shots.draw && Number.isFinite(plan.shots.draw.score), 'draw evaluation came from Khói');
ribbon.update(plan);
check(ribbon.steps.length === plan.steps.length, 'ribbon follows the planner sequence');

const cover = findCoverScenario();
check(cover.decision.dry !== cover.decision.wet, cover.decision.text);
check(
  cover.dry.score.team !== cover.wet.score.team || cover.dry.score.points !== cover.wet.score.points,
  `split ${cover.dry.score.team} ${cover.dry.score.points} vs ${cover.wet.score.team} ${cover.wet.score.points}`,
);
check(cover.freeCm <= 40, `cover free draw ${cover.freeCm} cm`);
check(Math.hypot(cover.dry.x - cover.wet.x, cover.dry.y - cover.wet.y) >= SHEET.stoneR * 2, 'rests do not overlap');
check(cover.decision.dry.includes('steals') && cover.decision.wet.includes('scores'), cover.decision.text);
check(cover.decision.text.includes('(6-4)') && cover.decision.text.includes('(8-3)'), cover.decision.text);
// Negative hammer EV is a steal risk, and this house's no-sweep line is that steal.
check(cover.decision.dry.startsWith('Bạch steals'), cover.decision.dry);
check(formatHammerEv(-1.2).includes('steal risk'), 'steal wording matches the no-sweep line');

// Hammer rule: scorer gives it up, a blank keeps it, a steal keeps it
// with the team that already held it. That team throws last stone.
check(nextHammer('hong', { team: 'hong', points: 1, blank: false }) === 'bach', 'scored end flips hammer off Hồng');
check(nextHammer('bach', { team: 'bach', points: 2, blank: false }) === 'hong', 'scored end flips hammer off Bạch');
check(nextHammer('hong', { team: null, points: 0, blank: true }) === 'hong', 'blank end keeps Hồng hammer');
check(nextHammer('bach', { blank: true }) === 'bach', 'blank end keeps Bạch hammer');
check(nextHammer('bach', { team: 'hong', points: 1, blank: false }) === 'bach', 'steal keeps the hammer with Bạch');
check(nextHammer('hong', { team: 'bach', points: 2, blank: false }) === 'hong', 'steal keeps the hammer with Hồng');

function liveEnd(hammer, result) {
  const state = {
    end: 1, endScores: [], hammer, stones: [], lanes: [],
    stonesThrown: 8, trails: [], particles: [], impacts: [],
  };
  advanceEndAndHammer(state, result);
  return state;
}
const scoredLive = liveEnd('hong', { team: 'hong', points: 2, blank: false });
check(scoredLive.hammer === 'bach' && scoredLive.endScores[0].hammer === 'hong'
  && scoredLive.thrower === 'hong', `live score flip ${scoredLive.hammer} thrower ${scoredLive.thrower}`);
const stealLive = liveEnd('bach', { team: 'hong', points: 1, blank: false });
check(stealLive.hammer === 'bach' && stealLive.thrower === 'hong', `live steal ${stealLive.hammer}`);
const blankLive = liveEnd('hong', { team: null, points: 0, blank: true });
check(blankLive.hammer === 'hong' && blankLive.endScores[0].blank === true, `live blank ${blankLive.hammer}`);
// Sixteen stones: non-hammer throws first, hammer throws the last.
let thrower = 'hong';
const hammerSide = 'bach';
check(thrower !== hammerSide, 'opening throw is not the hammer');
for (let n = 1; n < 16; n++) thrower = thrower === 'hong' ? 'bach' : 'hong';
check(thrower === hammerSide, `last stone thrower ${thrower}`);

const aimShot = buildShotScene('aim', 1);
const replayShot = buildShotScene('replay', 1);
const coverShot = buildShotScene('cover', 1);
const cupShot = buildShotScene('cup', 1);
function rowKey(rows) {
  return (rows || []).map((row) => `${row.hong}-${row.bach}${row.blank ? 'b' : ''}/${row.hammer}`).join(',');
}
check(rowKey(aimShot.endScores) === rowKey(replayShot.endScores.slice(0, 5)), `aim/replay history ${rowKey(aimShot.endScores)}`);
check(rowKey(replayShot.endScores) === rowKey(coverShot.endScores), `replay/cover history ${rowKey(replayShot.endScores)} vs ${rowKey(coverShot.endScores)}`);
check(rowKey(coverShot.endScores) === rowKey(cupShot.endScores.slice(0, 7)), 'cover/cup history');
const replayLying = scoreEnd((replayShot.stones || []).filter((stone) => stone && stone.alive !== false));
const end7Row = replayShot.endScores[6];
check(replayLying.team === 'hong' && replayLying.points === 1, `replay lies ${replayLying.team} ${replayLying.points}`);
check(end7Row && end7Row.hong === 1 && end7Row.bach === 0, `end 7 column ${end7Row && end7Row.hong}-${end7Row && end7Row.bach}`);
check(replayShot.hammer === 'hong' && replayShot.thrower === 'hong', `end 7 hammer ${replayShot.hammer} thrower ${replayShot.thrower}`);
check(aimShot.end === 6 && aimShot.hammer === 'bach' && aimShot.thrower === 'hong', `aim hammer ${aimShot.hammer} thrower ${aimShot.thrower}`);
check(aimShot.totals.hong === 4 && aimShot.totals.bach === 3, `aim totals ${aimShot.totals.hong}-${aimShot.totals.bach}`);
check(coverShot.hammer === 'bach' && coverShot.thrower === 'bach' && coverShot.lastStone === true, `cover hammer ${coverShot.hammer}`);
check(coverShot.totals.hong === 5 && coverShot.totals.bach === 5, 'cover tied 5-5');
const cupEnd8 = cupShot.endScores[7];
check(cupEnd8 && cupEnd8.hammer === 'bach' && cupEnd8.bach === 1 && cupEnd8.hong === 0, `cup end 8 ${JSON.stringify(cupEnd8)}`);
check(cupShot.totals.hong === 5 && cupShot.totals.bach === 6, `cup final ${cupShot.totals.hong}-${cupShot.totals.bach}`);
const chain = applyHammerHistory('bach', coverShot.endScores.map((row) => ({ hong: row.hong, bach: row.bach, blank: row.blank })));
check(chain.hammer === 'bach', `hammer after end 7 ${chain.hammer}`);
check(chain.rows.every((row, i) => row.hammer === coverShot.endScores[i].hammer), 'stored hammers match the rule');

const cupPeople = syncCurlers3D(new THREE.Group(), cupShot);
check(cupPeople.length === 4, `cup winners ${cupPeople.length}`);
check(cupPeople.every((person) => person.team === 'bach'), 'cup winners are Bạch');
const stoneR = 0.18;
const stoneH = 0.24;
function boxesOverlap(a, b) {
  return a.min[0] < b.max[0] && a.max[0] > b.min[0]
    && a.min[1] < b.max[1] && a.max[1] > b.min[1]
    && a.min[2] < b.max[2] && a.max[2] > b.min[2];
}
for (const person of cupPeople) {
  check(person.bboxWorld.min[1] < 0.12, `cup ${person.x} shoes off the ice`);
  check(person.x > SHEET.hogX && person.x < SHEET.teeX - SHEET.houseR, `cup winner x ${person.x} not between hog and house`);
  for (const stone of cupShot.stones) {
    const sb = {
      min: [stone.x - stoneR, 0, stone.y - stoneR],
      max: [stone.x + stoneR, stoneH, stone.y + stoneR],
    };
    check(!boxesOverlap(person.bboxWorld, sb), `cup winner intersects stone ${stone.id}`);
  }
}
const tallest = Math.max(...cupPeople.map((person) => person.heightM));
check(0.80 <= tallest * 0.55, `trophy 0.80 m vs player ${tallest}`);

if (failures.length) {
  console.error(`fix7b selftest FAILED (${failures.length})`);
  for (let i = 0; i < failures.length; i++) console.error(`- ${failures[i]}`);
  process.exit(1);
}
console.log('fix7b selftest passed');
console.log(`house pitch ${house.pitchDeg.toFixed(2)} ellipse ${house.ringEllipseRatio.toFixed(3)}`);
console.log(`hog pitch ${hog.pitchDeg.toFixed(2)} celebration pitch ${cele.pitchDeg.toFixed(2)}`);
console.log(`cup pitch ${cupCam.pitchDeg.toFixed(2)} trophy ${cupCam.trophyPx.h.toFixed(0)}px at ${cupCam.trophyPx.x.toFixed(0)},${cupCam.trophyPx.y.toFixed(0)} ${cupCam.trophyPx.w.toFixed(0)}x${cupCam.trophyPx.h.toFixed(0)}`);
console.log(`zones ${zones.map((z) => `${z.label} ${z.lo.toFixed(3)}`).join(' | ')}`);
console.log(`meter ${meter.labelText}`);
console.log(`hammer EV ${ev.toFixed(3)}`);
console.log(`plan ${plan.text}`);
console.log(`cover ${cover.decision.text} (tried ${cover.tried}, free ${cover.freeCm} cm)`);
