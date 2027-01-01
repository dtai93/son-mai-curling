/** Broadcast scoreboard: layout constants, shared HUD text helpers, */
import { drawMomentumBar } from './momentum-core.js';
import { ICE_REPORT_RECT } from './ice-report-core.js';
import { MULTICAM_CHIP_RECT } from './replay-multicam-core.js';

export const HUD_LAYOUT = Object.freeze({
  frame: Object.freeze({ w: 1280, h: 800 }),
  grid: 8,
  topBar: Object.freeze({ x: 0, y: 0, w: 1280, h: 48 }),
  banner: Object.freeze({ y: 56, h: 36, minW: 400, maxW: 640 }),
  pip: Object.freeze({ x: 1018, y: 64, w: 250, h: 200 }),
  // FIX7 PART3: bottom strip is ONE compact row just above the hint
  // bar (call % + AI intent on cover, replay comparison on replay).
  callCard: Object.freeze({ x: 8, y: 724, w: 1264, h: 36, alpha: 0.75 }),
  legend: Object.freeze({ x: 12, w: 308, wInlays: 700, wReplay: 472, h: 36, hInlays: 36, hReplay: 30, bottomGap: 8, chipGap: 8 }),
  bubble: Object.freeze({ x: 12, y: 64, w: 240, h: 72 }),
  // FIX2 F2/G: two skip ability cards side by side top-left on the
  abilityCards: Object.freeze({ x: 12, y: 56, w: 150, h: 86, gap: 8 }),
  // FIX2 F3/G/H: ICE REPORT chip, max 150x40, icon + temperature +
  iceReport: ICE_REPORT_RECT,
  // FIX4 item 5: momentum is ONLY this 6 px bar inside the top score
  momentumBar: Object.freeze({ x: 408, y: 27, w: 464, h: 6 }),
  // FIX2 F5/G/H: replay multicam is ONLY this one 40 px chip
  multicamChip: MULTICAM_CHIP_RECT,
  hintBar: Object.freeze({ x: 0, y: 764, w: 1280, h: 36 }),
  colors: Object.freeze({
    lacquer: '#7A1712',
    lacquerDark: '#3A100C',
    gold: '#C9A227',
    goldBright: '#F2D16B',
    ivory: '#FFF8EC',
    hong: '#FF6B5E',
    bach: '#3ED6B5',
  }),
  fonts: Object.freeze({ label: 20, title: 19, winPct: 24, top: 22, topSmall: 20 }),
});

