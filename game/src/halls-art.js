/** Bright per-hall backdrop art for the four lacquer halls (v7-M2 F2). */

import { SANS, labelWidth, roundRect } from './theme.js';

/** Art direction per hall: badge, ice tint, light, crowd, border, accent and sky. */
export const HALL_ART = {
  'da-lat': {
    id: 'da-lat',
    name: 'Đà Lạt Pine Sheet',
    badge: 'ĐÀ LẠT · PINE SHEET',
    iceTint: '#DFF2F7',
    light: ['#BFE6F5', '#FFF3C4'],
    crowd: ['#2E7D5B', '#7FB069', '#A8DADC', '#F2D16B', '#457B9D', '#EAF6F6'],
    border: '#2E7D5B',
    accent: '#2E7D5B',
    sky: '#9FD3EA',
  },
  hue: {
    id: 'hue',
    name: 'Huế Imperial Rink',
    badge: 'HUẾ · IMPERIAL RINK',
    iceTint: '#F3E8F7',
    light: ['#FFD27A', '#C77DBB'],
    crowd: ['#D7263D', '#F2D16B', '#9D4EDD', '#FF8C42', '#FFF1D6', '#7A3E9D'],
    border: '#7A3E9D',
    accent: '#7A3E9D',
    sky: '#7B4B9E',
  },
  'hoi-an': {
    id: 'hoi-an',
    name: 'Hội An Lantern Sheet',
    badge: 'HỘI AN · LANTERN SHEET',
    iceTint: '#FFF1D6',
    light: ['#FFD98A', '#FF9E6B'],
    crowd: ['#F2C14E', '#E76F51', '#2A9D8F', '#D7263D', '#FFF3D6', '#F4A261'],
    border: '#C9A227',
    accent: '#E8B33C',
    sky: '#FFC98A',
  },
  'cuu-long': {
    id: 'cuu-long',
    name: 'Cửu Long Ice Hall',
    badge: 'CỬU LONG · RIVER HALL',
    iceTint: '#FFF1D6',
    light: ['#FFD98A', '#FF9E6B'],
    crowd: ['#F2C14E', '#E76F51', '#2A9D8F', '#D7263D', '#FFF3D6', '#F4A261'],
    border: '#C9A227',
    accent: '#C9A227',
    sky: '#FFB36B',
  },
  'ha-noi': {
    id: 'ha-noi',
    name: 'Hà Nội Red Pavilion',
    badge: 'HÀ NỘI · RED PAVILION',
    iceTint: '#FDECEC',
    light: ['#FFD9A0', '#FFB3A7'],
    crowd: ['#D7263D', '#B3261E', '#F2D16B', '#2A7F6F', '#FFF1D6', '#8C4A2F'],
    border: '#D7263D',
    accent: '#D7263D',
    sky: '#F6D9A8',
  },
};

/** Hall art for a screenshot shot: cover Đà Lạt, aim Hà Nội, replay Huế, cup Hội An. */
export function hallArtForShot(shot) {
  const raw = shot && typeof shot === 'object'
    ? (shot.kind || shot.shot || shot.id || shot.name || '')
    : shot;
  const key = String(raw || '').toLowerCase();
  if (key.includes('aim')) return HALL_ART['ha-noi'];
  if (key.includes('replay')) return HALL_ART.hue;
  if (key.includes('cup')) return HALL_ART['hoi-an'];
  return HALL_ART['da-lat'];
}

