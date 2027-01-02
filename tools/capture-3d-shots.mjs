/** Deterministic 3D screenshot capture: the four frozen ?shot= scenes at seed 1, captured twice and hash-compared. Not part of the dossier. */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const QUALITY_HI = 100; // spec sec9: as high as possible under the byte cap
const QUALITY_LO = 60;
// FIX2 E: four DIFFERENT named camera rigs, one per shot. A duplicate
// rig name across shots fails capture (checked in capturePass), and a
// shot recorded on any other rig fails validateLayout.
const CAMERA_NAMES = {
  cover: 'broadcast-dalat',
  aim: 'behind-thrower-hanoi',
  replay: 'house-topdown-hue',
  cup: 'podium-hero-hoian',
};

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

/** OS-assigned free TCP port (listen on 0), so parallel workers never
 * collide on a guessed range. The probe socket closes before the real
 * server spawns, so the spawn loop retries on a fresh port if it loses
 * that race; Chrome instead takes --remote-debugging-port=0 directly. */
async function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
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
  if (!ready) throw new Error(`shot ${shot} did not become ready${pageErrors.length ? `: ${pageErrors[0]}` : ''}`);
  const state = await evalJson(`(async () => {
    // Hold the rAF loop so no frame can advance between the layout read
    // and the screenshot probes: sidecar and JPEG describe the same frame.
    window.__sonMaiHold && __sonMaiHold(true);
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

/** Fail closed if the sidecar lacks any spec sec9 field. */
function validateLayout(shot, layout) {
  const bad = (what) => { throw new Error(`shot ${shot} layout missing ${what}`); };
  const cam = layout.camera || {};
  if (!Array.isArray(cam.pos) || cam.pos.length !== 3) bad('camera.pos');
  if (!Array.isArray(cam.target) || cam.target.length !== 3) bad('camera.target');
  if (typeof cam.fov !== 'number') bad('camera.fov');
  if (cam.name !== CAMERA_NAMES[shot]) bad(`camera.name ${cam.name} want ${CAMERA_NAMES[shot]}`);
  for (const key of ['ice', 'house']) {
    const part = layout[key] || {};
    if (!Array.isArray(part.polygon) || part.polygon.length < 3) bad(`${key}.polygon`);
    if (!part.bbox || typeof part.bbox.w !== 'number') bad(`${key}.bbox`);
  }
  if (!Array.isArray(layout.stones) || !layout.stones.length) bad('stones');
  for (const stone of layout.stones) {
    if (!stone.team || !stone.screen) bad(`stone ${stone.id} team/screen`);
    const offFrame = stone.screen.behind || stone.screen.x < 0 || stone.screen.x > FRAME_W
      || stone.screen.y < 0 || stone.screen.y > FRAME_H;
    if (!stone.bbox && !offFrame) bad(`stone ${stone.id} bbox`);
  }
  if (!Array.isArray(layout.people) || !layout.people.length) bad('people');
  for (const person of layout.people) {
    if (person.offFrame) continue;
    const parts = person.parts || {};
    for (const part of ['head', 'torso', 'leftLeg', 'rightLeg']) {
      if (!parts[part]) bad(`person ${person.role} parts.${part}`);
    }
    if (!('broom' in parts)) bad(`person ${person.role} parts.broom`);
  }
  if (!Array.isArray(layout.knots)) bad('knots');
  for (const knot of layout.knots) if (!knot.screen || !knot.bbox) bad('knot screen/bbox');
  if (!Array.isArray(layout.lanes)) bad('lanes');
  for (const lane of layout.lanes) {
    if (!Array.isArray(lane.screen) || lane.screen.length < 2) bad(`lane ${lane.team} screen points`);
  }
  const paths = layout.paths || {};
  if (!Array.isArray(paths.sweptPoints) || !Array.isArray(paths.unsweptPoints)) bad('paths swept/unswept points');
  // FIX2 A/E: House Cam top-right on cover/aim/replay; the aim thrower
  // inset is gone (thrower is big in the behind-hack main view).
  // FIX9 Part F: shot 3 is the real Puzzle & Tournament Hub screen
  // over the staged replay scene; validate the hub surface instead of
  // the replay PiP/footer/legend (live replay keeps those in-game).
  if (shot === 'replay' && layout.hub) {
    const hub = layout.hub;
    if (!hub.open || hub.puzzleTotal !== 36 || hub.rivalTotal !== 8 || hub.clubTotal !== 18) {
      bad(`hub totals ${JSON.stringify({ p: hub.puzzleTotal, r: hub.rivalTotal, c: hub.clubTotal })} want 36/8/18`);
    }
    if (!Array.isArray(hub.cards) || hub.cards.length !== 6) bad('hub cards != 6');
    if (!Array.isArray(hub.ladder) || hub.ladder.length !== 6) bad('hub ladder != 6');
    const hubTexts = (layout.texts || []).map((t) => String(t.text || ''));
    for (const want of ['36 LAST-STONE PUZZLES  ·  8 RIVAL SKIPS  ·  5 LACQUER RINKS',
      '36 LAST-STONE PUZZLES · 8 ADAPTIVE RIVAL SKIPS · 18-CLUB TẾT CUP',
      'TẾT CUP · 18-CLUB LADDER',
      '#01 BUTTON DRAW', '#12 CLEAN DOUBLE', '#18 FREEZE PIN',
      '#24 INLAY PEEL', '#30 COME-AROUND', '#36 TẾT CUP FINAL',
      '1. KHÓI (Hội An)', '28/36 ★ · FINAL']) {
      if (!hubTexts.includes(want)) bad(`hub text missing "${want}"`);
    }
    // FIX9 Part G declutter: no PREV/NEXT, no grey instruction line.
    for (const banned of ['◀ PREV', 'NEXT ▶'])
      if (hubTexts.includes(banned)) bad(`hub clutter "${banned}" present (FIX9-G)`);
    if (hubTexts.some((t) => t.includes('SHOWCASE · 6 OF')))
      bad('hub grey instruction line present (FIX9-G)');
  } else if (shot === 'cover' || shot === 'aim' || shot === 'replay') {
    const rect = layout.pip && layout.pip.rect;
    // FIX9 Part J: cover HOUSE CAM kept, ~15% smaller than Part I
    // (280x234 at 988,64 under the 56px linescore bar); aim/replay
    // keep 330x240 at 938,64.
    const want = shot === 'cover'
      ? { x: 988, y: 64, w: 280, h: 234 } : { x: 938, y: 64, w: 330, h: 240 };
    if (!rect || rect.x !== want.x || rect.y !== want.y || rect.w !== want.w || rect.h !== want.h)
      bad(`pip rect ${want.x},${want.y} ${want.w}x${want.h}`);
    if (!Array.isArray(layout.pip.measures) || layout.pip.measures.length < 2) bad('pip cm measures >=2');
  } else if (layout.pip) bad('pip present on cup');
  if (layout.throwerPip) bad('throwerPip present (removed FIX2 A)');
  if (shot === 'aim') {
    const fc = layout.forecast || {};
    if (fc.kind !== 'curved-gradient-fan') bad(`forecast kind ${fc.kind} want curved-gradient-fan`);
    if (!Number.isFinite(fc.inHousePct) || fc.inHousePct < 0 || fc.inHousePct > 100) bad('forecast inHousePct');
    if (typeof fc.label !== 'string' || !fc.label.includes(`${fc.inHousePct}% IN HOUSE`)) bad('forecast label % IN HOUSE');
    if (!fc.mean || !Number.isFinite(fc.mean.x) || !Number.isFinite(fc.mean.y)) bad('forecast mean');
    if (!layout.staging || !(layout.staging.forecastPoints > 2)) bad('staging forecastPoints >2 (cone spine)');
    const thrower = (layout.people || []).find((person) => person.role === 'thrower');
    if (!thrower || thrower.offFrame || !(thrower.screenHeightPx >= 220)) {
      bad(`aim thrower height ${thrower && thrower.screenHeightPx} want >=220 in frame`);
    }
  }
  if (shot === 'cup') {
    const tb = layout.trophy && layout.trophy.bbox;
    if (!tb || !(tb.w > 0) || !(tb.h > 0) || tb.x < 0 || tb.y < 0
      || tb.x + tb.w > FRAME_W || tb.y + tb.h > FRAME_H) bad('trophy bbox fully in frame');
  }
  const led = layout.ledBoard || {};
  if (led.heightM !== 0.5 || typeof led.text !== 'string' || !led.text.includes('CURLING')) {
    bad('ledBoard 0.5m scrolling board');
  }
  const uiNames = (layout.ui || []).map((rect) => rect.name);
  // FIX9 Part C/D: every shot carries a clean dark-lacquer footer
  // instead of the % forecast strip, legend chips, hint bar and roster
  // ticker. Cup also consolidates scoreboard/hint into banner+shop.
  const footerOf = { cover: 'cover-footer', aim: 'aim-footer', replay: 'replay-footer', cup: 'cup-footer' };
  if (shot === 'replay' && layout.hub) {
    if (!uiNames.includes('hub-header') || !uiNames.includes('hub-footer')) bad('ui hub header/footer');
  } else if (!uiNames.includes(footerOf[shot])) bad(`ui ${footerOf[shot]}`);
  if (uiNames.includes('hint-bar')) bad('ui hint-bar present, want clean footer (FIX9-C/D)');
  if (shot !== 'cup' && !(shot === 'replay' && layout.hub) && !uiNames.includes('scoreboard')) bad('ui scoreboard');
  if (shot === 'cover' || shot === 'replay') {
    if (uiNames.includes('call-card')) bad('ui call-card present, want clean footer (FIX9-C)');
    if (shot === 'cover' && uiNames.includes('legend')) bad('ui legend present, want clean footer (FIX9-C)');
  }
  if (shot === 'cup' && (uiNames.includes('scoreboard') || uiNames.includes('skip-roster')
    || !uiNames.includes('li-xi-shop'))) {
    bad('cup ui want li-xi-shop + cup-footer, no scoreboard/roster (FIX9-D)');
  }
  if (shot === 'aim') {
    // FIX2 F1: meter + wheel replace the call strip on the aim shot.
    for (const name of ['weight-meter', 'shot-wheel']) {
      if (!uiNames.includes(name)) bad(`ui ${name}`);
    }
    if (uiNames.includes('call-card') || uiNames.includes('legend')) {
      bad('aim call-card/legend present, want meter+wheel instead');
    }
    const meter = layout.weightMeter || {};
    if (!meter.rect || meter.rect.w > 60 || meter.zone !== 'draw') {
      bad(`weightMeter ${JSON.stringify(meter)} want <=60px DRAW needle`);
    }
    const wheel = layout.shotWheel || {};
    if (!wheel.rect || wheel.diameter > 220 || wheel.selected !== 'draw'
      || !Array.isArray(wheel.calls) || wheel.calls.length !== 8) {
      bad(`shotWheel ${JSON.stringify(wheel)} want <=220px 8 calls DRAW selected`);
    }
    const bands = layout.weightBands || {};
    if (!bands.visible || !Array.isArray(bands.bands) || bands.bands.length !== 3
      || bands.zone !== 'draw') {
      bad(`weightBands ${JSON.stringify(bands)} want 3 visible bands, DRAW active`);
    }
  }
  if (shot === 'replay' && !layout.hub && !uiNames.includes('replay-legend')) bad('ui replay-legend');
  if (shot === 'cover' && !uiNames.includes('banner')) bad('ui banner');
  if (shot === 'cup' && !uiNames.includes('vietnam-tour-map')) bad('ui vietnam-tour-map');
  if (!Array.isArray(layout.propTypes) || new Set(layout.propTypes).size < 8) bad('propTypes >=8');
  if (!Number.isFinite(layout.uiFreeFraction)) bad('uiFreeFraction');
  if (!Number.isFinite(layout.iceFraction)) bad('iceFraction');
  if (!Number.isFinite(layout.actualIceFraction)) bad('actualIceFraction');
  if (!Array.isArray(layout.texts) || !layout.texts.length) bad('texts');
  if (!Array.isArray(layout.tags)) bad('tags');
  if (typeof layout.hall !== 'string' || !layout.hall) bad('hall id');
}

/** Highest JPEG quality in 100..60 whose capture is < 235,520 bytes.
 * Binary search over the held frozen frame (JPEG size grows with quality
 * for a fixed surface); the quality above the chosen one is probed and
 * verified over the cap, so the result is the maximum, not an estimate.
 * Descending linear probing from 100 cost up to 19 captures per shot. */
async function captureJpeg(shot) {
  const probes = new Map();
  const probe = async (quality) => {
    if (!probes.has(quality)) {
      const result = await send('Page.captureScreenshot', {
        format: 'jpeg',
        quality,
        captureBeyondViewport: false,
        fromSurface: true,
      });
      probes.set(quality, Buffer.from(result.data, 'base64'));
    }
    return probes.get(quality);
  };
  const fits = async (quality) => (await probe(quality)).length < JPEG_MAX;
  let quality;
  if (await fits(QUALITY_HI)) {
    quality = QUALITY_HI;
  } else if (!(await fits(QUALITY_LO))) {
    throw new Error(`shot ${shot} still >= ${JPEG_MAX} bytes at jpeg quality ${QUALITY_LO}`);
  } else {
    let lo = QUALITY_LO; // fits
    let hi = QUALITY_HI; // does not fit
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (await fits(mid)) lo = mid; else hi = mid;
    }
    quality = lo;
  }
  const buffer = await probe(quality);
  const size = jpegSize(buffer);
  if (!size || size.w !== FRAME_W || size.h !== FRAME_H) {
    throw new Error(`shot ${shot} captured ${size ? `${size.w}x${size.h}` : 'unparsable jpeg'}, want ${FRAME_W}x${FRAME_H}`);
  }
  return { buffer, quality };
}

/** First differing path between two layout records, for fail reports. */
function layoutDiff(a, b, path = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
    return `${path || '(root)'}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
  }
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const diff = layoutDiff(a[key], b[key], path ? `${path}.${key}` : key);
    if (diff) return diff;
  }
  return `${path || '(root)'}: differs`;
}

