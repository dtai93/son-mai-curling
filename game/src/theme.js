import { PALETTE } from './config.js';

/** Screen coordinates recorded by the painters during a frame. */

let rec = null;

export function beginLayout(shot) {
  rec = {
    shot,
    thrower: null,
    game: { top: 150, bottom: 748 },
    // Explicit null (not absent) means "this scene has no sheet" (cup/title),
    // so shots-check skips its empty-block rule instead of using the
    // old-sidecar fallback. Painters with a sheet call noteSheet().
    sheet: null,
    main: { stones: [], labels: [], paths: {}, boxes: [] },
    strip: { stones: [], labels: [], boxes: [] },
    // v7-M6 F9/F10: every text() draw measured at paint time
    // ({ value, size, capH, x, y }); shots-check checkV7M6 gates
    // the drawn cap heights from these records, never constants.
    texts: [],
  };
}

// Record one measured text draw (theme.js text()). capH is the
// glyph ascent from ctx.measureText().actualBoundingBoxAscent
// (fallback size * 0.72 where the metric is unavailable). Draws
// outside a layout recording and degenerate records are dropped,
// same guard style as noteBox.
export function noteText(entry) {
  if (!rec || !entry) return;
  const value = entry.value == null ? '' : String(entry.value);
  const size = Number(entry.size);
  const capH = Number(entry.capH);
  const x = Number(entry.x);
  const y = Number(entry.y);
  if (!value || !(size > 0) || !(capH > 0)
    || !Number.isFinite(x) || !Number.isFinite(y)) return;
  rec.texts.push({
    value, size: round(size), capH: round(capH), x: round(x), y: round(y),
  });
}

export function noteThrower(team) {
  if (rec) rec.thrower = team;
}

export function noteGame(top, bottom) {
  if (rec) rec.game = { top, bottom };
}

// Sheet (ice) rectangle the empty-block rule is measured inside.
// Accepts { l, t, r, b } or { x, y, w, h }; recorded canonically as
// layout.sheet = { l, t, r, b }. noteSheet(null) clears it back to
// the no-sheet state. A degenerate/non-finite rect is ignored.
export function noteSheet(rect) {
  if (!rec) return;
  if (rect == null) {
    rec.sheet = null;
    return;
  }
  const box = boxOf(rect);
  if (box) rec.sheet = box;
}

export function noteStone(view, stone) {
  if (!rec || !stone) return;
  const bucket = view === 'strip' ? rec.strip.stones : rec.main.stones;
  bucket.push({
    team: stone.team === 'bach' ? 'bach' : 'hong',
    x: round(stone.x),
    y: round(stone.y),
    r: round(stone.r),
    moving: !!stone.moving,
    delivered: !!stone.delivered,
  });
}

export function noteLabel(view, box) {
  if (!rec || !box) return;
  const l = round(box.l);
  const t = round(box.t);
  const r = round(box.r);
  const b = round(box.b);
  if (!(r - l >= 2) || !(b - t >= 2)) return;
  const bucket = view === 'strip' ? rec.strip.labels : rec.main.labels;
  bucket.push({ l, t, r, b });
}