/** Paint the hall sky, border bands and motifs around the ice inside rect. */
export function paintHallBackdrop(ctx, art, rect) {
  if (!ctx) return;
  const a = resolveArt(art);
  const r = normRect(rect);
  const band = Math.min(64, Math.max(36, r.h * 0.08));
  const side = Math.min(28, Math.max(16, r.w * 0.022));
  const bottom = Math.min(34, Math.max(22, r.h * 0.04));
  const g = { x: r.x, y: r.y, w: r.w, h: r.h, band, side, bottom };
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.globalAlpha = 1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Faint ice tint only: the central ice stays readable whichever
  // order the caller paints backdrop and sheet in.
  ctx.fillStyle = alpha(a.iceTint, 0.08);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  // Sky in the top band, brightening toward the ice.
  const sky = ctx.createLinearGradient(r.x, r.y, r.x, r.y + band);
  sky.addColorStop(0, a.sky);
  sky.addColorStop(1, mix(a.sky, '#FFFFFF', 0.45));
  ctx.fillStyle = sky;
  ctx.fillRect(r.x, r.y, r.w, band);
  // Border bands down both sides and along the bottom edge.
  const edge = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  edge.addColorStop(0, mix(a.border, '#FFFFFF', 0.14));
  edge.addColorStop(0.55, a.border);
  edge.addColorStop(1, mix(a.border, '#000000', 0.18));
  ctx.fillStyle = edge;
  ctx.fillRect(r.x, r.y + band, side, r.h - band);
  ctx.fillRect(r.x + r.w - side, r.y + band, side, r.h - band);
  ctx.fillRect(r.x, r.y + r.h - bottom, r.w, bottom);
  if (a.id === 'hue') paintHue(ctx, a, g);
  else if (a.id === 'cuu-long' || a.id === 'hoi-an') paintCuuLong(ctx, a, g);
  else if (a.id === 'ha-noi') paintHaNoi(ctx, a, g);
  else paintDaLat(ctx, a, g);
  paintTrim(ctx, a, g);
  crowdRow(ctx, a, g);
  ctx.restore();
}

/** Wash a subtle diagonal light gradient over rect, alpha at most 0.18. */
export function paintHallLight(ctx, art, rect) {
  if (!ctx) return;
  const a = resolveArt(art);
  const r = normRect(rect);
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  const grad = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
  grad.addColorStop(0, a.light[0]);
  grad.addColorStop(0.55, mix(a.light[0], a.light[1], 0.5));
  grad.addColorStop(1, a.light[1]);
  ctx.globalAlpha = 0.15;
  ctx.fillStyle = grad;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.restore();
}

/** Draw the hall name pill badge at x, y and return its box. */
export function paintHallBadge(ctx, art, x, y) {
  const a = resolveArt(art);
  const label = a.badge || a.name;
  const size = 15;
  const px = Number.isFinite(x) ? x : 0;
  const py = Number.isFinite(y) ? y : 0;
  if (!ctx) return { x: px, y: py, w: labelWidth(size, label) + 44, h: 30 };
  ctx.save();
  ctx.font = `800 ${size}px ${SANS}`;
  const measured = ctx.measureText ? ctx.measureText(label).width : labelWidth(size, label);
  const w = Math.ceil(measured) + 44;
  const h = 30;
  roundRect(ctx, px, py + 2, w, h, 15);
  ctx.fillStyle = 'rgba(43,27,18,0.18)';
  ctx.fill();
  roundRect(ctx, px, py, w, h, 15);
  ctx.fillStyle = '#FFF8EC';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = a.accent;
  ctx.stroke();
  circle(ctx, px + 16, py + h / 2, 6, a.accent);
  circle(ctx, px + 16, py + h / 2, 2.4, '#FFF8EC');
  ctx.font = `800 ${size}px ${SANS}`;
  ctx.fillStyle = '#2B1B12';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + 28, py + h / 2 + 1);
  ctx.restore();
  return { x: px, y: py, w, h };
}

/** Đà Lạt morning: pine silhouettes and mist under a cool blue sky. */
function paintDaLat(ctx, a, g) {
  const base = g.y + g.band;
  circle(ctx, g.x + g.w * 0.84, g.y + 22, 30, alpha('#FFF3C4', 0.45));
  circle(ctx, g.x + g.w * 0.84, g.y + 22, 15, '#FFF8DC');
  let i = 0;
  for (let x = g.x + 20; x < g.x + g.w; x += 44, i++) {
    pine(ctx, x, base, 30 + ((i * 29) % 20), 32, alpha('#4E8D7C', 0.6));
  }
  mist(ctx, g.x, g.y + 14, g.w, 11, 0.45);
  i = 0;
  for (let x = g.x + 34; x < g.x + g.w; x += 64, i++) {
    pine(ctx, x, base, 42 + ((i * 23) % 16), 38, i % 2 ? '#2E7D5B' : '#1E5B43');
  }
  mist(ctx, g.x, base - 15, g.w, 10, 0.38);
  for (let y = base + 58; y < g.y + g.h - g.bottom; y += 108) {
    pine(ctx, g.x + g.side / 2, y, 42, 22, '#1E5B43');
    pine(ctx, g.x + g.w - g.side / 2, y + 40, 42, 22, '#1E5B43');
    circle(ctx, g.x + g.side / 2, y - 52, 5, alpha('#FFFFFF', 0.5));
    circle(ctx, g.x + g.w - g.side / 2, y - 12, 5, alpha('#FFFFFF', 0.5));
  }
  ctx.fillStyle = '#256B4E';
  ctx.fillRect(g.x, g.y + g.h - g.bottom, g.w, g.bottom);
  i = 0;
  for (let x = g.x + 30; x < g.x + g.w; x += 72, i++) {
    pine(ctx, x, g.y + g.h - 2, g.bottom - 6, 26, alpha('#123D2B', 0.75));
  }
  mist(ctx, g.x, g.y + g.h - g.bottom + 2, g.w, 8, 0.35);
}

