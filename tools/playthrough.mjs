/** Headless match: vs AI through the final summary, then one local end. Not part of the dossier. */

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { assertShotScenes } from './shots-check.mjs';
import { TRIALS, evaluateTrial } from '../game/src/data-trials.js';
import { findLacquerKnots, pathRidesKnot } from '../game/src/lacquer-lanes-remember-every-path.js';
import { RIVAL_SKIPS } from '../game/src/data-skips.js';
import { chooseAiShot, evaluateSignatureShot, selectAiPersonality } from '../game/src/khoi-ai-reads-your-habits.js';
import { TOUR_ROUTE, tourSummary } from '../game/src/vietnam-tour.js';
import { celebrationFrame, createLacquerCup, playDrumHit, recordMatchResult } from '../game/src/tet-cup.js';
import { buildShotScene } from '../game/src/shots.js';
import { mulberry32 } from '../game/src/random.js';

assertShotScenes();
assertTrial8KnotRide();
assertTourTetSignatures();

/**
 * F5: Trial 8 Gold-Jade Knot Ride must require the stone path to actually
 * pass through the knot zone. Riding it scores by finish (1 ride, 2 ride +
 * in house, 3 ride + within 30 cm of the button); missing it scores 0 stars
 * even with the stone sitting on the button.
 */
function assertTrial8KnotRide() {
  const trial = TRIALS.find((entry) => entry.n === 8);
  if (!trial || trial.id !== 'gold-jade-knot-ride') throw new Error('trial 8 missing');
  const knots = findLacquerKnots(trial.lanes || []);
  if (!knots.length) throw new Error('trial 8 seeded lanes braid no knot');
  const knot = knots[0];
  const onButton = [...trial.stones, { id: 99, team: 'hong', x: 36.02, y: 0, alive: true }];
  const inHouse = [...trial.stones, { id: 99, team: 'hong', x: 35.0, y: 1.2, alive: true }];
  const outside = [...trial.stones, { id: 99, team: 'hong', x: 33.0, y: 0, alive: true }];
  const ridePath = [{ x: 29.62, y: knot.y }, { x: knot.x, y: knot.y }, { x: 36.02, y: 0 }];
  const missPath = [
    { x: 29.62, y: knot.y + 1.3 },
    { x: knot.x, y: knot.y + 1.3 },
    { x: 36.02, y: 0 },
  ];
  if (!pathRidesKnot(ridePath, trial.lanes)) throw new Error('trial 8 ride path does not hit the knot zone');
  if (pathRidesKnot(missPath, trial.lanes)) throw new Error('trial 8 miss path wrongly hits the knot zone');
  const cases = [
    ['ride + button = 3 stars', evaluateTrial(trial, trial.stones, onButton, { path: ridePath }), 3],
    ['ride + in house = 2 stars', evaluateTrial(trial, trial.stones, inHouse, { path: ridePath }), 2],
    ['ride only = 1 star', evaluateTrial(trial, trial.stones, outside, { path: ridePath }), 1],
    ['miss knot, on button = 0 stars', evaluateTrial(trial, trial.stones, onButton, { path: missPath }), 0],
    ['no path, on button = 0 stars', evaluateTrial(trial, trial.stones, onButton), 0],
  ];
  for (const [label, result, stars] of cases) {
    if (result.stars !== stars) {
      throw new Error(`trial 8 ${label}: got ${result.stars} stars (${result.summary})`);
    }
  }
  if (!cases[0][1].rodeKnot || cases[3][1].rodeKnot) throw new Error('trial 8 rodeKnot flag wrong');
  console.log('TRIAL8_KNOT_OK', JSON.stringify({
    knot: { x: Number(knot.x.toFixed(2)), y: Number(knot.y.toFixed(2)) },
    stars: cases.map((entry) => entry[1].stars),
  }));
}


/**
 * v7-M3: tour route order, Tết Cup 5-stage bracket completing with
 * all 9 lì xì unlocks, every skip's signature shot evaluating
 * deterministically, celebration particles deterministic, drum synth
 * present (silent headless). 
 */
