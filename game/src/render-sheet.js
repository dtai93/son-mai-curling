/** Sheet cameras and the ice bed. Cover/aim use one unified full-width
 * hack-to-house sheet (v6); replay keeps its close house camera. */

import { PALETTE, SHEET } from './config.js';
import { noteBox, noteLabel, noteSheet, noteStone } from './layout-log.js';
import { paintCrowd } from './render-players.js';
import { SANS, roundRect } from './theme.js';

/** V6 unified sheet: hack to back board across the full 1280 width.
 * Gentle horizontal compression only: world x maps through piecewise-linear
 * knots (mid-sheet compressed, house end opened up), while world y uses a
 * single scale (112 px/m) so the house and stones draw as true circles in
 * screen space: house diameter 2*1.829*112 = 410px centred (1038, 361)
 * on the cover, stone radius ~31px.
 * cam.ppm is the y (circle) scale; cam.ppmX is the mean x scale. */
const V6_KNOTS = [
  [0.4, 14], [1.22, 54], [7.55, 258], [16, 470], [24, 650],
  [29.62, 792], [32.4, 884], [34.19, 936], [36.02, 1038],
  [37.85, 1140], [38.62, 1183], [39.4, 1226],
];
export function fullSheetCamera(rect) {
  const midY = rect.y + rect.h / 2;
  const cam = {
    ppm: V6_PPM_Y,
    ppmX: 33,
    ppmY: V6_PPM_Y,
    x0: V6_KNOTS[0][1],
    midY,
    xStart: V6_KNOTS[0][0],
    xEnd: V6_KNOTS[V6_KNOTS.length - 1][0],
    rect,
    v6: true,
    fillIce: true,
    stoneDraw: 0.95,
    toScreen(x, y) {
      return [v6ScreenX(x), midY - y * V6_PPM_Y];
    },
    toWorld(sx, sy) {
      return [v6WorldX(sx), (midY - sy) / V6_PPM_Y];
    },
  };
  return cam;
}

export const V6_PPM_Y = 112;

function v6ScreenX(x) {
  const knots = V6_KNOTS;
  if (x <= knots[0][0]) {
    const slope = (knots[1][1] - knots[0][1]) / (knots[1][0] - knots[0][0]);
    return knots[0][1] + (x - knots[0][0]) * slope;
  }
  for (let i = 1; i < knots.length; i++) {
    if (x <= knots[i][0]) {
      const a = knots[i - 1];
      const b = knots[i];
      return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    }
  }
  const a = knots[knots.length - 2];
  const b = knots[knots.length - 1];
  return b[1] + ((b[1] - a[1]) / (b[0] - a[0])) * (x - b[0]);
}

function v6WorldX(sx) {
  const knots = V6_KNOTS;
  if (sx <= knots[0][1]) {
    const slope = (knots[1][0] - knots[0][0]) / (knots[1][1] - knots[0][1]);
    return knots[0][0] + (sx - knots[0][1]) * slope;
  }
  for (let i = 1; i < knots.length; i++) {
    if (sx <= knots[i][1]) {
      const a = knots[i - 1];
      const b = knots[i];
      return a[0] + ((b[0] - a[0]) * (sx - a[1])) / (b[1] - a[1]);
    }
  }
  const a = knots[knots.length - 2];
  const b = knots[knots.length - 1];
  return b[0] + ((b[0] - a[0]) / (b[1] - a[1])) * (sx - b[1]);
}


/** v7-M2 hall art (optional): art = { iceTint, crowd }. iceTint is a
 * CSS colour (or { color, alpha } / gradient stops); crowd is a colour
 * list cycled over the figures/flags/lanterns, or an object naming any
 * of bg/dark/tones/flags/lanterns/trim. Undefined art/palette paints
 * exactly the pre-M2 colours, so existing callers are unchanged. */
function colorList(value) {
  if (typeof value === 'string' && value) return [value];
  if (Array.isArray(value)) return value.filter((c) => typeof c === 'string' && c);
  return [];
}

function firstColor(...values) {
  for (const value of values) if (typeof value === 'string' && value) return value;
  return null;
}

function resolveCrowdPalette(palette) {
  if (!palette) return null;
  if (typeof palette === 'string' || Array.isArray(palette)) {
    const colors = colorList(palette);
    return colors.length ? { tones: colors, flags: colors, lanterns: colors } : null;
  }
  if (typeof palette !== 'object') return null;
  const generic = colorList(palette.colors || palette.palette);
  const tones = colorList(palette.tones || palette.people || palette.figures
    || palette.clothes || palette.clothing || palette.heads || palette.skin);
  const flags = [...colorList(palette.flags || palette.flag),
    ...colorList(palette.accents || palette.accent),
    ...colorList(palette.accent2 || palette.secondary)];
  const lanterns = colorList(palette.lanterns || palette.lantern
    || palette.lights || palette.glow);
  const resolved = {
    bg: firstColor(palette.bg, palette.background, palette.base, palette.band, palette.wall),
    dark: firstColor(palette.dark, palette.shadow, palette.edge, palette.baseDark),
    tones: tones.length ? tones : generic,
    flags: flags.length ? flags : generic,
    lanterns: lanterns.length ? lanterns : generic,
    trim: firstColor(palette.trim, palette.gold, palette.outline, palette.lanternTrim),
  };
  const any = resolved.bg || resolved.dark || resolved.trim
    || resolved.tones.length || resolved.flags.length || resolved.lanterns.length;
  return any ? resolved : null;
}

