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
  cover: 'overhead-house-cover',
  aim: 'overhead-aim-aim',
  replay: 'overhead-house-replay',
  cup: 'overhead-cup-cup',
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
  if (!ready) throw new Error(`shot ${shot} did not become ready`);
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
  for (const knot of layout.knots) {
    if (!knot.screen) bad('knot screen');
    if (knot.screen && !knot.screen.behind && !knot.bbox) bad('knot bbox');
  }
  if (!Array.isArray(layout.lanes)) bad('lanes');
  for (const lane of layout.lanes) {
    if (!Array.isArray(lane.screen) || lane.screen.length < 2) bad(`lane ${lane.team} screen points`);
  }
  const paths = layout.paths || {};
  if (!Array.isArray(paths.sweptPoints) || !Array.isArray(paths.unsweptPoints)) bad('paths swept/unswept points');
  if (layout.revision !== 'fix7b') bad('revision fix7b');
  if (layout.throwerPip) bad('throwerPip present');
  const oh = layout.overhead || {};
  if (shot !== 'cup') {
    const lo = 58;
    const hi = 65;
    if (!(oh.pitchDeg >= lo && oh.pitchDeg <= hi)) bad(`overhead pitch ${oh.pitchDeg}`);
    if (!(oh.ringEllipseRatio >= 0.8)) bad(`ring ellipse ${oh.ringEllipseRatio}`);
    if (!oh.houseInside) bad('house outside the frame');
    if (!oh.teeFrac || !(oh.teeFrac.x >= 0.6)) bad(`tee x ${oh.teeFrac && oh.teeFrac.x}`);
  }
  const pip = layout.pip && layout.pip.rect;
  if (!pip || pip.x !== 1040 || pip.y !== 96 || pip.w !== 228 || pip.h !== 220) bad('pip rect 1040,96 228x220');
  if (pip.w / FRAME_W > 0.2) bad('pip wider than 20%');
  const pipStones = (layout.pip.tactical && layout.pip.tactical.stones) || [];
  if (!pipStones.some((stone) => stone.r * 2 >= 14)) bad('pip stones under 14 px');
  if (layout.pip.title !== 'HOUSE CAM') bad(`pip title ${layout.pip.title}`);
  if (!Array.isArray(layout.pip.measures) || layout.pip.measures.length < 2) bad('pip measures');
  const ui = Array.isArray(layout.ui) ? layout.ui : [];
  const uiNames = ui.map((rect) => rect.name);
  const allowed = new Set(['scoreboard', 'house-cam-pip', 'decision-card', 'weight-meter', 'tactical-rail', 'lacquer-tag', 'end-plan', 'sweep-outcome', 'nosweep-outcome']);
  if (ui.length > 9) bad(`ui count ${ui.length}`);
  for (const name of uiNames) if (!allowed.has(name)) bad(`ui ${name}`);
  for (const name of ['scoreboard', 'house-cam-pip', 'decision-card']) {
    if (!uiNames.includes(name)) bad(`ui ${name}`);
  }
  if (shot === 'aim' && !uiNames.includes('weight-meter')) bad('ui weight-meter');
  if (shot !== 'aim' && uiNames.includes('weight-meter')) bad('weight meter off aim');
  if (shot === 'cup' && uiNames.includes('tactical-rail')) bad('rail on cup');
  if (shot !== 'cup' && !uiNames.includes('tactical-rail')) bad('ui tactical-rail');
  // FIX8 stage1-fix1: END PLAN on shots 1-3 only; 24px sweep tags on cover.
  if (shot !== 'cup' && !uiNames.includes('end-plan')) bad('ui end-plan');
  if (shot === 'cup' && uiNames.includes('end-plan')) bad('end-plan on cup');
  if (shot === 'cover' && (!uiNames.includes('sweep-outcome') || !uiNames.includes('nosweep-outcome'))) bad('ui sweep outcome tags');
  if (shot === 'cup' && (uiNames.includes('sweep-outcome') || uiNames.includes('nosweep-outcome'))) bad('sweep tags on cup');
  const cardRect = ui.find((rect) => rect.name === 'decision-card');
  if (cardRect && (cardRect.w > 560 || cardRect.h > 70)) bad(`decision card ${cardRect.w}x${cardRect.h}`);
  const text = String(layout.decisionCard || '');
  const railText = layout.tacticalRail && layout.tacticalRail.text ? layout.tacticalRail.text : '';
  if (shot !== 'cup' && !railText) bad('tactical rail text');
  if (/m\/s|curl\d+cm|btn\d+cm/.test(railText)) bad(`telemetry in rail ${railText}`);
  // Count real words only: '·' separators in the content strip are not words.
  const wordCount = (value) => String(value || '').split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
  const cardWords = wordCount(text)
    + (shot === 'aim' ? wordCount((layout.weightZone || {}).label) : 0)
    + wordCount(railText)
    + wordCount(layout.lacquerTag);
  if (cardWords > 45) bad(`words outside scoreboard ${cardWords}`);
  if (shot === 'cover') {
    const lines = text.split('\n');
    if (lines.length !== 2 || !lines[0].startsWith('NO SWEEP:') || !lines[1].includes('SWEEP HARD:')) bad(`cover card ${text}`);
    if (lines[0] === lines[1]) bad('cover outcomes identical');
    if (!text.includes('Hồng') || !text.includes('Bạch')) bad('cover diacritics');
    const sweepers = (layout.people || []).filter((person) => person.role === 'sweeper' && !person.offFrame);
    if (sweepers.length < 2) bad(`sweepers ${sweepers.length}`);
    if (!(paths.swept > 2) || !(paths.unswept > 2)) bad('cover frost paths');
  }
  if (shot === 'aim') {
    const zone = layout.weightZone || {};
    const id = String(zone.id || '');
    const label = String(zone.label || '');
    if (!id || !label.toUpperCase().includes(id.toUpperCase())) bad(`weight zone ${JSON.stringify(zone)}`);
    const index = ['guard', 'draw', 'tap', 'takeout', 'peel'].indexOf(id);
    if (index < 0 || !(zone.markerPct >= index * 20 && zone.markerPct <= (index + 1) * 20 + 0.05)) {
      bad(`marker ${zone.markerPct} outside ${id}`);
    }
    if (!(layout.aimDots >= 8)) bad(`aim dots ${layout.aimDots}`);
  }
  if (shot === 'replay') {
    if (!/scores \d/.test(text) || !text.includes('→')) bad(`replay card ${text}`);
    if (!/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text)) bad('replay diacritics');
    const ranks = layout.countingRanks || [];
    if (ranks.length < 3) bad(`counting ranks ${ranks.length}`);
    const sd = layout.sweepDecision || {};
    if (!sd.isSweepSave) bad('replay sweepDecision isSweepSave');
  }
  if (shot === 'cup') {
    if (!(oh.pitchDeg >= 20 && oh.pitchDeg <= 35)) bad(`cup pitch ${oh.pitchDeg}`);
    const tb = layout.trophy && layout.trophy.bbox;
    if (!tb || !(tb.h >= 240) || !(tb.w > 0) || tb.h > tb.w * 4
      || tb.x < 0 || tb.y < 0 || tb.x + tb.w > FRAME_W || tb.y + tb.h > FRAME_H) {
      bad(`trophy ${JSON.stringify(tb)} want natural >=240px in frame`);
    }
    const icePts = (layout.ice && layout.ice.polygon || []).filter((p) => p && !p.behind);
    const iceYs = icePts.map((p) => p.y);
    const nearBand = iceYs.length ? (FRAME_H - Math.max(...iceYs)) / FRAME_H : 1;
    if (!(layout.iceFraction >= 0.65) || nearBand > 0.08) {
      bad(`cup ice ${layout.iceFraction} near ${nearBand.toFixed(3)}`);
    }
    if (!text.includes('Hội An Final')) bad(`cup card ${text}`);
    if (layout.cupMetrics && layout.cupMetrics.confetti > 0) bad('cup confetti');
    const winners = (layout.people || []).filter((person) => person.role === 'celebrating' && !person.offFrame);
    if (winners.length < 4) bad(`winners ${winners.length}`);
    for (const winner of winners) {
      const legs = winner.parts || {};
      if (!legs.leftLeg || !legs.rightLeg) bad(`winner legs ${winner.role}`);
      for (const leg of [legs.leftLeg, legs.rightLeg]) {
        if (leg.y < 80 || leg.y + leg.h > 790) bad(`winner leg clipped ${leg.y}`);
      }
    }
  }
  {
    const rects = ui.filter((r) => r && r.opaque >= 0.5);
    const xs = [...new Set(rects.flatMap((r) => [r.x, r.x + r.w]))].sort((a, b) => a - b);
    const ys = [...new Set(rects.flatMap((r) => [r.y, r.y + r.h]))].sort((a, b) => a - b);
    let area = 0;
    for (let i = 0; i + 1 < xs.length; i++) {
      for (let j = 0; j + 1 < ys.length; j++) {
        const cx = (xs[i] + xs[i + 1]) / 2;
        const cy = (ys[j] + ys[j + 1]) / 2;
        if (rects.some((r) => cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h)) {
          area += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
        }
      }
    }
    const pct = area / (FRAME_W * FRAME_H) * 100;
    const gate = 30;
    layout.hudUnionPct = Math.round(pct * 100) / 100;
    if (pct > gate) bad(`hud union ${pct.toFixed(2)}% > ${gate}%`);
  }
  if (!Number.isFinite(layout.uiFreeFraction)) bad('uiFreeFraction');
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
    summary[`${id}.jpg`] = { bytes: buffer.length, quality, sha256: hash, hudUnionPct: layout.hudUnionPct };
    console.log(`${id}.jpg ${buffer.length} bytes q=${quality} hud=${layout.hudUnionPct}% sha256=${hash}`);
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