// Generic occupied box for anything that is not a stone/label/path:
// figures (sweepers, skip, thrower), the house rings, props.
// view is 'main' or 'strip'; box is { l, t, r, b } or { x, y, w, h },
// with an optional string kind (e.g. 'figure-skip', 'house') kept
// as-is. Numeric shoulderW / stoneD fields (the v6.3 figure
// recording contract: body 'figure-<role>', broom head
// 'figure-<role>-broom-head', shoulder 'figure-<role>-shoulder')
// are preserved alongside the box so the shoulder-ratio gate can
// read them from the sidecar. Recorded in layout.main.boxes /
// layout.strip.boxes. Boxes under 2px on either side are dropped,
// same guard as noteLabel.
export function noteBox(view, box) {
  if (!rec || !box) return;
  const norm = boxOf(box);
  if (!norm || norm.r - norm.l < 2 || norm.b - norm.t < 2) return;
  const bucket = view === 'strip' ? rec.strip.boxes : rec.main.boxes;
  if (typeof box.kind === 'string' && box.kind) norm.kind = box.kind;
  if (Number.isFinite(box.shoulderW) && box.shoulderW > 0) norm.shoulderW = round(box.shoulderW);
  if (Number.isFinite(box.stoneD) && box.stoneD > 0) norm.stoneD = round(box.stoneD);
  if (Number.isFinite(box.torsoLength) && box.torsoLength > 0) norm.torsoLength = round(box.torsoLength);
  if (Number.isFinite(box.waist) && box.waist > 0) norm.waist = round(box.waist);
  // v7-M6 F10 presence: a painter may record the box's
  // non-background pixel ratio (0..1, or 0..100 percent); kept
  // canonically as nonBgRatio so checkV7M6 can gate painted
  // presence, not just box geometry, when it is available.
  const nonBg = [box.nonBgRatio, box.nonBg, box.nonBackgroundRatio]
    .find((value) => Number.isFinite(value) && value >= 0);
  if (nonBg != null) {
    norm.nonBgRatio = round(nonBg > 1 ? nonBg / 100 : nonBg);
  }
  bucket.push(norm);
}

export function notePath(name, points) {
  if (!rec || !name || !points || points.length < 2) return;
  rec.main.paths[name] = points.map((p) => [round(p[0]), round(p[1])]);
}

export function finishLayout() {
  const out = rec;
  rec = null;
  return out;
}

// Canonical { l, t, r, b } (rounded like every other recorded coord)
// from { l, t, r, b }, { left, top, right, bottom } or { x, y, w, h }.
// Null when any needed value is non-finite or the box has no area.
function boxOf(box) {
  if (!box || typeof box !== 'object') return null;
  let l;
  let t;
  let r;
  let b;
  if ([box.l, box.t, box.r, box.b].every(Number.isFinite)) {
    l = box.l; t = box.t; r = box.r; b = box.b;
  } else if ([box.left, box.top, box.right, box.bottom].every(Number.isFinite)) {
    l = box.left; t = box.top; r = box.right; b = box.bottom;
  } else if ([box.x, box.y, box.w, box.h].every(Number.isFinite)) {
    l = box.x; t = box.y; r = box.x + box.w; b = box.y + box.h;
  } else {
    return null;
  }
  const out = { l: round(l), t: round(t), r: round(r), b: round(b) };
  return out.r > out.l && out.b > out.t ? out : null;
}

function round(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

/** Shared lacquer drawing. Colours are the v5 palette. */




export const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';

/** Label-box width. Shared by the painters and the shot audit so both agree. */
export function labelWidth(size, value) {
  const text = String(value == null ? '' : value);
  let em = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 32) em += 0.34;
    else if (c === 33 || c === 39 || c === 46 || c === 58 || c === 59 || c === 124 || c === 183) em += 0.36;
    else if (c >= 48 && c <= 57) em += 0.6;
    else if (c >= 65 && c <= 90) em += 0.72;
    else if (c >= 97 && c <= 122) em += 0.55;
    else em += 0.7;
  }
  return Math.ceil(size * em + 8);
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.stroke();
  roundRect(ctx, x + 5, y + 5, w - 10, h - 10, 7);
  ctx.lineWidth = 1;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
}

// v7-M6 F9 legend floor: the SWEPT/UNSWEPT and inlay legend labels
// are painted by render.js at 13px (cap height ~9px at cover
// scale, unreadable at x0.6); the spec wants legend cap height
// >= 13px, i.e. a 20px font (cap ~13.8-14.4px). Bump those exact
// labels here, the one text path every painter shares. The inlay
// chip box is sized for 13px text, so that label is condensed
// horizontally to the chip's inner width; cap height is kept.
const LEGEND_MIN_SIZE = 20;
const LEGEND_LABELS = new Set(['SWEPT', 'UNSWEPT']);
const INLAY_LEGEND_LABEL = 'X\u00c0 C\u1eea +GLIDE \u00b7 V\u1ece TR\u1ee8NG +CURL';
const INLAY_LEGEND_MAX_W = 212;

