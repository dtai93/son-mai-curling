/** Shared lacquer drawing. Colours are the v5 palette. */

import { PALETTE } from './config.js';
import { noteText } from './layout-log.js';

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
