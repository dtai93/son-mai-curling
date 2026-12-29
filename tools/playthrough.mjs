/** Headless match: vs AI through the final summary, then one local end. Not part of the dossier. */

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { assertShotScenes } from './shots-check.mjs';

assertShotScenes();

const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 9341;
const gamePort = 8098;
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
