/** Shared lacquer drawing. Colours are the v5 palette. */

import { PALETTE } from './config.js';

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

export function text(ctx, value, x, y, size, color, align, weight) {
  ctx.font = `${weight || '700'} ${size}px ${SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(value, x, y);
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
