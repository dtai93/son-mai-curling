/** Reads the four layout manifests and the JPEG pixels. Fails closed. */

import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = join(root, 'screenshots');
const JPEG_MAX = 235520;
const SHOTS = [
  { id: '1-cover', paths: ['swept', 'unswept'] },
  { id: '2-aim', paths: ['aim'] },
  { id: '3-replay', paths: ['replay'] },
  { id: '4-cup', paths: [] },
];

export function assertShotScenes() {
  const fails = checkAll();
  if (fails.length) throw new Error(fails.join('\n'));
}

function checkAll() {
  const fails = [];
  for (let i = 0; i < SHOTS.length; i++) {
    const shot = SHOTS[i];
    const jpgPath = join(dir, `${shot.id}.jpg`);
    // A non-image beside the JPEGs makes buildDossier refuse the hall (4 renders only).
    // Dot names are the sidecars it skips. The painters wrote these boxes.
    const jsonPath = join(dir, `.layout-${shot.id}.json`);
    let layout = null;
    let jpg = null;
    try {
      layout = JSON.parse(readFileSync(jsonPath, 'utf8'));
    } catch (err) {
      fails.push(`${shot.id} manifest ${err.message}`);
    }
    try {
      jpg = readFileSync(jpgPath);
    } catch (err) {
      fails.push(`${shot.id} jpeg ${err.message}`);
    }
    if (!layout || !jpg) continue;
    if (jpg.length >= JPEG_MAX) fails.push(`${shot.id} jpeg-size ${jpg.length}`);
    if (jpg.length < 3 || jpg[0] !== 255 || jpg[1] !== 216 || jpg[2] !== 255) fails.push(`${shot.id} jpeg-header`);
    checkLayout(shot, layout, fails);
    try {
      checkPixels(shot, jpgPath, layout, fails);
    } catch (err) {
      fails.push(`${shot.id} blank-block ${err.message}`);
    }
  }
  return fails;
}

function checkLayout(shot, layout, fails) {
  const main = (layout.main && layout.main.stones) || [];
  const strip = (layout.strip && layout.strip.stones) || [];
  const mainLabels = (layout.main && layout.main.labels) || [];
  const stripLabels = (layout.strip && layout.strip.labels) || [];
  stonePairs(shot.id, 'main', main, fails);
  stonePairs(shot.id, 'strip', strip, fails);
  if (teamsOf(main) !== teamsOf(strip)) {
    fails.push(`${shot.id} strip-stones main ${teamsOf(main)} strip ${teamsOf(strip)}`);
  }
  const thrower = layout.thrower;
  for (let i = 0; i < main.length; i++) {
    if (main[i].delivered && main[i].team !== thrower) {
      fails.push(`${shot.id} thrower-colour delivered ${main[i].team} thrower ${thrower}`);
    }
  }
  for (let i = 0; i < strip.length; i++) {
    if (strip[i].delivered && strip[i].team !== thrower) {
      fails.push(`${shot.id} thrower-colour strip delivered ${strip[i].team} thrower ${thrower}`);
    }
  }
  labelHits(shot.id, 'main', mainLabels, main, fails);
  labelHits(shot.id, 'strip', stripLabels, strip, fails);
  const labels = mainLabels.concat(stripLabels);
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      if (boxBox(labels[i], labels[j])) {
        fails.push(`${shot.id} label-overlap ${boxText(labels[i])} ${boxText(labels[j])}`);
      }
    }
  }
  const paths = (layout.main && layout.main.paths) || {};
  for (let i = 0; i < shot.paths.length; i++) {
    const name = shot.paths[i];
    const pts = paths[name];
    const dev = sag(pts);
    if (!pts || pts.length < 3 || dev < 8) {
      fails.push(`${shot.id} path-sag ${name} ${dev.toFixed(2)}`);
    }
  }
}

function teamsOf(stones) {
  return stones.map((stone) => stone.team).sort().join(',');
}

function stonePairs(shot, view, stones, fails) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const need = a.r + b.r + 2;
      if (dist < need) {
        fails.push(`${shot} stone-overlap ${view} ${a.team}@${a.x},${a.y} ${b.team}@${b.x},${b.y} ${dist.toFixed(1)}<${need.toFixed(1)}`);
      }
    }
  }
}

function labelHits(shot, view, labels, stones, fails) {
  for (let i = 0; i < labels.length; i++) {
    for (let j = 0; j < stones.length; j++) {
      if (boxDisc(labels[i], stones[j])) {
        fails.push(`${shot} label-overlap ${view} ${boxText(labels[i])} stone ${stones[j].team}@${stones[j].x},${stones[j].y}`);
      }
    }
  }
}

function boxText(box) {
  return `${box.l},${box.t},${box.r},${box.b}`;
}

function boxBox(a, b) {
  return a.l < b.r - 0.6 && a.r > b.l + 0.6 && a.t < b.b - 0.6 && a.b > b.t + 0.6;
}

function boxDisc(box, disc) {
  const x = Math.max(box.l, Math.min(disc.x, box.r));
  const y = Math.max(box.t, Math.min(disc.y, box.b));
  const r = Math.max(0, disc.r - 0.4);
  return (x - disc.x) * (x - disc.x) + (y - disc.y) * (y - disc.y) < r * r;
}

