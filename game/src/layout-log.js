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