/** Huế night: red and gold lanterns glowing over a purple dusk gate. */
function paintHue(ctx, a, g) {
  const base = g.y + g.band;
  const cx = g.x + g.w / 2;
  circle(ctx, g.x + g.w * 0.1, g.y + 20, 22, alpha('#FFF1D6', 0.35));
  circle(ctx, g.x + g.w * 0.1, g.y + 20, 11, '#FFF6E0');
  // Imperial gate silhouette behind the lantern strings.
  const gw = Math.min(360, g.w * 0.32);
  ctx.fillStyle = '#4A2566';
  ctx.fillRect(cx - gw / 2, base - 26, gw, 26);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(cx - gw / 2, base - 28, gw, 3);
  ctx.beginPath();
  ctx.moveTo(cx - gw / 2 - 20, base - 24);
  ctx.quadraticCurveTo(cx - gw * 0.34, base - 40, cx - gw * 0.3, base - 48);
  ctx.lineTo(cx + gw * 0.3, base - 48);
  ctx.quadraticCurveTo(cx + gw * 0.34, base - 40, cx + gw / 2 + 20, base - 24);
  ctx.lineTo(cx + gw / 2 - 6, base - 18);
  ctx.lineTo(cx - gw / 2 + 6, base - 18);
  ctx.closePath();
  ctx.fillStyle = '#2E1A47';
  ctx.fill();
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - gw * 0.3, base - 48);
  ctx.lineTo(cx + gw * 0.3, base - 48);
  ctx.stroke();
  circle(ctx, cx - gw * 0.3, base - 50, 4, '#F2D16B');
  circle(ctx, cx + gw * 0.3, base - 50, 4, '#F2D16B');
  ctx.fillStyle = '#D7263D';
  ctx.fillRect(cx - 17, base - 24, 34, 24);
  ctx.strokeStyle = '#F2D16B';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - 17, base - 24, 34, 24);
  const lanternColors = ['#D7263D', '#F2D16B', '#FF8C42', '#E75480'];
  lanternString(ctx, g.x + 8, g.y + 8, g.x + g.w - 8, g.y + 8, 13,
    Math.max(6, Math.floor(g.w / 96)), lanternColors, 8);
  lanternString(ctx, g.x + 30, g.y + 26, g.x + g.w - 30, g.y + 26, 9,
    Math.max(5, Math.floor(g.w / 118)), lanternColors.slice().reverse(), 7);
  let i = 0;
  for (let y = base + 52; y < g.y + g.h - g.bottom; y += 94, i++) {
    lantern(ctx, g.x + g.side / 2, y, 9, lanternColors[i % lanternColors.length]);
    lantern(ctx, g.x + g.w - g.side / 2, y + 42, 9, lanternColors[(i + 2) % lanternColors.length]);
  }
  ctx.fillStyle = '#3D2059';
  ctx.fillRect(g.x, g.y + g.h - g.bottom, g.w, g.bottom);
  reflections(ctx, g.x + 14, g.y + g.h - g.bottom + 3, g.w - 28, ['#F2D16B', '#D7263D', '#FF8C42']);
}