function sag(pts) {
  if (!pts || pts.length < 3) return 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  let max = 0;
  for (let i = 0; i < pts.length; i++) {
    const d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / len;
    if (d > max) max = d;
  }
  return max;
}

function checkPixels(shot, jpgPath, layout, fails) {
  const decoded = decodeJpeg(jpgPath);
  if (decoded.w !== 1280 || decoded.h !== 800) {
    fails.push(`${shot.id} jpeg-size-px ${decoded.w}x${decoded.h}`);
    return;
  }
  const top = layout.game && Number.isFinite(layout.game.top) ? layout.game.top : 150;
  const bottom = layout.game && Number.isFinite(layout.game.bottom) ? layout.game.bottom : 748;
  const ii = integrals(decoded);
  const winW = 200;
  const winH = 150;
  let reported = 0;
  for (let y = top; y + winH <= bottom; y += 10) {
    for (let x = 0; x + winW <= decoded.w; x += 10) {
      let peak = 0;
      for (let c = 0; c < 3; c++) {
        const dev = windowDev(ii, c, x, y, winW, winH, decoded.w);
        if (dev > peak) peak = dev;
      }
      if (peak < 6) {
        reported += 1;
        if (reported <= 8) fails.push(`${shot.id} blank-block ${x},${y} std ${peak.toFixed(2)}`);
      }
    }
  }
  if (reported > 8) fails.push(`${shot.id} blank-block ${reported} windows`);
}

function integrals(decoded) {
  const w = decoded.w;
  const h = decoded.h;
  const stride = decoded.stride;
  const bytes = decoded.bytes;
  const n = (w + 1) * (h + 1);
  const sum = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  const sq = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  const row = w + 1;
  for (let y = 0; y < h; y++) {
    const run = [0, 0, 0];
    const runSq = [0, 0, 0];
    for (let x = 0; x < w; x++) {
      const o = y * stride + x * 3;
      const pix = [bytes[o + 2], bytes[o + 1], bytes[o]];
      const idx = (y + 1) * row + (x + 1);
      const up = y * row + (x + 1);
      for (let c = 0; c < 3; c++) {
        run[c] += pix[c];
        runSq[c] += pix[c] * pix[c];
        sum[c][idx] = sum[c][up] + run[c];
        sq[c][idx] = sq[c][up] + runSq[c];
      }
    }
  }
  return { sum, sq, row };
}

function windowDev(ii, channel, x, y, w, h, width) {
  const n = w * h;
  const total = rect(ii.sum[channel], ii.row, x, y, w, h);
  const totalSq = rect(ii.sq[channel], ii.row, x, y, w, h);
  const mean = total / n;
  return Math.sqrt(Math.max(0, totalSq / n - mean * mean));
}

function rect(ii, row, x, y, w, h) {
  const x2 = x + w;
  const y2 = y + h;
  return ii[y2 * row + x2] - ii[y * row + x2] - ii[y2 * row + x] + ii[y * row + x];
}

function decodeJpeg(jpgPath) {
  const temp = mkdtempSync(join(tmpdir(), 'sonmai-jpg-'));
  const raw = join(temp, 'px.raw');
  const ps1 = join(temp, 'dec.ps1');
  const jpg = jpgPath.replace(/'/g, "''");
  const out = raw.replace(/'/g, "''");
  writeFileSync(ps1, `
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Bitmap]::FromFile('${jpg}')
if ($img.Width -ne 1280 -or $img.Height -ne 800) {
  Write-Error ("size " + $img.Width + "x" + $img.Height)
  exit 1
}
$bmp = New-Object System.Drawing.Bitmap 1280, 800
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.DrawImage($img, 0, 0, 1280, 800)
$g.Dispose()
$rect = New-Object System.Drawing.Rectangle 0, 0, 1280, 800
$mode = [System.Drawing.Imaging.ImageLockMode]::ReadOnly
$fmt = [System.Drawing.Imaging.PixelFormat]::Format24bppRgb
$data = $bmp.LockBits($rect, $mode, $fmt)
$stride = [int]$data.Stride
$bytes = New-Object byte[] ($stride * 800)
[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
$bmp.UnlockBits($data)
[System.IO.File]::WriteAllBytes('${out}', $bytes)
$img.Dispose()
$bmp.Dispose()
Write-Output $stride
`);
  const result = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1], { encoding: 'utf8' });
  if (result.status !== 0) {
    rmSync(temp, { recursive: true, force: true });
    throw new Error((result.stderr || result.stdout || 'decode failed').trim());
  }
  const stride = Number(String(result.stdout).trim().split(/\s+/).pop());
  const bytes = readFileSync(raw);
  rmSync(temp, { recursive: true, force: true });
  if (!Number.isFinite(stride) || stride < 1280 * 3) throw new Error(`stride ${result.stdout}`);
  return { bytes, stride, w: 1280, h: 800 };
}

function main() {
  const fails = checkAll();
  if (fails.length) {
    for (let i = 0; i < fails.length; i++) console.log(fails[i]);
    process.exit(1);
  }
  console.log('SHOTS_CHECK_OK');
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/shots-check.mjs')) main();
