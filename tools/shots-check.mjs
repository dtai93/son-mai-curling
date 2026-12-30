/** Reads the four layout manifests; JPEG size/header/dimensions plus geometric QA. Fails closed. */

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
    const jsonPath = join(root, 'tools', 'layouts', 'layout-' + shot.id + '.json');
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
      checkEmptyBlocks(shot, jpgPath, layout, fails);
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
  if (shot.id !== '4-cup' && teamsOf(main) !== teamsOf(strip)) {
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

// Empty-block rule, geometric (no pixel std-dev): a 200x150 window sliding
// step 10 inside the sheet area only is blank when no recorded stone,
// figure, path, label or house box intersects it. decodeJpeg is kept only
// for the dimension check.
function checkEmptyBlocks(shot, jpgPath, layout, fails) {
  const decoded = decodeJpeg(jpgPath);
  if (decoded.w !== 1280 || decoded.h !== 800) {
    fails.push(`${shot.id} jpeg-size-px ${decoded.w}x${decoded.h}`);
    return;
  }
  const sheet = sheetRect(shot, layout, decoded, fails);
  if (!sheet) return; // no sheet (cup): skip; malformed sheet already failed
  const boxes = occupancyBoxes(layout);
  const winW = 200;
  const winH = 150;
  let reported = 0;
  for (let y = sheet.t; y + winH <= sheet.b; y += 10) {
    for (let x = sheet.l; x + winW <= sheet.r; x += 10) {
      let hit = false;
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        if (box.l < x + winW && box.r > x && box.t < y + winH && box.b > y) {
          hit = true;
          break;
        }
      }
      if (!hit) {
        reported += 1;
        if (reported <= 8) fails.push(`${shot.id} blank-block ${coord(x)},${coord(y)} empty`);
      }
    }
  }
  if (reported > 8) fails.push(`${shot.id} blank-block ${reported} windows`);
}

function coord(n) {
  return Number(n.toFixed(1));
}

// Sheet rect from layout.sheet (noteSheet). Explicit sheet:null means the
// scene has no sheet (cup) and the empty check is skipped, never a
// false fail; the 4-cup guard covers its pre-noteSheet sidecars too.
// Old sidecars with no sheet key at all fall back to game top/bottom at
// full width, with occupancy from stones+labels+paths alone.
function sheetRect(shot, layout, decoded, fails) {
  const hasSheet = Object.prototype.hasOwnProperty.call(layout, 'sheet');
  if (layout.sheet == null && (hasSheet || shot.id === '4-cup')) return null;
  let sheet = normBox(layout.sheet);
  if (!sheet) {
    if (layout.sheet != null) {
      fails.push(`${shot.id} blank-block sheet-malformed`);
      return null;
    }
    const top = layout.game && Number.isFinite(layout.game.top) ? layout.game.top : 150;
    const bottom = layout.game && Number.isFinite(layout.game.bottom) ? layout.game.bottom : 748;
    sheet = { l: 0, t: top, r: decoded.w, b: bottom };
  }
  sheet = {
    l: Math.max(0, sheet.l),
    t: Math.max(0, sheet.t),
    r: Math.min(decoded.w, sheet.r),
    b: Math.min(decoded.h, sheet.b),
  };
  if (!(sheet.r > sheet.l) || !(sheet.b > sheet.t)) {
    fails.push(`${shot.id} blank-block sheet-malformed`);
    return null;
  }
  return sheet;
}

// Everything recorded in the main view that makes a window non-empty:
// stones (disc -> box), labels, generic boxes (figures/house via
// noteBox), a standalone house box if recorded, and path points.
function occupancyBoxes(layout) {
  const main = layout.main || {};
  const boxes = [];
  const stones = Array.isArray(main.stones) ? main.stones : [];
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    if (stone && [stone.x, stone.y, stone.r].every(Number.isFinite) && stone.r > 0) {
      boxes.push({ l: stone.x - stone.r, t: stone.y - stone.r, r: stone.x + stone.r, b: stone.y + stone.r });
    }
  }
  pushBoxes(boxes, main.labels);
  pushBoxes(boxes, main.boxes);
  pushBoxes(boxes, [layout.house, layout.houseBox, main.house, main.houseBox]);
  const paths = main.paths && typeof main.paths === 'object' ? main.paths : {};
  const names = Object.keys(paths);
  for (let i = 0; i < names.length; i++) addPathBoxes(boxes, paths[names[i]]);
  return boxes;
}

function pushBoxes(boxes, list) {
  if (!Array.isArray(list)) return;
  for (let i = 0; i < list.length; i++) {
    const box = normBox(list[i]);
    if (box) boxes.push(box);
  }
}

// Sampled boxes around path points: one at every vertex plus interior
// samples every 10px along each segment, so a sparse polyline still
// occupies the windows its stroke crosses. Half-size 5 covers the
// widest recorded path stroke (10px flight line).
function addPathBoxes(boxes, pts) {
  if (!Array.isArray(pts)) return;
  const half = 5;
  let prev = null;
  for (let i = 0; i < pts.length; i++) {
    const pt = pointOf(pts[i]);
    if (!pt) {
      prev = null;
      continue;
    }
    boxes.push({ l: pt[0] - half, t: pt[1] - half, r: pt[0] + half, b: pt[1] + half });
    if (prev) {
      const dist = Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
      const steps = Math.max(1, Math.ceil(dist / 10));
      for (let step = 1; step < steps; step++) {
        const f = step / steps;
        const x = prev[0] + (pt[0] - prev[0]) * f;
        const y = prev[1] + (pt[1] - prev[1]) * f;
        boxes.push({ l: x - half, t: y - half, r: x + half, b: y + half });
      }
    }
    prev = pt;
  }
}

function pointOf(pt) {
  if (Array.isArray(pt) && [pt[0], pt[1]].every(Number.isFinite)) return [pt[0], pt[1]];
  if (pt && [pt.x, pt.y].every(Number.isFinite)) return [pt.x, pt.y];
  return null;
}

// Canonical { l, t, r, b } from { l, t, r, b }, { left, top, right,
// bottom }, { x, y, w, h } or [l, t, r, b]; null if non-finite/no area.
function normBox(box) {
  if (Array.isArray(box) && box.length >= 4 && box.slice(0, 4).every(Number.isFinite)) {
    return areaBox(box[0], box[1], box[2], box[3]);
  }
  if (!box || typeof box !== 'object') return null;
  if ([box.l, box.t, box.r, box.b].every(Number.isFinite)) return areaBox(box.l, box.t, box.r, box.b);
  if ([box.left, box.top, box.right, box.bottom].every(Number.isFinite)) {
    return areaBox(box.left, box.top, box.right, box.bottom);
  }
  if ([box.x, box.y, box.w, box.h].every(Number.isFinite)) {
    return areaBox(box.x, box.y, box.x + box.w, box.y + box.h);
  }
  return null;
}

function areaBox(l, t, r, b) {
  return r > l && b > t ? { l, t, r, b } : null;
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