/** Cửu Long / Hội An sunset: yellow walls, lantern strings, river reflections. */
function paintCuuLong(ctx, a, g) {
  const base = g.y + g.band;
  circle(ctx, g.x + g.w * 0.5, g.y + 30, 34, alpha('#FF9E6B', 0.5));
  circle(ctx, g.x + g.w * 0.5, g.y + 30, 19, '#FFD98A');
  const walls = ['#F6C453', '#F2D16B', '#EFAF4A', '#F7D774'];
  const roofs = ['#B5522D', '#8C4A2F', '#2A7F6F', '#A63D2A'];
  let hx = g.x + 10;
  let i = 0;
  while (hx < g.x + g.w - 46) {
    const hw = 76 + ((i * 37) % 36);
    roofHouse(ctx, hx, base, Math.min(hw, g.x + g.w - hx - 6),
      36 + ((i * 19) % 14), walls[i % walls.length], roofs[i % roofs.length], '#2A7F6F');
    hx += hw + 8;
    i++;
  }
  const lanternColors = ['#D7263D', '#F2D16B', '#2A9D8F', '#FF8C42', '#E75480'];
  lanternString(ctx, g.x + 8, g.y + 7, g.x + g.w - 8, g.y + 7, 12,
    Math.max(6, Math.floor(g.w / 92)), lanternColors, 7.5);
  lanternString(ctx, g.x + 36, g.y + 24, g.x + g.w - 36, g.y + 24, 8,
    Math.max(5, Math.floor(g.w / 124)), lanternColors.slice().reverse(), 6.5);
  i = 0;
  for (let y = base + 50; y < g.y + g.h - g.bottom; y += 96, i++) {
    ctx.fillStyle = alpha('#FFF3D6', 0.55);
    ctx.fillRect(g.x + 4, y - 26, g.side - 8, 52);
    ctx.fillRect(g.x + g.w - g.side + 4, y + 16, g.side - 8, 52);
    lantern(ctx, g.x + g.side / 2, y, 8.5, lanternColors[i % lanternColors.length]);
    lantern(ctx, g.x + g.w - g.side / 2, y + 42, 8.5, lanternColors[(i + 3) % lanternColors.length]);
  }
  const river = ctx.createLinearGradient(g.x, g.y + g.h - g.bottom, g.x, g.y + g.h);
  river.addColorStop(0, '#2A9D8F');
  river.addColorStop(1, '#1F6F8B');
  ctx.fillStyle = river;
  ctx.fillRect(g.x, g.y + g.h - g.bottom, g.w, g.bottom);
  reflections(ctx, g.x + 14, g.y + g.h - g.bottom + 3, g.w - 28,
    ['#FFD98A', '#FF9E6B', '#FFF3D6', '#F2C14E']);
}

/** Hà Nội: lacquer red pillars framing old quarter rooftops. */
function paintHaNoi(ctx, a, g) {
  const base = g.y + g.band;
  const walls = ['#FFF1D6', '#F6D9A8', '#F2C14E', '#EFE3C8'];
  const roofs = ['#4A6572', '#B5522D', '#2A7F6F', '#6B4A2F'];
  let hx = g.x + 8;
  let i = 0;
  while (hx < g.x + g.w - 42) {
    const hw = 70 + ((i * 41) % 34);
    roofHouse(ctx, hx, base, Math.min(hw, g.x + g.w - hx - 6),
      38 + ((i * 17) % 14), walls[i % walls.length], roofs[i % roofs.length], '#B3261E');
    hx += hw + 6;
    i++;
  }
  for (let k = 1; k < 6; k++) {
    pillar(ctx, g.x + (g.w * k) / 6 - 5, g.y + 8, 10, g.band - 8, '#B3261E');
  }
  bunting(ctx, g.x + 10, g.y + 6, g.x + g.w - 10, g.y + 6, 12,
    Math.max(10, Math.floor(g.w / 64)), ['#D7263D', '#F2D16B', '#2A7F6F']);
  pillar(ctx, g.x + 5, base, g.side - 10, g.h - g.band - g.bottom, '#B3261E');
  pillar(ctx, g.x + g.w - g.side + 5, base, g.side - 10, g.h - g.band - g.bottom, '#B3261E');
  ctx.fillStyle = '#7A1712';
  ctx.fillRect(g.x, g.y + g.h - g.bottom, g.w, g.bottom);
  for (let x = g.x + 22; x < g.x + g.w - 10; x += 44) {
    diamond(ctx, x, g.y + g.h - g.bottom / 2, 6, alpha('#F2D16B', 0.85));
  }
}