function assertTourTetSignatures() {
  const wantRoute = ['Cửu Long', 'Hà Nội', 'Đà Lạt', 'Huế', 'Hội An'];
  if (JSON.stringify(TOUR_ROUTE) !== JSON.stringify(wantRoute)) {
    throw new Error(`tour route ${TOUR_ROUTE.join('>')} != ${wantRoute.join('>')}`);
  }
  const cup = createLacquerCup(1);
  let freshTotal = 0;
  for (let stage = 0; stage < 5; stage++) {
    freshTotal += recordMatchResult(cup, { winner: 'hong', hong: 6, bach: 4 }).length;
  }
  if (!cup.complete || cup.champion !== 'hong' || cup.results.length !== 5) {
    throw new Error(`tet cup did not complete: ${JSON.stringify({ complete: cup.complete, champion: cup.champion, results: cup.results.length })}`);
  }
  if (cup.unlocks.length !== 9 || freshTotal !== 9) {
    throw new Error(`li xi unlocks ${cup.unlocks.length} fresh ${freshTotal}, want 9/9`);
  }
  const scene = buildShotScene('cup', 1);
  const sum = tourSummary(scene);
  if (sum.starsTotal !== 14 || sum.unlocks !== 9 || sum.feats !== 12) {
    throw new Error(`tour summary ${JSON.stringify(sum)}`);
  }
  // Signature shots: a mid-end state with stones to freeze/raise/tick.
  const base = buildShotScene('aim', 1);
  const signatures = [];
  for (const skip of RIVAL_SKIPS) {
    const state = {
      ...base, personality: skip.id, thrower: 'bach', stonesThrown: 8,
      stones: [
        { id: 1, team: 'hong', x: 36.1, y: 0.2, vx: 0, vy: 0, alive: true, moving: false, r: 0.292 },
        { id: 2, team: 'hong', x: 35.4, y: -0.7, vx: 0, vy: 0, alive: true, moving: false, r: 0.292 },
        { id: 3, team: 'hong', x: 32.4, y: 0.5, vx: 0, vy: 0, alive: true, moving: false, r: 0.292 },
        { id: 4, team: 'bach', x: 32.8, y: -0.4, vx: 0, vy: 0, alive: true, moving: false, r: 0.292 },
      ],
    };
    const profile = selectAiPersonality(skip.id);
    const first = evaluateSignatureShot(state, profile);
    const second = evaluateSignatureShot(state, profile);
    if (!first || JSON.stringify(first) !== JSON.stringify(second)) {
      throw new Error(`signature ${skip.id} not deterministic: ${JSON.stringify(first)}`);
    }
    if (first.signature !== skip.signature.name || first.kind !== skip.signature.kind) {
      throw new Error(`signature ${skip.id} wired wrong: ${first.signature}/${first.kind}`);
    }
    const shot = chooseAiShot(state, mulberry32(7));
    if (!shot || !Number.isFinite(shot.aimY) || !Number.isFinite(shot.weight)) {
      throw new Error(`chooseAiShot ${skip.id} invalid`);
    }
    signatures.push(`${skip.name}:${first.kind}@${first.weight.toFixed(2)}`);
  }
  const frameA = celebrationFrame(1, 26, 844, 196);
  const frameB = celebrationFrame(1, 26, 844, 196);
  if (!frameA.length || JSON.stringify(frameA) !== JSON.stringify(frameB)) {
    throw new Error('celebration frame not deterministic');
  }
  if (playDrumHit(1) !== false) throw new Error('drum should be silent without window');
  console.log('TOUR_TET_OK', JSON.stringify({
    route: TOUR_ROUTE.join('>'), unlocks: cup.unlocks.length,
    stars: `${sum.starsTotal}/${sum.starsMax}`, signatures,
    particles: frameA.length,
  }));
}

const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 19341;
const gamePort = 18098;
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const profile = mkdtempSync(join(tmpdir(), 'sonmai-play-'));

const server = spawn(process.execPath, ['serve.ts', '--port', String(gamePort)], {
  cwd: root,
  stdio: 'ignore',
});
const browser = spawn(chrome, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--window-size=1280,800',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  'about:blank',
], { stdio: 'ignore' });

let ws;
const pending = new Map();
let seq = 0;
const errors = [];

function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
      const page = list.find((item) => item.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          ws.addEventListener('open', resolve);
          ws.addEventListener('error', reject);
        });
        ws.addEventListener('message', (event) => {
          const msg = JSON.parse(event.data);
          if (msg.method === 'Runtime.exceptionThrown') {
            const details = msg.params && msg.params.exceptionDetails;
            errors.push(details && details.text ? details.text : 'exception');
          }
          if (msg.method === 'Runtime.consoleAPICalled' && msg.params && msg.params.type === 'error') {
            const args = msg.params.args || [];
            errors.push(args.map((arg) => arg.value || arg.description || '').join(' '));
          }
          if (msg.id && pending.has(msg.id)) {
            const waiter = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) waiter.reject(new Error(JSON.stringify(msg.error)));
            else waiter.resolve(msg.result);
          }
        });
        return;
      }
    } catch (err) {
      void err;
    }
    await delay(150);
  }
  throw new Error('chrome debug port did not open');
}

