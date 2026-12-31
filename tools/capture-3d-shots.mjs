/** Deterministic 3D screenshot capture: the four frozen ?shot= scenes at seed 1, captured twice and hash-compared. Not part of the dossier. */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const SHOTS = [
  { id: '1-cover', shot: 'cover' },
  { id: '2-aim', shot: 'aim' },
  { id: '3-replay', shot: 'replay' },
  { id: '4-cup', shot: 'cup' },
];
const JPEG_MAX = 235520; // strictly below, per shots-check
const FRAME_W = 1280;
const FRAME_H = 800;
const QUALITY_HI = 92;
const QUALITY_LO = 60;

// Windows paths: import.meta.url gives /E:/... on win32, so strip the
// leading slash before the drive letter (same handling as playthrough.mjs).
const root = decodeURIComponent(new URL('..', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1');
const shotsDir = join(root, 'screenshots');
const layoutsDir = join(root, 'tools', 'layouts');
const profile = mkdtempSync(join(process.env.TMP || tmpdir(), 'sonmai-3d-capture-'));

function chromePath() {
  const fromEnv = process.env.CHROME_PATH || process.env.CHROME_BIN;
  if (fromEnv) return fromEnv;
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
      ]
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
      : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  for (const candidate of candidates) if (candidate && existsSync(candidate)) return candidate;
  return candidates[0];
}

/** First free TCP port at or above `start` (game server prefers 8099). */
async function freePort(start) {
  for (let port = start; port < start + 100; port++) {
    const free = await new Promise((resolve) => {
      const probe = createServer();
      probe.once('error', () => resolve(false));
      probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
    });
    if (free) return port;
  }
  throw new Error(`no free port in ${start}..${start + 99}`);
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

/** Width/height from the JPEG SOF marker, or null if unparsable. */
function jpegSize(buffer) {
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) return null;
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buffer.readUInt16BE(offset + 5), w: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

let server = null;
let browser = null;
let ws = null;
let serverLog = '';
let browserLog = '';
const pending = new Map();
const pageErrors = [];
let seq = 0;

function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP ${method} timed out`));
    }, 30000);
    pending.set(id, {
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (err) => { clearTimeout(timer); reject(err); },
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function connect(debugPort) {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json());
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
            const exception = details && details.exception;
            pageErrors.push((exception && (exception.description || exception.value)) || (details && details.text) || 'exception');
          }
          if (msg.method === 'Runtime.consoleAPICalled' && msg.params && msg.params.type === 'error') {
            const args = msg.params.args || [];
            pageErrors.push(args.map((arg) => arg.value || arg.description || '').join(' '));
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
      void err; // debug port not up yet
    }
    await delay(150);
  }
  throw new Error(`chrome debug port ${debugPort} did not open: ${browserLog.slice(-500)}`);
}

async function evalJson(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

async function waitForServer(gamePort) {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(`serve.ts exited (${server.exitCode}): ${serverLog.slice(-500)}`);
    try {
      const response = await fetch(`http://127.0.0.1:${gamePort}/`);
      if (response.ok) return;
    } catch (err) {
      void err; // not listening yet
    }
    await delay(100);
  }
  throw new Error(`serve.ts did not answer on port ${gamePort}: ${serverLog.slice(-500)}`);
}

/** Navigate to one frozen shot, pump 30 fixed frames, settle 2 rAF, return its layout. */
async function openShot(gamePort, shot) {
  pageErrors.length = 0;
  await send('Page.navigate', { url: `http://127.0.0.1:${gamePort}/?shot=${shot}&seed=1` });
  // Wait for THIS shot's page (search must match, so a stale previous page
  // with ready=1 cannot pass), then dataset.ready=1.
  let ready = false;
  for (let i = 0; i < 150 && !ready; i++) {
    await delay(100);
    try {
      ready = await evalJson(
        `location.search.indexOf('shot=${shot}') !== -1 && document.body && document.body.dataset.ready === '1'`,
      );
    } catch (err) {
      void err; // execution context destroyed mid-navigation; keep polling
    }
  }
  if (!ready) throw new Error(`shot ${shot} did not become ready`);
  const state = await evalJson(`(async () => {
    window.__sonMaiPump && __sonMaiPump(30, 1/60);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const fault = document.getElementById('fault');
    return {
      layout: window.__sonMaiLayout || null,
      fault: fault && !fault.hidden ? fault.textContent : '',
    };
  })()`);
  if (state.fault) throw new Error(`shot ${shot} fault: ${state.fault}`);
  if (!state.layout || typeof state.layout !== 'object') throw new Error(`shot ${shot} recorded no __sonMaiLayout`);
  if (pageErrors.length) throw new Error(`shot ${shot} console error: ${pageErrors[0]}`);
  return state.layout;
}

