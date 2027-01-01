/** Headless capture of the FIX7B overhead preview. Writes 1280x800 PNGs and 250x156 thumbnails. */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createTcp } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const FRAME_W = 1280;
const FRAME_H = 800;
const THUMB_W = 250;
const THUMB_H = 156;
const VIEWS = ['house', 'hog', 'aim', 'celebration'];
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const outDir = 'E:\\makefun\\work\\curling-muse-judge\\fix7b-gb-preview';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
};

function chromePath() {
  const fromEnv = process.env.CHROME_PATH || process.env.CHROME_BIN;
  if (fromEnv) return fromEnv;
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
  ];
  for (const candidate of candidates) if (candidate && existsSync(candidate)) return candidate;
  return candidates[0];
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const probe = createTcp();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolvePort(port));
    });
  });
}

function startStatic(port) {
  const server = createServer((request, response) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1');
    let pathname = '/';
    try { pathname = decodeURIComponent(url.pathname); } catch (err) {
      response.writeHead(400).end('bad request');
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = resolve(join(root, normalize(pathname)));
    if (file !== root && !file.startsWith(root + sep)) {
      response.writeHead(403).end('forbidden');
      return;
    }
    if (!existsSync(file)) {
      response.writeHead(404).end('not found');
      return;
    }
    const body = readFileSync(file);
    response.writeHead(200, {
      'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
      'content-length': body.length,
      'cache-control': 'no-store',
    });
    response.end(body);
  });
  return new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolveListen(server));
  });
}

function pngSize(buffer) {
  if (buffer.length < 24 || buffer.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: buffer.readUInt32BE(16), h: buffer.readUInt32BE(20) };
}

const pending = new Map();
let seq = 0;
let ws = null;
const pageErrors = [];

