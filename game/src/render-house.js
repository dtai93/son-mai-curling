/** On-ice names for the house view. */

import { PALETTE, SHEET } from './config.js';
import { noteLabel } from './layout-log.js';
import { SANS, avoidRect, labelWidth, pill } from './theme.js';

function boundsOf(cam) {
  return { x: cam.rect.x + 8, y: cam.rect.y + 8, w: cam.rect.w - 16, h: cam.rect.h - 16 };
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
  const w = labelWidth(size, label) + 14;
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
  if (cam.v6) {
    paintV6Markings(ctx, cam, boxes);
    return;
  }
  const bounds = boundsOf(cam);
  const marks = [
    ['HOG', SHEET.hogX, -8],
    ['TEE', SHEET.teeX, -18],
    ['BACK', SHEET.backX, -16],
  ];
  const y = cam.rect.y + 36;
  const h = 23;
  for (let i = 0; i < marks.length; i++) {
    if (marks[i][1] < cam.xStart - 0.05 || marks[i][1] > cam.xEnd + 0.05) continue;
    const label = marks[i][0];
    const [sx] = cam.toScreen(marks[i][1], 0);
    const w = labelWidth(15, label) + 14;
    let x = Math.max(bounds.x, Math.min(sx + marks[i][2], bounds.x + bounds.w - w));
    for (let n = 0; n < 6; n++) {
      let blocked = null;
      const list = boxes || [];
      for (let b = 0; b < list.length; b++) {
        const box = list[b];
        if (x < box.r + 4 && x + w > box.l - 4 && y < box.b && y + h > box.t) blocked = box;
      }
      if (!blocked) break;
      x = Math.min(bounds.x + bounds.w - w, blocked.r + 6);
    }
    if (x < bounds.x || x + w > bounds.x + bounds.w + 1) continue;
    if (hits(x, y, w, h, boxes)) continue;
    pill(ctx, label, x, y, 15, PALETTE.ink);
    const box = { l: x, t: y, r: x + w, b: y + h };
    if (boxes) boxes.push(box);
    noteLabel('main', box);
  }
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

/** V6 markings: HACK / HOG / FGZ / HOG / TEE / BACK as small pills in the
 * top or bottom ice margin, whichever slot is clear of stones and labels
 * already placed (pill, call card, aim overlay, figures). */
function paintV6Markings(ctx, cam, boxes) {
  const size = 14;
  const h = 24;
  const marks = [
    ['HACK', SHEET.hackX],
    ['HOG', SHEET.nearHogX],
    ['HOG', SHEET.hogX],
    ['FGZ', (SHEET.hogX + SHEET.teeX - SHEET.houseR) / 2],
    ['TEE', SHEET.teeX],
    ['BACK', SHEET.backX],
  ];
  const topY = cam.rect.y + 8;
  const botY = cam.rect.y + cam.rect.h - h - 8;
  for (const [label, wx] of marks) {
    const w = labelWidth(size, label) + 14;
    const sx = cam.toScreen(wx, 0)[0];
    const baseX = Math.max(cam.rect.x + 8, Math.min(sx - w / 2, cam.rect.x + cam.rect.w - w - 8));
    // Bottom margin first, then top, nudging sideways before giving up.
    let chosen = null;
    const slots = [[botY, 0], [topY, 0]];
    for (const dx of [-46, 46, -92, 92, -138, 138]) slots.push([botY, dx], [topY, dx]);
    for (const [y, dx] of slots) {
      const x = Math.max(cam.rect.x + 8, Math.min(baseX + dx, cam.rect.x + cam.rect.w - w - 8));
      if (!hits(x, y, w, h, boxes)) { chosen = [x, y]; break; }
    }
    if (!chosen) continue;
    pill(ctx, label, chosen[0], chosen[1], size, PALETTE.ink);
    const box = { l: chosen[0], t: chosen[1], r: chosen[0] + w, b: chosen[1] + h };
    if (boxes) boxes.push(box);
    noteLabel('main', box);
  }
}