function paletteAt(colors, i, fallback) {
  if (!colors || !colors.length) return fallback;
  return colors[((i % colors.length) + colors.length) % colors.length];
}

function colorLuminance(color) {
  if (typeof color !== 'string') return null;
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  let rgb = null;
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  } else {
    const m = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (m) rgb = [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  if (!rgb) return null;
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
}

/** Subtle ice tint wash, painted over the ice base but UNDER pebble,
 * rings, rules and markings so they stay fully readable. A pale tint
 * can wash stronger and stay bright; a saturated/dark tint is capped
 * low so the ice never muddies. */
function paintIceTint(ctx, art, x, y, w, h) {
  if (!art || typeof art !== 'object' || w <= 0 || h <= 0) return;
  const tint = art.iceTint;
  let colors = colorList(tint);
  let alpha = null;
  if (tint && typeof tint === 'object' && !Array.isArray(tint)) {
    colors = colorList(tint.colors || tint.gradient || tint.stops);
    const single = firstColor(tint.color, tint.base, tint.overlay, tint.tint);
    if (!colors.length && single) colors = [single];
    if (typeof tint.alpha === 'number') alpha = tint.alpha;
    else if (typeof tint.opacity === 'number') alpha = tint.opacity;
  }
  if (!colors.length) return;
  ctx.save();
  if (alpha != null && Number.isFinite(alpha)) {
    ctx.globalAlpha = Math.max(0, Math.min(0.25, alpha));
  } else {
    const lum = colorLuminance(colors[0]);
    ctx.globalAlpha = lum == null ? 0.12
      : Math.min(0.45, Math.max(0.07, (lum - 0.15) * 0.55));
  }
  if (colors.length > 1) {
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    colors.forEach((color, i) => grad.addColorStop(i / (colors.length - 1), color));
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = colors[0];
  }
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Compact crowd strip (~26px): heads, shoulders, flags, lanterns.
 * Optional crowd palette (art.crowd) recolours bg/figures/flags/lanterns. */
export function paintCrowdBand(ctx, rect, palette) {
  const crowd = resolveCrowdPalette(palette);
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  ctx.fillStyle = (crowd && crowd.bg) || '#8C3A22';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.fillStyle = (crowd && crowd.dark) || '#5A1410';
  ctx.fillRect(rect.x, rect.y + rect.h - 4, rect.w, 4);
  const n = 64;
  let flagIndex = 0;
  for (let i = 0; i < n; i++) {
    const x = rect.x + 12 + ((rect.w - 24) * i) / (n - 1);
    const raised = i % 3 === 0;
    const tone = paletteAt(crowd && crowd.tones, i, i % 2 === 0 ? '#C46A45' : '#E2B07A');
    const hy = rect.y + (raised ? 9 : 12);
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(x, hy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 5, hy + 4, 10, rect.h - (hy - rect.y) - 2);
    if (raised) {
      ctx.strokeStyle = tone;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 4, hy + 6);
      ctx.lineTo(x - 8, hy - 5);
      ctx.moveTo(x + 4, hy + 6);
      ctx.lineTo(x + 8, hy - 5);
      ctx.stroke();
    }
    if (i % 8 === 2 || i % 8 === 6) {
      ctx.fillStyle = paletteAt(crowd && crowd.flags, flagIndex++,
        i % 8 === 2 ? '#D7263D' : '#1FA88B');
      ctx.fillRect(x + 6, rect.y + 2, 11, 6);
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = rect.x + 64 + i * ((rect.w - 128) / 9);
    ctx.fillStyle = paletteAt(crowd && crowd.lanterns, i, i % 2 === 0 ? '#F2D16B' : '#D7263D');
    ctx.beginPath();
    ctx.ellipse(x, rect.y + 7, 6, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = (crowd && crowd.trim) || '#C9A227';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

export function houseCamera(rect, focusX, drop) {
  // Far enough back that the real curled trace, not only its straight tail, is on screen.
  const xLeft = 27.9;
  const xRight = SHEET.backX + 1.8;
  const padL = 12;
  const padR = 28;
  const span = xRight - xLeft;
  const ppm = (rect.w - padL - padR) / span;
  let x0 = rect.x + padL;
  if (focusX != null) x0 = rect.x + rect.w / 2 - (focusX - xLeft) * ppm;
  const midY = rect.y + rect.h / 2 + (drop || 0);
  const cam = makeCam(ppm, x0, midY, xLeft, xRight, rect);
  cam.fillIce = true;
  cam.stoneDraw = 1.15;
  return cam;
}

/** Hack through the back line, isotropic, top of the sheet just under the aim ribbon. */
export function fullCamera(rect) {
  const inset = 6;
  const xStart = SHEET.hackX - 0.35;
  const xEnd = SHEET.backX + 0.15;
  const ppm = (rect.w - inset * 2) / (xEnd - xStart);
  const sheetTop = rect.y + 56;
  const midY = sheetTop + SHEET.halfWidth * ppm;
  const cam = makeCam(ppm, rect.x + inset, midY, xStart, xEnd, rect);
  cam.fillIce = false;
  return cam;
}

/** Zoomed replay house, centred in the ice rect at 65% of its width
 * (520 px of 800, a true circle at 142 px/m) with the end board 1.8 m
 * behind the back line at the right edge. One isotropic scale cannot
 * do all three in 800 px, so world x runs through piecewise knots like
 * the v6 sheet: the approach (hog to house front) and the run behind
 * the back line compress, while the house band itself (front to back,
 * where every stone, ghost and impact sits) stays at the true circle
 * scale. No empty slab: house box 150..670 of 10..810, approach and
 * board fill both flanks, and every 200x150 window meets the house. */
export function replayCamera(rect) {
  const board = 22;
  const ppm = (rect.w * 0.65) / (SHEET.houseR * 2);
  const cx = rect.x + rect.w / 2;
  const midY = rect.y + rect.h / 2;
  const knots = [
    [SHEET.hogX, rect.x],
    [SHEET.teeX - SHEET.houseR, cx - SHEET.houseR * ppm],
    [SHEET.teeX + SHEET.houseR, cx + SHEET.houseR * ppm],
    [SHEET.backX + 1.8, rect.x + rect.w - board],
  ];
  const cam = {
    ppm,
    ppmX: ppm,
    ppmY: ppm,
    x0: rect.x,
    midY,
    xStart: knots[0][0],
    xEnd: knots[knots.length - 1][0],
    rect,
    fillIce: true,
    board,
    stoneDraw: 1,
    toScreen(x, y) {
      return [knotMap(knots, x, 0, 1), midY - y * ppm];
    },
    toWorld(sx, sy) {
      return [knotMap(knots, sx, 1, 0), (midY - sy) / ppm];
    },
  };
  return cam;
}

function knotMap(knots, value, from, to) {
  if (value <= knots[0][from]) {
    const a = knots[0];
    const b = knots[1];
    return a[to] + ((value - a[from]) * (b[to] - a[to])) / (b[from] - a[from]);
  }
  for (let i = 1; i < knots.length; i++) {
    if (value <= knots[i][from]) {
      const a = knots[i - 1];
      const b = knots[i];
      return a[to] + ((value - a[from]) * (b[to] - a[to])) / (b[from] - a[from]);
    }
  }
  const a = knots[knots.length - 2];
  const b = knots[knots.length - 1];
  return b[to] + ((value - b[from]) * (b[to] - a[to])) / (b[from] - a[from]);
}

function makeCam(ppmX, x0, midY, xStart, xEnd, rect, ppmY) {
  const py = ppmY || ppmX;
  return {
    ppm: py,
    ppmX,
    ppmY: py,
    x0,
    midY,
    xStart,
    xEnd,
    rect,
    toScreen(x, y) {
      return [x0 + (x - xStart) * ppmX, midY - y * py];
    },
    toWorld(sx, sy) {
      return [xStart + (sx - x0) / ppmX, (midY - sy) / py];
    },
  };
}

export function paintIceBed(ctx, cam, state, detailed, art) {
  if (cam.v6) return paintV6Bed(ctx, cam, state, art);
  const rect = cam.rect;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  if (cam.fillIce) {
    ctx.fillStyle = PALETTE.ivory;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  } else {
    paintLetterbox(ctx, cam, rect, art && art.crowd);
  }
  const marks = paintBed(ctx, cam, state, detailed, art);
  ctx.restore();
  return marks;
}

/** Cover crowd band in the space the isotropic sheet does not reach. */
function paintLetterbox(ctx, cam, rect, palette) {
  const top = cam.toScreen(0, SHEET.halfWidth)[1];
  const bot = cam.toScreen(0, -SHEET.halfWidth)[1];
  if (top > rect.y) paintCrowdRows(ctx, rect.x, rect.y, rect.w, top - rect.y, palette);
  if (bot < rect.y + rect.h) paintCrowdRows(ctx, rect.x, bot, rect.w, rect.y + rect.h - bot, palette);
}

function paintCrowdRows(ctx, x, y, w, h, palette) {
  const row = 40;
  const crowd = resolveCrowdPalette(palette);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let yy = y; yy < y + h; yy += row) {
    // No palette: the original paintCrowd, byte-for-byte. With a hall
    // palette, the same row geometry recoloured (paintCrowd itself
    // takes no palette, so the row is painted here).
    if (crowd) paintCrowdRow(ctx, { x, y: yy, w, h: row }, crowd);
    else paintCrowd(ctx, { x, y: yy, w, h: row });
  }
  ctx.restore();
}

/** One 40px crowd row, geometry mirroring render-players paintCrowd
 * (42 figures, flags, lanterns) in the hall crowd palette. */
function paintCrowdRow(ctx, rect, crowd) {
  ctx.fillStyle = crowd.bg || '#8C3A22';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  const n = 42;
  let flagIndex = 0;
  for (let i = 0; i < n; i++) {
    const x = rect.x + 16 + ((rect.w - 32) * i) / (n - 1);
    const raised = i % 3 === 0;
    const tone = paletteAt(crowd.tones, i, i % 2 === 0 ? '#C46A45' : '#E2B07A');
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(x, rect.y + (raised ? 14 : 18), 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 5, rect.y + (raised ? 18 : 22), 10, raised ? 16 : 14);
    if (raised) {
      ctx.strokeStyle = tone;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 4, rect.y + 20);
      ctx.lineTo(x - 8, rect.y + 8);
      ctx.moveTo(x + 4, rect.y + 20);
      ctx.lineTo(x + 8, rect.y + 8);
      ctx.stroke();
    }
    if (i % 7 === 2 || i % 7 === 5) {
      const fx = x + 8;
      const fy = rect.y + 8;
      ctx.strokeStyle = crowd.trim || '#F2D16B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx, fy + 16);
      ctx.stroke();
      ctx.fillStyle = paletteAt(crowd.flags, flagIndex++,
        i % 7 === 2 ? '#D7263D' : '#1FA88B');
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 12, fy + 4);
      ctx.lineTo(fx, fy + 8);
      ctx.fill();
    }
  }
  for (let i = 0; i < 8; i++) {
    const x = rect.x + 70 + i * ((rect.w - 140) / 7);
    ctx.fillStyle = paletteAt(crowd.lanterns, i, x % 140 < 70 ? '#F2D16B' : '#D7263D');
    ctx.beginPath();
    ctx.ellipse(x, rect.y + 14, 8, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = crowd.trim || PALETTE.gold;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = crowd.dark || '#7A1712';
    ctx.fillRect(x - 2, rect.y + 4, 4, 4);
  }
}

function paintBed(ctx, cam, state, detailed, art) {
  const rect = cam.rect;
  let left;
  let right;
  let y;
  let h;
  if (cam.fillIce) {
    left = rect.x;
    right = rect.x + rect.w;
    y = rect.y;
    h = rect.h;
  } else {
    const top = cam.toScreen(0, SHEET.halfWidth);
    const bot = cam.toScreen(0, -SHEET.halfWidth);
    left = cam.toScreen(cam.xStart, 0)[0];
    right = cam.toScreen(cam.xEnd, 0)[0];
    y = top[1];
    h = bot[1] - top[1];
  }
  if (cam.fillIce) {
    const sheetTop = cam.toScreen(0, SHEET.halfWidth)[1];
    const sheetBot = cam.toScreen(0, -SHEET.halfWidth)[1];
    if (sheetTop - y >= 30) paintCrowdRows(ctx, left, y, right - left, sheetTop - y, art && art.crowd);
    if (y + h - sheetBot >= 30) paintCrowdRows(ctx, left, sheetBot, right - left, y + h - sheetBot, art && art.crowd);
    const grad = ctx.createLinearGradient(left, 0, right, 0);
    grad.addColorStop(0, '#EEF4F8');
    grad.addColorStop(1, '#F7FAFC');
    ctx.fillStyle = grad;
    ctx.fillRect(left, Math.max(y, sheetTop), right - left, Math.min(y + h, sheetBot) - Math.max(y, sheetTop));
    paintIceTint(ctx, art, left, Math.max(y, sheetTop), right - left,
      Math.min(y + h, sheetBot) - Math.max(y, sheetTop));
  } else {
    ctx.fillStyle = '#F3F8FB';
    ctx.fillRect(left, y, right - left, h);
    paintIceTint(ctx, art, left, y, right - left, h);
  }
  if (detailed) paintPebble(ctx, left, y, right - left, h, (state.seed || 1) + 3);
  const board = 6;
  ctx.fillStyle = PALETTE.lacquer;
  ctx.fillRect(left, y, right - left, board);
  ctx.fillRect(left, y + h - board, right - left, board);
  ctx.fillStyle = PALETTE.gold;
  const dots = Math.max(10, Math.round((right - left) / 80));
  for (let i = 0; i < dots; i++) {
    const x = left + ((right - left) * (i + 0.5)) / dots;
    ctx.beginPath();
    ctx.arc(x, y + board / 2, 1.5, 0, Math.PI * 2);
    ctx.arc(x, y + h - board / 2, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (cam.board) {
    const woodX = rect.x + rect.w - cam.board;
    const wood = ctx.createLinearGradient(woodX, y, woodX + cam.board, y);
    wood.addColorStop(0, '#5A3A28');
    wood.addColorStop(0.45, '#3A2418');
    wood.addColorStop(1, '#1C100C');
    ctx.fillStyle = wood;
    ctx.fillRect(woodX, y, cam.board, h);
    ctx.fillStyle = '#C9A227';
    ctx.fillRect(woodX, y, 3, h);
  }
  if (detailed && cam.fillIce) {
    const sheetTop = cam.toScreen(0, SHEET.halfWidth)[1];
    const sheetBot = cam.toScreen(0, -SHEET.halfWidth)[1];
    noteSheet({ l: rect.x, t: rect.y, r: rect.x + rect.w, b: rect.y + rect.h });
    const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
    const hr = SHEET.houseR * cam.ppm;
    noteBox('main', { l: hx - hr, t: hy - hr, r: hx + hr, b: hy + hr, kind: 'house' });
  }
  paintRings(ctx, cam);
  paintRules(ctx, cam);
  if (!detailed) return [];
  // TEE / BACK tucked at the bottom ice edge, clear of the exit arrows.
  return paintMarkings(ctx, cam, [['TEE', SHEET.teeX], ['BACK', SHEET.backX]], rect.y + rect.h - 22);
}

/** V6 ice: one pale sheet the full width, no ruled lines, no FGZ fill.
 * Only the real markings: hack, hog lines, FGZ ticks, tee, back, end board. */
function paintV6Bed(ctx, cam, state, art) {
  const rect = cam.rect;
  const top = cam.toScreen(0, SHEET.halfWidth)[1];
  const bot = cam.toScreen(0, -SHEET.halfWidth)[1];
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  const grad = ctx.createLinearGradient(rect.x, 0, rect.x + rect.w, 0);
  grad.addColorStop(0, '#EEF5FA');
  grad.addColorStop(1, '#F9FCFE');
  ctx.fillStyle = grad;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  paintIceTint(ctx, art, rect.x, rect.y, rect.w, rect.h);
  paintPebble(ctx, rect.x, rect.y, rect.w, rect.h, (state.seed || 1) + 3);
  // Red lacquer sideboards with gold studs, flush against the crowd
  // bands at both ice edges: zero white dead-zone margin.
  for (const edgeY of [rect.y, rect.y + rect.h - 8]) {
    ctx.fillStyle = PALETTE.lacquer;
    ctx.fillRect(rect.x, edgeY, rect.w, 8);
    ctx.fillStyle = PALETTE.gold;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      ctx.arc(rect.x + ((rect.w * (i + 0.5)) / 24), edgeY + 4, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  paintRings(ctx, cam);
  paintV6Rules(ctx, cam, top, bot);
  // Hack: two footholds on the centre line.
  const [hackX, hackY] = cam.toScreen(SHEET.hackX, 0);
  ctx.fillStyle = '#3A2418';
  for (const sgn of [-1, 1]) {
    roundRect(ctx, hackX - 5, hackY + sgn * 16 - 11, 10, 22, 3);
    ctx.fill();
  }
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(hackX - 5, hackY - 27, 10, 22);
  ctx.strokeRect(hackX - 5, hackY + 5, 10, 22);
  noteBox('main', { l: hackX - 7, t: hackY - 29, r: hackX + 7, b: hackY + 29, kind: 'hack' });
  // End board behind the house, screen-space at the right edge.
  const boardX = rect.x + rect.w - 34;
  const wood = ctx.createLinearGradient(boardX, 0, boardX + 22, 0);
  wood.addColorStop(0, '#5A3A28');
  wood.addColorStop(0.45, '#3A2418');
  wood.addColorStop(1, '#1C100C');
  ctx.fillStyle = wood;
  ctx.fillRect(boardX, top - 4, 22, bot - top + 8);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(boardX, top - 4, 3, bot - top + 8);
  noteBox('main', { l: boardX, t: top - 4, r: boardX + 22, b: bot + 4, kind: 'board' });
  const marks = paintMarkings(ctx, cam, [
    ['HACK', SHEET.hackX], ['HOG', SHEET.nearHogX], ['HOG', SHEET.hogX],
    ['FGZ', (SHEET.hogX + SHEET.teeX - SHEET.houseR) / 2],
    ['TEE', SHEET.teeX], ['BACK', SHEET.backX],
  ], rect.y + rect.h - 24);
  ctx.restore();
  noteSheet({ l: rect.x, t: rect.y, r: rect.x + rect.w, b: rect.y + rect.h });
  const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
  const hr = SHEET.houseR * cam.ppmY;
  noteBox('main', { l: hx - hr, t: hy - hr, r: hx + hr, b: hy + hr, kind: 'house' });
  return marks;
}

/** Sheet markings tucked inside the bottom ice edge (cover y=616):
 * 13px bold #1E2D46, recorded as labels plus kind label-<name> boxes. */
function paintMarkings(ctx, cam, marks, y) {
  const out = [];
  ctx.save();
  ctx.font = `700 13px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#1E2D46';
  for (const [label, wx] of marks) {
    const w = ctx.measureText(label).width;
    const sx = cam.toScreen(wx, 0)[0];
    const x = Math.max(cam.rect.x + 4, Math.min(sx - w / 2, cam.rect.x + cam.rect.w - w - 4));
    ctx.fillText(label, x + w / 2, y);
    const box = { l: x, t: y, r: x + w, b: y + 16 };
    noteLabel('main', box);
    noteBox('main', { ...box, kind: `label-${label.toLowerCase()}` });
    noteBox('main', { ...box, kind: `${label.toLowerCase()}-label` });
    out.push(box);
  }
  ctx.restore();
  return out;
}

function paintV6Rules(ctx, cam, top, bot) {
  const sideTop = cam.toScreen(0, SHEET.sideLine)[1];
  const sideBot = cam.toScreen(0, -SHEET.sideLine)[1];
  const midY = cam.midY;
  // Centre line, faint and dashed so the ice stays clean.
  ctx.save();
  ctx.setLineDash([16, 12]);
  ctx.strokeStyle = 'rgba(15, 47, 102, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cam.rect.x + 6, midY);
  ctx.lineTo(cam.toScreen(SHEET.backX, 0)[0], midY);
  ctx.stroke();
  ctx.setLineDash([]);
  // Side lines.
  ctx.strokeStyle = 'rgba(15, 47, 102, 0.4)';
  ctx.lineWidth = 2;
  for (const y of [sideTop, sideBot]) {
    ctx.beginPath();
    ctx.moveTo(cam.rect.x + 6, y);
    ctx.lineTo(cam.toScreen(SHEET.backX, 0)[0], y);
    ctx.stroke();
  }
  // Hog lines (near + far), tee line, back line: real markings only.
  const marks = [
    [SHEET.nearHogX, PALETTE.lacquer, 4],
    [SHEET.hogX, PALETTE.lacquer, 4],
    [SHEET.teeX, 'rgba(15, 47, 102, 0.55)', 2.5],
    [SHEET.backX, PALETTE.ink, 3.5],
  ];
  for (const [wx, color, width] of marks) {
    const x = cam.toScreen(wx, 0)[0];
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, sideTop);
    ctx.lineTo(x, sideBot);
    ctx.stroke();
  }
  // FGZ corner ticks between far hog and house front; no filled zone.
  const fgzL = cam.toScreen(SHEET.hogX, 0)[0];
  const fgzR = cam.toScreen(SHEET.teeX - SHEET.houseR, 0)[0];
  ctx.strokeStyle = 'rgba(31, 95, 191, 0.65)';
  ctx.lineWidth = 3;
  for (const [x, dir] of [[fgzL, 1], [fgzR, -1]]) {
    for (const y of [sideTop, sideBot]) {
      ctx.beginPath();
      ctx.moveTo(x, y + (y === sideTop ? 18 : -18));
      ctx.lineTo(x, y);
      ctx.lineTo(x + dir * 22, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function paintRings(ctx, cam) {
  paintHouse(ctx, cam, SHEET.teeX);
}

function paintHouse(ctx, cam, teeX) {
  const [cx, cy] = cam.toScreen(teeX, 0);
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue],
    [SHEET.ring8, PALETTE.houseWhite],
    [SHEET.ring4, PALETTE.houseRed],
    [SHEET.buttonR, PALETTE.white],
  ];
  const scale = cam.ppm;
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, rings[i][0] * scale, 0, Math.PI * 2);
    ctx.fillStyle = rings[i][1];
    ctx.fill();
    ctx.lineWidth = Math.max(1, scale * 0.015);
    ctx.strokeStyle = PALETTE.houseLine;
    ctx.stroke();
  }
}

function paintRules(ctx, cam) {
  ctx.strokeStyle = 'rgba(15, 47, 102, 0.45)';
  ctx.lineWidth = Math.max(1.5, cam.ppm * 0.018);
  const x0 = cam.xStart;
  const x1 = Math.min(cam.xEnd, SHEET.backX);
  along(ctx, cam, x0, x1, 0);
  along(ctx, cam, x0, x1, SHEET.sideLine);
  along(ctx, cam, x0, x1, -SHEET.sideLine);
  ctx.strokeStyle = PALETTE.lacquer;
  ctx.lineWidth = Math.max(1.5, cam.ppm * 0.02);
  rule(ctx, cam, SHEET.nearHogX);
  rule(ctx, cam, SHEET.hogX);
  ctx.strokeStyle = PALETTE.ink;
  rule(ctx, cam, SHEET.teeX);
  rule(ctx, cam, SHEET.backX);
  const [bx, by] = cam.toScreen(SHEET.teeX, 0);
  ctx.strokeStyle = PALETTE.houseLine;
  ctx.beginPath();
  ctx.moveTo(bx - 8, by);
  ctx.lineTo(bx + 8, by);
  ctx.moveTo(bx, by - 8);
  ctx.lineTo(bx, by + 8);
  ctx.stroke();
}

function along(ctx, cam, x0, x1, y) {
  const a = cam.toScreen(x0, y);
  const b = cam.toScreen(x1, y);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

function rule(ctx, cam, x) {
  const a = cam.toScreen(x, SHEET.sideLine);
  const b = cam.toScreen(x, -SHEET.sideLine);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

/** Living Lacquer Memory lanes (v6.2 F6): wide soft lacquer ribbons
 * following real past stone paths toward the house, gold for Hong,
 * jade for Bach, alpha fading with age over 5 ends, tapered ends so
 * the memory dissolves into the ice. Drawn under the stones (render
 * order) and only along the recorded lane points, so a ribbon never
 * reads as a second trail ahead of the moving stone. Where a gold and
 * a jade ribbon cross, a glowing Gold-Jade Knot. Recorded lane-hong /
 * lane-bach / knot boxes. */
export function paintLanes(ctx, cam, state, boxes, overlays) {
  const lanes = state.lanes || [];
  const panels = (overlays || []).filter(Boolean);
  const drawn = [];
  for (let i = 0; i < lanes.length; i++) {
    const points = lanes[i].points || [];
    if (points.length < 2) continue;
    const team = lanes[i].team === 'bach' ? 'bach' : 'hong';
    const screen = smoothLanePts(points.map((point) => cam.toScreen(point.x, point.y)), 12);
    if (screen.length < 2) continue;
    drawn.push({ team, screen });
    const strength = Math.max(0.12, Math.min(1,
      lanes[i].strength == null ? (lanes[i].heat == null ? 0.9 : lanes[i].heat) : lanes[i].strength));
    const age = Math.max(0, lanes[i].age || 0);
    // 5-end fade: a fresh lane glows, a 5-end-old memory is a
    // whisper -- but v6.6 keeps even the whisper clearly visible at
    // dossier scale (alpha floor raised, core near-solid).
    const eff = Math.min(1, strength * Math.pow(0.92, age) + 0.30);
    const gold = team === 'hong';
    const layers = gold
      ? [[40, `rgba(230,184,58,${(0.17 * eff).toFixed(3)})`],
         [28, `rgba(222,172,44,${(0.34 * eff).toFixed(3)})`],
         [17, `rgba(240,196,64,${(0.52 * eff).toFixed(3)})`],
         [8, `rgba(255,222,120,${(0.88 * eff).toFixed(3)})`]]
      : [[40, `rgba(31,168,139,${(0.17 * eff).toFixed(3)})`],
         [28, `rgba(22,156,128,${(0.34 * eff).toFixed(3)})`],
         [17, `rgba(38,186,152,${(0.52 * eff).toFixed(3)})`],
         [8, `rgba(120,238,216,${(0.88 * eff).toFixed(3)})`]];
    ctx.save();
    ctx.beginPath();
    ctx.rect(cam.rect.x, cam.rect.y, cam.rect.w, cam.rect.h);
    for (const panel of panels) ctx.rect(panel.l - 3, panel.t - 3, panel.r - panel.l + 6, panel.b - panel.t + 6);
    ctx.clip('evenodd');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [width, color] of layers) {
      ribbonPath(ctx, screen, width);
      ctx.fillStyle = color;
      ctx.fill();
    }
    // Lacquer edge glint along the mid ribbon.
    ribbonPath(ctx, screen, 26);
    ctx.strokeStyle = `rgba(255,248,220,${(0.20 * eff).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    paintLaneFleck(ctx, screen, gold, eff);
    ctx.restore();
    for (const run of visibleRuns(screen, panels, 20)) {
      noteBox('main', { l: run.l - 20, t: run.t - 20, r: run.r + 20, b: run.b + 20, kind: `lane-${team}` });
    }
  }
  paintKnots(ctx, cam, drawn, boxes);
}

/** Tapered ribbon polygon around a polyline: width swells in the middle
 * and dissolves at both ends, like polished lacquer fading into ice. */
function ribbonPath(ctx, pts, width) {
  const n = pts.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const t = n > 1 ? i / (n - 1) : 0.5;
    const envelope = Math.pow(Math.sin(Math.PI * Math.max(0.015, Math.min(0.985, t))), 0.22);
    const half = (width / 2) * Math.max(0.06, envelope);
    const px = (-dy / len) * half;
    const py = (dx / len) * half;
    left.push([pts[i][0] + px, pts[i][1] + py]);
    right.push([pts[i][0] - px, pts[i][1] - py]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
}

/** Gold-leaf flecks / jade veins scattered deterministically in the
 * ribbon so the memory reads as lacquer, not a painted line. */
function paintLaneFleck(ctx, pts, gold, eff) {
  for (let i = 2; i < pts.length - 2; i += 2) {
    const a = pts[i - 1];
    const b = pts[i + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const wobble = Math.sin(i * 12.9898) * 7;
    const x = pts[i][0] + (-dy / len) * wobble;
    const y = pts[i][1] + (dx / len) * wobble;
    ctx.fillStyle = gold
      ? `rgba(255,240,180,${(0.55 * eff).toFixed(3)})`
      : `rgba(210,255,244,${(0.50 * eff).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 3.4, 1.7, Math.atan2(dy, dx), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Midpoint-quadratic smoothing, resampled: ribbons curve, never kink. */
function smoothLanePts(pts, step) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    const px = out[out.length - 1][0];
    const py = out[out.length - 1][1];
    const n = Math.max(2, Math.ceil(Math.hypot(mx - px, my - py) / (step || 12)));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push([
        (1 - t) * (1 - t) * px + 2 * (1 - t) * t * pts[i][0] + t * t * mx,
        (1 - t) * (1 - t) * py + 2 * (1 - t) * t * pts[i][1] + t * t * my,
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function paintKnots(ctx, cam, drawn, boxes) {
  const knots = [];
  for (const a of drawn.filter((lane) => lane.team === 'hong')) {
    for (const b of drawn.filter((lane) => lane.team === 'bach')) {
      for (let i = 1; i < a.screen.length; i++) {
        for (let j = 1; j < b.screen.length; j++) {
          const hit = segCross(a.screen[i - 1], a.screen[i], b.screen[j - 1], b.screen[j]);
          if (hit && !knots.some((k) => Math.hypot(k[0] - hit[0], k[1] - hit[1]) < 48)) knots.push(hit);
        }
      }
    }
  }
  const [hx, hy] = cam.toScreen(SHEET.teeX, 0);
  const hr = SHEET.houseR * cam.ppm;
  for (const [kx, ky] of knots.slice(0, 4)) {
    // Braided glow: gold heart dissolving into jade.
    const glow = ctx.createRadialGradient(kx, ky, 2, kx, ky, 44);
    glow.addColorStop(0, 'rgba(255,250,224,0.95)');
    glow.addColorStop(0.35, 'rgba(242,209,107,0.62)');
    glow.addColorStop(0.7, 'rgba(95,227,210,0.30)');
    glow.addColorStop(1, 'rgba(31,168,139,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(kx, ky, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(201,162,39,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(kx, ky, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(31,168,139,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(kx, ky, 23, 0.4, 2.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(kx, ky, 23, Math.PI + 0.4, Math.PI + 2.6);
    ctx.stroke();
    // Sparkle cross.
    ctx.strokeStyle = 'rgba(255,248,220,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(kx - 13, ky);
    ctx.lineTo(kx + 13, ky);
    ctx.moveTo(kx, ky - 13);
    ctx.lineTo(kx, ky + 13);
    ctx.stroke();
    ctx.fillStyle = '#FFF8EC';
    ctx.beginPath();
    ctx.arc(kx, ky, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#C9A227';
    ctx.stroke();
    noteBox('main', { l: kx - 18, t: ky - 18, r: kx + 18, b: ky + 18, kind: 'knot' });
    // Whisper label only when wholly clear of the house ring and labels.
    const label = 'GOLD-JADE KNOT +22%';
    ctx.font = `700 12px ${SANS}`;
    const w = ctx.measureText(label).width + 16;
    const h = 22;
    for (const [x, y] of [[kx - w / 2, ky + 26], [kx - w / 2, ky - h - 26], [kx + 26, ky - h / 2], [kx - w - 26, ky - h / 2]]) {
      const cx = Math.max(x, Math.min(hx, x + w));
      const cy = Math.max(y, Math.min(hy, y + h));
      if (Math.hypot(cx - hx, cy - hy) < hr + 4) continue;
      if ((boxes || []).some((box) => x < box.r && x + w > box.l && y < box.b && y + h > box.t)) continue;
      if (x < cam.rect.x + 4 || y < cam.rect.y + 4 || x + w > cam.rect.x + cam.rect.w - 4 || y + h > cam.rect.y + cam.rect.h - 4) continue;
      roundRect(ctx, x, y, w, h, 7);
      ctx.fillStyle = 'rgba(42,14,10,0.82)';
      ctx.fill();
      ctx.fillStyle = '#F2D16B';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(label, x + 8, y + 5);
      const box = { l: x, t: y, r: x + w, b: y + h };
      if (boxes) boxes.push(box);
      noteLabel('main', box);
      break;
    }
  }
}

function segCross(a, b, c, d) {
  const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
  const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Bounding boxes of the polyline runs outside every overlay panel. */
function visibleRuns(screen, panels, pad) {
  const runs = [];
  let run = null;
  const insidePanel = (x, y) => panels.some(
    (panel) => x > panel.l - pad && x < panel.r + pad && y > panel.t - pad && y < panel.b + pad,
  );
  for (let i = 1; i < screen.length; i++) {
    const [ax, ay] = screen[i - 1];
    const [bx, by] = screen[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 6));
    for (let k = 0; k < steps; k++) {
      const x0 = ax + ((bx - ax) * k) / steps;
      const y0 = ay + ((by - ay) * k) / steps;
      const x1 = ax + ((bx - ax) * (k + 1)) / steps;
      const y1 = ay + ((by - ay) * (k + 1)) / steps;
      if (insidePanel((x0 + x1) / 2, (y0 + y1) / 2)) {
        run = null;
        continue;
      }
      if (!run) {
        run = { l: x0, t: y0, r: x0, b: y0 };
        runs.push(run);
      }
      run.l = Math.min(run.l, x0, x1);
      run.t = Math.min(run.t, y0, y1);
      run.r = Math.max(run.r, x0, x1);
      run.b = Math.max(run.b, y0, y1);
    }
  }
  return runs.filter((box) => box.r - box.l >= 1 || box.b - box.t >= 1);
}


/** Pebble texture, edge vignette and broom frost spray (folded in). */
export function paintPebble(ctx, x, y, w, h, seed) {
  let n = (seed || 1) >>> 0;
  const rnd = () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = 'rgba(43, 27, 18, 0.035)';
  for (let i = 0; i < 320; i++) ctx.fillRect(x + rnd() * w, y + rnd() * h, 1.4, 1.4);
  ctx.strokeStyle = 'rgba(43, 27, 18, 0.03)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    const x0 = x + rnd() * w;
    const y0 = y + rnd() * h;
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + (rnd() - 0.5) * 80, y0 + (rnd() - 0.5) * 10);
    ctx.stroke();
  }
  ctx.restore();
}

export function paintVignette(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(43, 27, 18, 0.04)';
  ctx.fillRect(x, y, w, 18);
  ctx.fillRect(x, y + h - 18, w, 18);
  ctx.fillRect(x, y, 18, h);
  ctx.fillRect(x + w - 18, y, 18, h);
  ctx.restore();
}

export function paintSpray(ctx, cam, state) {
  const list = (state && state.particles) || [];
  for (let i = 0; i < list.length; i++) {
    const part = list[i];
    const alpha = Math.max(0, 1 - (part.age || 0) / (part.life || 1));
    if (alpha <= 0) continue;
    const [sx, sy] = cam.toScreen(part.x, part.y);
    ctx.beginPath();
    ctx.fillStyle = `rgba(255,255,255,${(0.9 * alpha).toFixed(3)})`;
    ctx.arc(sx, sy, Math.max(1.5, (part.r || 0.02) * cam.ppm), 0, Math.PI * 2);
    ctx.fill();
  }
}