function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolveSend, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP ${method} timed out`));
    }, 60000);
    pending.set(id, {
      resolve: (value) => { clearTimeout(timer); resolveSend(value); },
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
        await new Promise((resolveOpen, reject) => {
          ws.addEventListener('open', resolveOpen);
          ws.addEventListener('error', reject);
        });
        ws.addEventListener('message', (event) => {
          const msg = JSON.parse(event.data);
          if (msg.method === 'Runtime.exceptionThrown') {
            const details = msg.params && msg.params.exceptionDetails;
            const exception = details && details.exception;
            pageErrors.push((exception && (exception.description || exception.value)) || (details && details.text) || 'exception');
          }
          if (msg.method === 'Runtime.consoleAPICalled') {
            const args = (msg.params && msg.params.args) || [];
            const line = `${msg.params && msg.params.type}: ${args.map((arg) => arg.value || arg.description || '').join(' ')}`;
            if (msg.params && msg.params.type === 'error') pageErrors.push(line);
            if (pageErrors.length < 8) console.log(`page ${line}`);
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
    } catch (err) { void err; }
    await delay(150);
  }
  throw new Error(`chrome debug port ${debugPort} did not open`);
}

async function evalJson(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

let browser = null;
let server = null;
const profile = mkdtempSync(join(process.env.TMP || tmpdir(), 'fix7b-preview-'));

try {
  const port = await freePort();
  server = await startStatic(port);
  const probe = await fetch(`http://127.0.0.1:${port}/tools/fix7b-preview.html`);
  const probeText = await probe.text();
  console.log(`static ${probe.status} ${probe.headers.get('content-type')} ${probeText.slice(0, 80).replace(/\s+/g, ' ')}`);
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
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  let browserLog = '';
  browser.stderr.on('data', (chunk) => { browserLog += chunk; });
  browser.stdout.on('data', (chunk) => { browserLog += chunk; });

  let debugPort = null;
  for (let i = 0; i < 100 && debugPort === null; i++) {
    try {
      const first = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
      const parsed = Number(first);
      if (parsed > 0) debugPort = parsed;
    } catch (err) { void err; }
    if (debugPort === null) await delay(100);
  }
  if (debugPort === null) throw new Error(`chrome did not write a debug port: ${browserLog.slice(-400)}`);
  await connect(debugPort);
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: FRAME_W, height: FRAME_H, deviceScaleFactor: 1, mobile: false,
  });
  pageErrors.length = 0;
  const nav = await send('Page.navigate', { url: `http://127.0.0.1:${port}/tools/fix7b-preview.html` });
  console.log(`navigate ${JSON.stringify(nav && nav.frameId ? { frameId: nav.frameId, errorText: nav.errorText } : nav)}`);

  let ready = false;
  let lastEvalError = '';
  for (let i = 0; i < 240 && !ready; i++) {
    await delay(500);
    try {
      const snap = await evalJson(`({
        href: location.href,
        ready: document.body && document.body.dataset.ready === '1',
        fault: (document.getElementById('fault') && document.getElementById('fault').textContent) || '',
        title: document.title
      })`);
      ready = !!(snap && snap.ready);
      if (i === 0) {
        const html = await evalJson(`document.documentElement ? document.documentElement.outerHTML.slice(0, 240) : 'no-root'`);
        console.log(`html ${JSON.stringify(html)}`);
      }
      if (i === 0 || i === 4 || i % 20 === 0) console.log(`wait ${i} ${JSON.stringify(snap)}`);
      if (snap && snap.fault) {
        lastEvalError = snap.fault;
        break;
      }
    } catch (err) {
      lastEvalError = String(err && err.message ? err.message : err);
      if (i === 0 || i % 20 === 0) console.log(`eval ${i} ${lastEvalError}`);
    }
  }
  const fault = await evalJson(`(document.getElementById('fault') && !document.getElementById('fault').hidden) ? document.getElementById('fault').textContent : ''`);
  if (!ready) throw new Error(`preview did not become ready: ${fault || lastEvalError || pageErrors[0] || 'timeout'}`);
  if (fault) throw new Error(fault);
  if (pageErrors.length) throw new Error(pageErrors[0]);

  mkdirSync(outDir, { recursive: true });
  const written = [];
  for (const view of VIEWS) {
    const measure = await evalJson(`window.__fix7b.show(${JSON.stringify(view)})`);
    await delay(80);
    const shot = await send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
      fromSurface: true,
      clip: { x: 0, y: 0, width: FRAME_W, height: FRAME_H, scale: 1 },
    });
    const buffer = Buffer.from(shot.data, 'base64');
    const size = pngSize(buffer);
    if (!size || size.w !== FRAME_W || size.h !== FRAME_H) {
      throw new Error(`${view} captured ${size ? `${size.w}x${size.h}` : 'unparsable png'}`);
    }
    const full = join(outDir, `${view}-1280x800.png`);
    const thumb = join(outDir, `${view}-250x156.png`);
    writeFileSync(full, buffer);
    const py = await new Promise((resolvePy, reject) => {
      const child = spawn('python', ['-c', [
        'from PIL import Image',
        'import sys',
        'im = Image.open(sys.argv[1])',
        'im.resize((int(sys.argv[3]), int(sys.argv[4])), Image.Resampling.LANCZOS).save(sys.argv[2])',
      ].join('\n'), full, thumb, String(THUMB_W), String(THUMB_H)], { stdio: 'inherit' });
      child.on('exit', (code) => (code === 0 ? resolvePy() : reject(new Error(`thumbnail resize failed (${code})`))));
    });
    void py;
    const thumbBuf = readFileSync(thumb);
    const thumbSize = pngSize(thumbBuf);
    if (!thumbSize || thumbSize.w !== THUMB_W || thumbSize.h !== THUMB_H) {
      throw new Error(`${view} thumbnail ${thumbSize ? `${thumbSize.w}x${thumbSize.h}` : 'bad'}`);
    }
    written.push({ view, full, thumb, measure });
    console.log(`${view} pitch ${measure.pitchDeg.toFixed(2)} ellipse ${measure.ringEllipseRatio.toFixed(3)} houseInside ${measure.houseInside}`);
  }
  const report = await evalJson(`window.__fix7b && { stones: __fix7b.stones, swept: __fix7b.swept, unswept: __fix7b.unswept, plan: __fix7b.plan, ev: __fix7b.ev, rest: __fix7b.rest, meter: __fix7b.meter }`);
  console.log(JSON.stringify(report));
  console.log(written.map((item) => item.full).join('\n'));
} finally {
  if (browser) {
    try { browser.kill(); } catch (err) { void err; }
  }
  if (server) await new Promise((resolveClose) => server.close(resolveClose));
  try { rmSync(profile, { recursive: true, force: true }); } catch (err) { void err; }
}