/** Highest JPEG quality in 92..60 whose capture is < 235,520 bytes. */
async function captureJpeg(shot) {
  for (let quality = QUALITY_HI; quality >= QUALITY_LO; quality--) {
    const result = await send('Page.captureScreenshot', {
      format: 'jpeg',
      quality,
      captureBeyondViewport: false,
      fromSurface: true,
    });
    const buffer = Buffer.from(result.data, 'base64');
    if (buffer.length < JPEG_MAX) {
      const size = jpegSize(buffer);
      if (!size || size.w !== FRAME_W || size.h !== FRAME_H) {
        throw new Error(`shot ${shot} captured ${size ? `${size.w}x${size.h}` : 'unparsable jpeg'}, want ${FRAME_W}x${FRAME_H}`);
      }
      return { buffer, quality };
    }
  }
  throw new Error(`shot ${shot} still >= ${JPEG_MAX} bytes at jpeg quality ${QUALITY_LO}`);
}

async function capturePass(gamePort) {
  const results = new Map();
  for (const { id, shot } of SHOTS) {
    const layout = await openShot(gamePort, shot);
    const { buffer, quality } = await captureJpeg(shot);
    if (pageErrors.length) throw new Error(`shot ${shot} console error: ${pageErrors[0]}`);
    results.set(id, { buffer, quality, layout, hash: sha256(buffer) });
  }
  return results;
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  child.kill();
  const exited = await Promise.race([
    new Promise((resolve) => child.once('exit', () => resolve(true))),
    delay(3000).then(() => false),
  ]);
  if (!exited && child.exitCode === null) {
    try { child.kill('SIGKILL'); } catch (err) { void err; }
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(2000)]);
  }
}

try {
  const gamePort = await freePort(8099);
  const debugPort = await freePort(9342);

  server = spawn(process.execPath, ['serve.ts', '--port', String(gamePort)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (chunk) => { serverLog += chunk; });
  server.stderr.on('data', (chunk) => { serverLog += chunk; });
  await waitForServer(gamePort);

  browser = spawn(chromePath(), [
    '--headless=new',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--window-size=1280,800',
    '--no-first-run',
    '--disable-dev-shm-usage',
    `--remote-debugging-port=${debugPort}`,
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  browser.stdout.on('data', (chunk) => { browserLog += chunk; });
  browser.stderr.on('data', (chunk) => { browserLog += chunk; });
  browser.on('error', (err) => { browserLog += String(err && err.message ? err.message : err); });

  await connect(debugPort);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: FRAME_W,
    height: FRAME_H,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // Capture every shot twice; the two passes must be byte-identical.
  // Nothing is written until all four shots pass both passes, so a
  // nondeterministic render never leaves a half-updated screenshots/.
  const first = await capturePass(gamePort);
  const second = await capturePass(gamePort);
  for (const { id } of SHOTS) {
    const a = first.get(id);
    const b = second.get(id);
    if (a.hash !== b.hash) {
      throw new Error(
        `${id}.jpg not deterministic: pass1 ${a.buffer.length} bytes q=${a.quality} sha256=${a.hash} ` +
        `vs pass2 ${b.buffer.length} bytes q=${b.quality} sha256=${b.hash}`,
      );
    }
  }

  mkdirSync(shotsDir, { recursive: true });
  mkdirSync(layoutsDir, { recursive: true });
  const summary = {};
  for (const { id } of SHOTS) {
    const { buffer, quality, layout, hash } = first.get(id);
    writeFileSync(join(shotsDir, `${id}.jpg`), buffer);
    writeFileSync(join(layoutsDir, `layout-${id}.json`), `${JSON.stringify(layout)}\n`);
    summary[`${id}.jpg`] = { bytes: buffer.length, quality, sha256: hash };
    console.log(`${id}.jpg ${buffer.length} bytes q=${quality} sha256=${hash}`);
  }
  console.log('CAPTURE_3D_OK', JSON.stringify(summary));
} catch (err) {
  console.error('CAPTURE_3D_FAIL', err && err.message ? err.message : err);
  process.exitCode = 1;
} finally {
  if (ws) {
    try { ws.close(); } catch (err) { void err; }
  }
  await stopChild(browser);
  await stopChild(server);
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (err) {
    console.error(`warning: could not remove chrome profile ${profile}: ${err && err.message ? err.message : err}`);
  }
}