async function evalJson(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

async function openGame() {
  await send('Page.navigate', { url: `http://127.0.0.1:${gamePort}/` });
  for (let i = 0; i < 40; i++) {
    await delay(100);
    const ready = await evalJson(`document.body && document.body.dataset.ready || ''`);
    if (ready === '1') return;
  }
  throw new Error('game did not become ready');
}

async function snap() {
  return evalJson(`(() => {
    const s = window.__sonMai();
    const fault = document.getElementById('fault');
    return {
      phase: s.phase,
      end: s.end,
      stonesThrown: s.stonesThrown,
      stonesThrownTotal: s.stonesThrownTotal,
      mode: s.mode,
      thrower: s.thrower,
      human: s.human,
      totals: s.totals,
      message: s.message,
      fault: fault && !fault.hidden ? fault.textContent : '',
    };
  })()`);
}

async function hold(on) {
  await evalJson(`window.__sonMaiHold(${on ? 'true' : 'false'})`);
}

async function pump(n) {
  return evalJson(`window.__sonMaiPump(${n | 0}, 0.05)`);
}

async function key(code) {
  await evalJson(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', key: '${code === 'Space' ? ' ' : code}', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: '${code}', key: '${code === 'Space' ? ' ' : code}', bubbles: true }));
    return true;
  })()`);
}

async function clickButton(id) {
  const point = await evalJson(`(() => {
    const s = window.__sonMai();
    const buttons = (s.ui && s.ui.buttons) || [];
    let button = null;
    for (let i = 0; i < buttons.length; i++) if (buttons[i].id === '${id}') button = buttons[i];
    if (!button) return null;
    const canvas = document.getElementById('sheet');
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (button.x + button.w / 2) * rect.width / canvas.width,
      y: rect.top + (button.y + button.h / 2) * rect.height / canvas.height,
    };
  })()`);
  if (!point) throw new Error(`missing button ${id}`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
}

function sig(s) {
  return `${s.mode}|${s.phase}|${s.end}|${s.stonesThrown}|${s.thrower}`;
}

async function playUntil(done, limit) {
  await hold(true);
  let last = '';
  let still = 0;
  let steps = 0;
  for (let i = 0; i < limit; i++) {
    const s = await snap();
    if (s.fault) throw new Error(`fault: ${s.fault}`);
    if (errors.length) throw new Error(`js error: ${errors[0]}`);
    if (done(s)) return s;
    if (s.phase === 'title') throw new Error('returned to the title');
    const mark = sig(s);
    if (mark === last) still += 1;
    else still = 0;
    last = mark;
    if (still > 6) throw new Error(`stuck at ${mark} ${s.message || ''}`);
    if (s.phase === 'aim') {
      const human = s.mode === 'local' || s.thrower === s.human;
      if (human) await key('Space');
      const pumped = await pump(human ? 8 : 30);
      steps += human ? 8 : 30;
      if (pumped.fault) throw new Error(`fault: ${pumped.fault}`);
    } else if (s.phase === 'slide') {
      const pumped = await pump(240);
      steps += 240;
      if (pumped.fault) throw new Error(`fault: ${pumped.fault}`);
    } else if (s.phase === 'summary') {
      await key('KeyN');
      await pump(2);
      steps += 2;
    } else if (s.phase === 'over') {
      return s;
    } else {
      await pump(10);
      steps += 10;
    }
    if (steps > 120000) throw new Error('step budget exceeded');
  }
  const tail = await snap();
  throw new Error(`loop limit at ${sig(tail)} ${tail.message || ''}`);
}

try {
  await connect();
  await send('Page.enable');
  await send('Runtime.enable');
  await openGame();
  await hold(true);
  await key('Digit1');
  await hold(true);
  const started = await snap();
  if (started.phase === 'title') throw new Error('skip Mai did not start the match');
  const ai = await playUntil((s) => s.phase === 'over' && s.end >= 8, 700);
  console.log('AI_MATCH', JSON.stringify(ai));
  if (!(ai.stonesThrown > 0)) throw new Error(`AI match stonesThrown ${ai.stonesThrown} at phase over`);
  if (!(ai.stonesThrownTotal >= 128)) {
    throw new Error(`AI match stonesThrownTotal ${ai.stonesThrownTotal} below 8 ends x 16 stones`);
  }
  errors.length = 0;
  await openGame();
  await hold(true);
  await clickButton('local');
  await hold(true);
  const localStart = await snap();
  if (localStart.mode !== 'local') throw new Error(`local start landed on ${localStart.mode} ${localStart.phase}`);
  const local = await playUntil((s) => s.mode === 'local' && (s.phase === 'summary' || s.end >= 2), 250);
  console.log('LOCAL_END', JSON.stringify(local));
  if (errors.length) throw new Error(`js error: ${errors[0]}`);
  console.log('PLAYTHROUGH_OK');
} catch (err) {
  console.error('PLAYTHROUGH_FAIL', err && err.message ? err.message : err);
  process.exitCode = 1;
} finally {
  try { browser.kill(); } catch (err) { void err; }
  try { server.kill(); } catch (err) { void err; }
  if (ws) ws.close();
}