/** Draw text and record its measured cap height for the F9 gate:
 * capH = actualBoundingBoxAscent + actualBoundingBoxDescent
 * (real glyph height; baseline is 'top' so ascent alone is tiny), fallback size * 0.72 where
 * the metric is unavailable. Optional maxW condenses the draw
 * horizontally to fit (cap height unchanged) instead of
 * shrinking the font below its readability floor. */
export function text(ctx, value, x, y, size, color, align, weight, maxW) {
  const label = String(value == null ? '' : value);
  let px = size;
  let fitW = maxW;
  if (LEGEND_LABELS.has(label) || label === INLAY_LEGEND_LABEL) {
    px = Math.max(px, LEGEND_MIN_SIZE);
    if (label === INLAY_LEGEND_LABEL && !(fitW > 0)) fitW = INLAY_LEGEND_MAX_W;
  }
  ctx.font = `${weight || '700'} ${px}px ${SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'top';
  const metrics = ctx.measureText(label);
  const glyphH = metrics ? (metrics.actualBoundingBoxAscent || 0) + (metrics.actualBoundingBoxDescent || 0) : NaN;
  const capH = Number.isFinite(glyphH) && glyphH > px * 0.3 ? glyphH : px * 0.72;
  noteText({ value: label, size: px, capH, x, y });
  const width = metrics ? metrics.width : 0;
  if (fitW > 0 && width > fitW) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(fitW / width, 1);
    ctx.fillText(label, 0, y);
    ctx.restore();
  } else {
    ctx.fillText(label, x, y);
  }
}

export function pill(ctx, label, x, y, size, ink) {
  ctx.font = `700 ${size}px ${SANS}`;
  const w = labelWidth(size, label) + 14;
  const h = size + 8;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fill();
  text(ctx, label, x + 7, y + 3, size, ink || PALETTE.ink, 'left');
  return w;
}

export function ribbon(ctx, cx, y, label, size) {
  ctx.font = `700 ${size}px ${SANS}`;
  const tw = ctx.measureText(label).width;
  const w = tw + 36;
  const h = size + 16;
  const x = cx - w / 2;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.gold;
  ctx.stroke();
  text(ctx, label, cx, y + 7, size, PALETTE.ivory, 'center');
  return { x, y, w, h };
}

export function button(buttons, id, x, y, w, h) {
  if (buttons) buttons.push({ id, x, y, w, h });
}

/** Slide a rectangle off stones and other labels, staying inside bounds. */
export function avoidRect(x, y, w, h, boxes, bounds) {
  const list = boxes || [];
  const maxX = bounds.x + bounds.w - w;
  const maxY = bounds.y + bounds.h - h;
  let px = x;
  let py = y;
  for (let n = 0; n < 14; n++) {
    px = Math.max(bounds.x, Math.min(px, maxX));
    py = Math.max(bounds.y, Math.min(py, maxY));
    let hit = null;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (px < b.r - 0.5 && px + w > b.l + 0.5 && py < b.b - 0.5 && py + h > b.t + 0.5) {
        hit = b;
        break;
      }
    }
    if (!hit) return [px, py];
    const down = hit.b + 4;
    const up = hit.t - h - 4;
    if (down + h <= bounds.y + bounds.h) py = down;
    else if (up >= bounds.y) py = up;
    else px = hit.r + 4;
  }
  return [Math.max(bounds.x, Math.min(px, maxX)), Math.max(bounds.y, Math.min(py, maxY))];
}
