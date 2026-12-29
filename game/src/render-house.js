/** On-ice names for the house view. */

import { PALETTE, SHEET } from './config.js';
import { SANS, avoidRect, pill } from './theme.js';

function boundsOf(cam) {
  return { x: cam.rect.x + 6, y: cam.rect.y + 58, w: cam.rect.w - 12, h: cam.rect.h - 76 };
}

function hits(x, y, w, h, boxes) {
  const list = boxes || [];
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (x < b.r - 0.5 && x + w > b.l + 0.5 && y < b.b - 0.5 && y + h > b.t + 0.5) return true;
  }
  return false;
}

function putPill(ctx, label, x, y, size, boxes, bounds) {
  const slots = [[x, y]];
  putPillSlots(ctx, label, slots, size, boxes, bounds);
}

function putPillSlots(ctx, label, slots, size, boxes, bounds) {
  ctx.font = `700 ${size}px ${SANS}`;
  const w = ctx.measureText(label).width + 14;
  const h = size + 8;
  let chosen = null;
  for (let i = 0; i < slots.length; i++) {
    const px = Math.max(bounds.x, Math.min(slots[i][0], bounds.x + bounds.w - w));
    const py = Math.max(bounds.y, Math.min(slots[i][1], bounds.y + bounds.h - h));
    if (!hits(px, py, w, h, boxes)) {
      chosen = [px, py];
      break;
    }
  }
  if (!chosen) chosen = avoidRect(slots[0][0], slots[0][1], w, h, boxes, bounds);
  pill(ctx, label, chosen[0], chosen[1], size, PALETTE.ink);
  if (boxes) boxes.push({ l: chosen[0], t: chosen[1], r: chosen[0] + w, b: chosen[1] + h });
}

export function paintIceLabels(ctx, cam, boxes) {
  const bounds = boundsOf(cam);
  const marks = [
    ['HOG LINE', SHEET.hogX, -8],
    ['FREE GUARD ZONE', (SHEET.hogX + SHEET.teeX) * 0.5, -70],
    ['TEE LINE', SHEET.teeX, -36],
  ];
  for (let i = 0; i < marks.length; i++) {
    const [sx] = cam.toScreen(marks[i][1], 0);
    putPill(ctx, marks[i][0], sx + marks[i][2], bounds.y, 15, boxes, bounds);
  }
  ctx.font = `700 15px ${SANS}`;
  const backW = ctx.measureText('BACK LINE').width + 14;
  const [backSx] = cam.toScreen(SHEET.backX, 0);
  const backX = Math.max(bounds.x, Math.min(backSx - backW + 8, bounds.x + bounds.w - backW));
  pill(ctx, 'BACK LINE', backX, bounds.y, 15, PALETTE.ink);
  if (boxes) boxes.push({ l: backX, t: bounds.y, r: backX + backW, b: bounds.y + 23 });
  const [bx, by] = cam.toScreen(SHEET.teeX, 0);
  putPillSlots(ctx, 'BUTTON', [
    [bx + 34, by - 86],
    [bx - 86, by - 78],
    [bx + 46, by + 6],
    [bx - 24, by + 62],
  ], 15, boxes, bounds);
}

export function paintFullLabels(ctx, cam, boxes) {
  const bounds = boundsOf(cam);
  const marks = [
    ['HACK', SHEET.hackX],
    ['HOG LINE', SHEET.nearHogX],
    ['HOG LINE', SHEET.hogX],
    ['TEE', SHEET.teeX],
    ['BACK LINE', SHEET.backX],
  ];
  const y = bounds.y;
  const placed = marks.map((mark) => {
    const [sx] = cam.toScreen(mark[1], 0);
    return { label: mark[0], sx };
  }).filter((mark) => mark.sx >= cam.rect.x - 8 && mark.sx <= cam.rect.x + cam.rect.w + 8).sort((a, b) => b.sx - a.sx);
  for (let i = 0; i < placed.length; i++) {
    ctx.font = `700 16px ${SANS}`;
    const label = placed[i].label;
    const w = ctx.measureText(label).width + 14;
    const h = 24;
    let x = Math.max(bounds.x, Math.min(placed[i].sx - 24, bounds.x + bounds.w - w));
    for (let n = 0; n < 18 && hits(x, y, w, h, boxes); n++) x = Math.max(bounds.x, x - 14);
    pill(ctx, label, x, y, 16, PALETTE.ink);
    if (boxes) boxes.push({ l: x, t: y, r: x + w, b: y + h });
  }
}