/** Border trim: diamond band, crowd-colour side dots and the inner frame. */
function paintTrim(ctx, a, g) {
  let i = 0;
  for (let x = g.x + 18; x < g.x + g.w - 8; x += 28, i++) {
    diamond(ctx, x, g.y + g.band - 7, 5, i % 2 ? '#FFF8EC' : a.accent);
  }
  i = 0;
  for (let y = g.y + g.band + 20; y < g.y + g.h - g.bottom - 6; y += 30, i++) {
    circle(ctx, g.x + g.side - 6, y, 3, a.crowd[i % a.crowd.length]);
    circle(ctx, g.x + g.w - g.side + 6, y + 14, 3, a.crowd[(i + 3) % a.crowd.length]);
  }
  ctx.strokeStyle = alpha(a.accent, 0.75);
  ctx.lineWidth = 2;
  ctx.strokeRect(g.x + g.side, g.y + g.band, g.w - g.side * 2, g.h - g.band - g.bottom);
  ctx.strokeStyle = a.border;
  ctx.lineWidth = 3;
  ctx.strokeRect(g.x + 1.5, g.y + 1.5, g.w - 3, g.h - 3);
}

/** Audience heads and shoulders in the hall crowd palette along the bottom. */
function crowdRow(ctx, a, g) {
  let i = 0;
  for (let x = g.x + 14; x < g.x + g.w - 6; x += 21, i++) {
    const color = a.crowd[i % a.crowd.length];
    const lift = (i * 13) % 4;
    ctx.beginPath();
    ctx.arc(x, g.y + g.h - 1, 9, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    circle(ctx, x, g.y + g.h - 13 - lift, 5.5, '#F2C49B');
    ctx.beginPath();
    ctx.arc(x, g.y + g.h - 14 - lift, 5.5, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/** One layered pine silhouette standing on base. */
function pine(ctx, x, base, h, w, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 1.5, base - 6, 3, 6);
  for (let i = 0; i < 3; i++) {
    const tierW = w * (1 - i * 0.24);
    const tierBase = base - 4 - i * h * 0.27;
    ctx.beginPath();
    ctx.moveTo(x - tierW / 2, tierBase);
    ctx.lineTo(x, tierBase - h * 0.42);
    ctx.lineTo(x + tierW / 2, tierBase);
    ctx.closePath();
    ctx.fill();
  }
}

/** One wavy translucent mist band. */
function mist(ctx, x, y, w, h, a) {
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.5);
  const seg = 6;
  for (let i = 1; i <= seg; i++) {
    ctx.quadraticCurveTo(
      x + (w * (i - 0.5)) / seg, y + (i % 2 ? 0 : h),
      x + (w * i) / seg, y + h * 0.5);
  }
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
}

/** One glowing round lantern with ribs, caps and a tassel. */
function lantern(ctx, x, y, r, body) {
  circle(ctx, x, y, r * 1.7, alpha('#FFD27A', 0.32));
  circle(ctx, x, y, r, body);
  ctx.strokeStyle = 'rgba(43,27,18,0.28)';
  ctx.lineWidth = 1;
  for (let k = -1; k <= 1; k++) {
    ctx.beginPath();
    ctx.moveTo(x + k * r * 0.45, y - r * 0.85);
    ctx.quadraticCurveTo(x + k * r * 0.78, y, x + k * r * 0.45, y + r * 0.85);
    ctx.stroke();
  }
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x - r * 0.45, y - r - 3, r * 0.9, 4);
  ctx.fillRect(x - r * 0.45, y + r - 1, r * 0.9, 4);
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y + r + 3);
  ctx.lineTo(x, y + r + 9);
  ctx.stroke();
  circle(ctx, x - r * 0.35, y - r * 0.35, r * 0.22, 'rgba(255,255,255,0.55)');
}

/** Lanterns hanging from one sagging string between two points. */
function lanternString(ctx, x1, y1, x2, y2, sag, count, colors, r) {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2 + sag * 2;
  ctx.strokeStyle = 'rgba(43,27,18,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const py = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;
    lantern(ctx, px, py + r + 4, r, colors[i % colors.length]);
  }
}

/** Triangle bunting flags hanging from one sagging string. */
function bunting(ctx, x1, y1, x2, y2, sag, count, colors) {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2 + sag * 2;
  ctx.strokeStyle = 'rgba(43,27,18,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const py = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;
    ctx.beginPath();
    ctx.moveTo(px - 8, py);
    ctx.lineTo(px + 8, py);
    ctx.lineTo(px, py + 14);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
  }
}