async function capturePass(gamePort) {
  const results = new Map();
  for (const { id, shot } of SHOTS) {
    const layout = await openShot(gamePort, shot);
    validateLayout(shot, layout);
    const { buffer, quality } = await captureJpeg(shot);
    if (pageErrors.length) throw new Error(`shot ${shot} console error: ${pageErrors[0]}`);
    results.set(id, { buffer, quality, layout, hash: sha256(buffer) });
  }
  const names = [...results.values()].map((r) => r.layout.camera && r.layout.camera.name);
  if (new Set(names).size !== names.length) {
    throw new Error(`duplicate camera rig across shots: ${names.join(', ')}`);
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
  // serve.ts cannot take port 0, so probe an OS-assigned port and retry
  // on a fresh one if another worker grabbed it before serve.ts bound.
  let gamePort = null;
  for (let attempt = 0; attempt < 5 && gamePort === null; attempt++) {
    const candidate = await freePort();
    serverLog = '';
    server = spawn(process.execPath, ['serve.ts', '--port', String(candidate)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    server.stdout.on('data', (chunk) => { serverLog += chunk; });
    server.stderr.on('data', (chunk) => { serverLog += chunk; });
    try {
      await waitForServer(candidate);
      gamePort = candidate;
    } catch (err) {
      await stopChild(server);
      server = null;
      if (attempt === 4) throw err;
    }
  }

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
    '--remote-debugging-port=0', // OS-assigned; read back from DevToolsActivePort
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  browser.stdout.on('data', (chunk) => { browserLog += chunk; });
  browser.stderr.on('data', (chunk) => { browserLog += chunk; });
  browser.on('error', (err) => { browserLog += String(err && err.message ? err.message : err); });

  // Chrome writes its OS-assigned debug port into the profile dir.
  let debugPort = null;
  for (let i = 0; i < 100 && debugPort === null; i++) {
    try {
      const first = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
      const parsed = Number(first);
      if (Number.isInteger(parsed) && parsed > 0) debugPort = parsed;
    } catch (err) {
      void err; // not written yet
    }
    if (debugPort === null) await delay(150);
  }
  if (debugPort === null) throw new Error(`chrome wrote no DevToolsActivePort: ${browserLog.slice(-500)}`);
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
    if (JSON.stringify(a.layout) !== JSON.stringify(b.layout)) {
      throw new Error(`${id} layout not deterministic between passes: ${layoutDiff(a.layout, b.layout)}`);
    }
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