export const SANS = 'system-ui, Arial, Helvetica, sans-serif';
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
export function roundRectPath(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

export function setFont(g, size, weight = 700) {
  g.font = `${weight} ${size}px ${SANS}`;
}

// Every string drawn by drawHud3D, for the no-truncation / overflow gate.
export let drawnTexts = [];
export function resetDrawnTexts() { drawnTexts = []; return drawnTexts; }
/** Largest size <= size (floor 12) at which the whole string fits maxW. */
export function fitSize(g, s, size, weight, maxW) {
  let fitted = size;
  setFont(g, fitted, weight);
  while (fitted > 12 && g.measureText(s).width > maxW) {
    fitted -= 0.5;
    setFont(g, fitted, weight);
  }
  return fitted;
}

export function text(g, s, x, y, size, color, align = 'left', weight = 700, maxW = Infinity) {
  const str = String(s == null ? '' : s);
  const fitted = maxW === Infinity ? size : fitSize(g, str, size, weight, maxW);
  setFont(g, fitted, weight);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  const m = g.measureText(str);
  const w = m.width;
  // Measured glyph bbox (FIX3 text-spacing gate): actualBoundingBox*
  const hasBox = [m.actualBoundingBoxLeft, m.actualBoundingBoxRight,
    m.actualBoundingBoxAscent, m.actualBoundingBoxDescent]
    .every(Number.isFinite);
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const bbox = hasBox
    ? { l: x - m.actualBoundingBoxLeft, t: y - m.actualBoundingBoxAscent,
        r: x + m.actualBoundingBoxRight, b: y + m.actualBoundingBoxDescent }
    : { l: x0, t: y - fitted * 0.8, r: x0 + w, b: y + fitted * 0.25 };
  drawnTexts.push({ text: str, x, y, size: fitted, w, align, bbox,
    ...(maxW === Infinity ? {} : { maxW }) });
  g.fillText(str, x, y);
  return w;
}

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** First candidate rect that clears every avoid rect; else the first candidate. */
export function placeClear(candidates, avoid) {
  for (const cand of candidates) {
    if (!avoid.some((r) => rectsOverlap(cand, r))) return cand;
  }
  return candidates[0];
}

export function clockText(state, opts) {
  const raw = state.shotClock != null ? state.shotClock : opts.shotClock;
  if (typeof raw === 'string' && raw) return raw;
  const secs = Math.max(0, Math.round(num(raw, 73)));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

export function perEndTextOf(state, rows, totals, end) {
  const diff = totals.hong - totals.bach;
  const head = diff === 0 ? `END ${end} \u00b7 TIED ${totals.hong}\u2013${totals.bach}`
    : `END ${end} \u00b7 ${diff > 0 ? 'H\u1ed2NG' : 'B\u1ea0CH'} +${Math.abs(diff)}`;
  const scores = (rows || []).filter(Boolean)
    .map((r) => `${r.hong}\u2013${r.bach}`).join(' ');
  return scores ? `${head} \u00b7 ${scores}` : head;
}

export function drawScoreboard(h) {
  const { g, state, opts, C, hall, totals, end, momentum, momentumInfo, perEndText } = h;
  if (h.isCup) return;
g.fillStyle = C.lacquerDark;
g.fillRect(0, 0, 1280, 48);
g.fillStyle = C.gold;
g.fillRect(0, 46, 1280, 2);

text(g, 'SƠN MÀI CURLING', 16, 19, 19, C.goldBright, 'left', 800, 250);
if (hall.name) {
  const label = hall.name.toUpperCase();
  setFont(g, 16, 800);
  const bw = Math.min(300, g.measureText(label).width + 20);
  roundRectPath(g, 16, 27, bw, 18, 9);
  g.fillStyle = 'rgba(201,162,39,0.22)';
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = C.gold;
  g.stroke();
  text(g, label, 26, 41, 15, C.goldBright, 'left', 800, bw - 16);
}

const hammerBach = String(state.hammer || 'hong').toLowerCase().startsWith('b');
// Centred bug x 400..880, three stacked rows inside the top bar:
roundRectPath(g, 400, 3, 238, 21, 7);
g.fillStyle = '#C81E3A';
g.fill();
roundRectPath(g, 642, 3, 238, 21, 7);
g.fillStyle = '#0E7C6B';
g.fill();
g.lineWidth = 2;
g.strokeStyle = C.gold;
roundRectPath(g, 400, 3, 480, 43, 8);
g.stroke();
// F7 skins: bug digits are skins won, points move to the right.
const skinsBug = h.skinsBug;
text(g, 'HỒNG HẠC', 416, 22, 23, C.goldBright, 'left', 800, 140);
text(g, String(skinsBug ? skinsBug.hong : totals.hong), 624, 22, 28, '#FFFFFF', 'right', 800);
text(g, String(skinsBug ? skinsBug.bach : totals.bach), 656, 22, 28, '#FFFFFF', 'left', 800);
text(g, 'BẠCH NGỌC', 864, 22, 23, C.goldBright, 'right', 800, 140);
g.beginPath();
g.arc(hammerBach ? 695 : 560, 14, 4, 0, Math.PI * 2);
g.fillStyle = C.goldBright;
g.fill();
g.lineWidth = 1.5;
g.strokeStyle = '#2B1B12';
g.stroke();
roundRectPath(g, 892, 8, 96, 24, 8);
g.fillStyle = 'rgba(201,162,39,0.25)';
g.fill();
g.lineWidth = 1.5;
g.strokeStyle = C.gold;
g.stroke();
text(g, skinsBug ? `SKIN ×${h.skinsStake}` : `END ${end}`, 940, 25, 20, C.goldBright, 'center', 800, 88);

const hammerName = hammerBach ? 'BẠCH' : 'HỒNG';
text(g, `HAMMER: ${hammerName}`, 1264, 21, 23, C.goldBright, 'right', 800);
text(g, skinsBug
  ? `END ${end} · PTS ${totals.hong}–${totals.bach}`
  : `SHOT CLOCK ${clockText(state, opts)}`, 1264, 41, 16, C.goldBright, 'right', 700);
// FIX4 item 5 momentum bar: bright track border and team end caps
if (momentumInfo) {
  const mr = HUD_LAYOUT.momentumBar;
  g.fillStyle = '#C81E3A';
  g.fillRect(mr.x - 3, mr.y, 3, mr.h);
  g.fillStyle = '#0E7C6B';
  g.fillRect(mr.x + mr.w, mr.y, 3, mr.h);
  drawMomentumBar(g, momentum, mr);
  g.lineWidth = 1;
  g.strokeStyle = 'rgba(242,209,107,0.85)';
  g.strokeRect(mr.x - 0.5, mr.y - 0.5, mr.w + 1, mr.h + 1);
}
// FIX4 item 5b per-end score row, centred under the momentum bar.
text(g, perEndText, 640, 45, 14, C.ivory, 'center', 700, 464);
}