/** One old-quarter house: wall, shuttered windows, tiled roof and door. */
function roofHouse(ctx, x, base, w, h, wall, roof, trim) {
  const wallH = h * 0.62;
  ctx.fillStyle = wall;
  ctx.fillRect(x, base - wallH, w, wallH);
  ctx.fillStyle = trim;
  const wins = Math.max(2, Math.floor(w / 30));
  for (let i = 0; i < wins; i++) {
    const wx = x + ((i + 0.5) * w) / wins - 6;
    ctx.fillRect(wx, base - wallH + 6, 12, 14);
    ctx.fillStyle = 'rgba(255,248,236,0.85)';
    ctx.fillRect(wx + 2, base - wallH + 8, 8, 10);
    ctx.fillStyle = trim;
  }
  ctx.fillStyle = '#5A3A28';
  ctx.fillRect(x + w / 2 - 7, base - 16, 14, 16);
  ctx.beginPath();
  ctx.moveTo(x - 5, base - wallH + 3);
  ctx.lineTo(x + w * 0.18, base - h);
  ctx.lineTo(x + w * 0.82, base - h);
  ctx.lineTo(x + w + 5, base - wallH + 3);
  ctx.lineTo(x + w - 2, base - wallH + 8);
  ctx.lineTo(x + 2, base - wallH + 8);
  ctx.closePath();
  ctx.fillStyle = roof;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,236,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (w * i) / 5, base - h + 3);
    ctx.lineTo(x + (w * i) / 5, base - wallH + 6);
    ctx.stroke();
  }
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.18, base - h);
  ctx.lineTo(x + w * 0.82, base - h);
  ctx.stroke();
}

/** One lacquer pillar with gold capital, bands and base. */
function pillar(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + w * 0.18, y, Math.max(2, w * 0.2), h);
  ctx.fillStyle = '#C9A227';
  ctx.fillRect(x - 2, y, w + 4, 7);
  ctx.fillRect(x - 2, y + h - 7, w + 4, 7);
  for (let yy = y + 120; yy < y + h - 20; yy += 120) {
    ctx.fillRect(x - 2, yy, w + 4, 5);
  }
}

/** Shimmering horizontal reflection dashes on a river band. */
function reflections(ctx, x, y, w, colors) {
  ctx.lineWidth = 3;
  for (let row = 0; row < 3; row++) {
    let i = row;
    for (let dx = (row * 37) % 60; dx < w - 20; dx += 58 + ((i * 29) % 34), i++) {
      ctx.strokeStyle = alpha(colors[i % colors.length], 0.8);
      ctx.beginPath();
      ctx.moveTo(x + dx, y + row * 7);
      ctx.lineTo(x + dx + 18 + ((i * 17) % 24), y + row * 7);
      ctx.stroke();
    }
  }
}

/** One filled circle. */
function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** One filled diamond centred on x, y. */
function diamond(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Resolve an art object, hall id or null into a complete hall art record. */
function resolveArt(art) {
  if (typeof art === 'string' && HALL_ART[art]) return HALL_ART[art];
  if (art && typeof art === 'object') {
    const base = HALL_ART[art.id] || HALL_ART['da-lat'];
    return {
      ...base,
      ...art,
      light: art.light || base.light,
      crowd: art.crowd || base.crowd,
    };
  }
  return HALL_ART['da-lat'];
}

/** Normalise a rect, defaulting to the full 1280x800 frame. */
function normRect(rect) {
  const r = rect && typeof rect === 'object' ? rect : {};
  return {
    x: Number.isFinite(r.x) ? r.x : 0,
    y: Number.isFinite(r.y) ? r.y : 0,
    w: Number.isFinite(r.w) && r.w > 0 ? r.w : 1280,
    h: Number.isFinite(r.h) && r.h > 0 ? r.h : 800,
  };
}

/** Parse a #RRGGBB colour into red, green and blue channels. */
function hexRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return [255, 248, 236];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Blend two hex colours by t into an rgb() string. */
function mix(a, b, t) {
  const A = hexRgb(a);
  const B = hexRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** A hex colour at the given alpha as an rgba() string. */
function alpha(hex, a) {
  const c = hexRgb(hex);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}
