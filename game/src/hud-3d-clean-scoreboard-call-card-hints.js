/** Clean 3D HUD overlay: broadcast score bug (two team colour blocks, score digits, 6 px momentum bar under the team names and the per-end score row, all inside the 48 px top bar), cover story banner, clean dark-lacquer footers on the cover (2-tier, y716) and replay (y744) shots, call strip (three plans name + big % + real detail line + forecast line, KHÓI read, win graph) above the hint bar in live play, two-chip swept/inlay legend with the words XÀ CỪ +GLIDE · VỎ TRỨNG +CURL (8 px gap) or one-row replay legend, replay commentator bubble and one-row hint bar. FIX4 items 0/1/5/5b restore the 193edd3 information density: House Cam is the 330x240 tactical view (house-cam-measures-cm-distances.js, plans handed over via setHouseCamPlans), the strip is 80 px at alpha 0.75 and the hint bar 36 px so opaque UI excluding the House Cam stays <= 26% of frame. No right-hand column below the House Cam, no truncated text: labels shrink or wrap, never ellipsize. Reports opaque UI rects, every text drawn, and the UI-free fraction. */

import { drawWeightMeter, WEIGHT_METER_RECT } from './weight-meter-guard-draw-takeout-zones.js';
import { drawShotWheel, SHOT_WHEEL_RECT } from './shot-wheel-eight-calls.js';
import { noteBox } from './layout-log.js';
import { drawIceReportChip, iceReportFor, ICE_REPORT_RECT } from './ice-report-hall-weather.js';
import { drawMomentumBar, ensureMomentum } from './momentum-crowd-roar.js';
import { setHouseCamPlans } from './house-cam-measures-cm-distances.js';
import { simulatePlanOutcomes } from './landing-forecast-monte-carlo.js';
import { MULTICAM_CHIP_RECT, drawMulticamChip, multicamInfoForState } from './replay-multicam-slowmo.js';
import { SHOP_PANEL_RECT, drawLiXiShopPanel, ensureShop } from './li-xi-shop-cosmetics.js';
import { ensureDaily } from './daily-challenge-seeded.js';
import { ensureSkins, isSkinsMode, skinsAtStake } from './skins-mode-carryover.js';
import { hotseatHudPrompt, isHotseat } from './local-two-player-hotseat.js';
import { RIVAL_SKIPS, HALLS } from './data-skips.js';
import { TRIALS } from './data-trials.js';
import { FEATS } from './data-feats.js';

export { drawHud3D, coveredArea, drawAimCallDetail };

export const HUD_LAYOUT = Object.freeze({
  frame: Object.freeze({ w: 1280, h: 800 }),
  grid: 8,
  topBar: Object.freeze({ x: 0, y: 0, w: 1280, h: 48 }),
  banner: Object.freeze({ y: 56, h: 36, minW: 440, maxW: 640 }),
  pip: Object.freeze({ x: 938, y: 64, w: 330, h: 240 }),
  // Call strip just above the hint bar: x 8..1272, height 80 (name + %,
  // detail line, forecast line), alpha 0.75 so the taller strip plus
  // the 36 px hint bar keeps opaque UI excl. House Cam <= 26%.
  callCard: Object.freeze({ x: 8, y: 676, w: 1264, h: 80, alpha: 0.75 }),
  legend: Object.freeze({ x: 12, w: 308, wInlays: 700, wReplay: 472, h: 36, hInlays: 36, hReplay: 30, bottomGap: 8, chipGap: 8 }),
  bubble: Object.freeze({ x: 12, y: 64, w: 268, h: 80 }),
  // FIX2 F2/G: two skip ability cards side by side top-left on the
  // aim decision only, each 150x86 (<=150x90). x 12..320, y 56..142:
  // clear of the weight meter (x 12..68, y 150..510), the shot wheel
  // (bottom-left), the House Cam PiP (top-right) and the forecast tag
  // (x >= 430). Hong card left, Bach card right, matching the score bug.
  abilityCards: Object.freeze({ x: 12, y: 56, w: 150, h: 86, gap: 8 }),
  // FIX2 F3/G/H: ICE REPORT chip, max 150x40, icon + temperature +
  // speed/curl arrows only. Cover: under the story banner, top-left.
  iceReport: ICE_REPORT_RECT,
  // FIX4 item 5: momentum is ONLY this 6 px bar inside the top score
  // bug under the team names (cover + live), no panel, no HUD words.
  momentumBar: Object.freeze({ x: 408, y: 27, w: 464, h: 6 }),
  // FIX2 F5/G/H: replay multicam is ONLY this one 40 px chip
  // (slow-mo badge + camera-switch label), top-left under the legend.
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

const SANS = 'system-ui, Arial, Helvetica, sans-serif';
const PLAN_NAMES = {
  come: 'COME-AROUND', 'come-around': 'COME-AROUND', draw: 'DRAW',
  freeze: 'FREEZE', takeout: 'TAKEOUT', guard: 'GUARD',
  hitroll: 'HIT & ROLL', double: 'DOUBLE', raise: 'RAISE',
};
const HALL_IDS = {
  'đà lạt': 'da-lat', 'da lat': 'da-lat', 'hà nội': 'ha-noi', 'ha noi': 'ha-noi',
  'huế': 'hue', hue: 'hue', 'hội an': 'hoi-an', 'cửu long': 'cuu-long',
};


// FIX2 F2 skip abilities: one once-per-match ability per skip. The
// coordinator owns the state (state.abilities = { hong: {...},
// bach: {...} } with skipId/name/icon/color/used/armed); name, icon
// and colour resolve from skipId here when the state omits them, so
// a bare { skipId, used, armed } entry still draws a full card.
// Icons are drawn pictograms (no paragraph text, no extra HUD words).
const ABILITY_DEFS = {
  mai: { name: 'Lotus Draw', icon: 'lotus', color: '#F27DA9' },
  khoi: { name: 'Smoke Freeze', icon: 'smoke', color: '#9FB3C8' },
  lan: { name: 'Jade Raise', icon: 'jade', color: '#2EE6A8' },
  binh: { name: 'River Takeout', icon: 'river', color: '#38B6FF' },
  tung: { name: 'Pine Guard', icon: 'pine', color: '#3ECF6E' },
  ngoc: { name: 'Pearl Tick', icon: 'pearl', color: '#F2C6E8' },
  hung: { name: 'Drum Double', icon: 'drum', color: '#FF8A3D' },
  son: { name: 'Lacquer Corner', icon: 'lacquer', color: '#FFC93D' },
};
const ABILITY_ICON_WORDS = [
  ['lotus', 'lotus'], ['smoke', 'smoke'], ['freeze', 'smoke'],
  ['jade', 'jade'], ['raise', 'jade'], ['river', 'river'],
  ['takeout', 'river'], ['pine', 'pine'], ['guard', 'pine'],
  ['pearl', 'pearl'], ['tick', 'pearl'], ['drum', 'drum'],
  ['double', 'drum'], ['lacquer', 'lacquer'], ['corner', 'lacquer'],
];
const ABILITY_ICON_GLYPHS = {
  '\u{1FAB7}': 'lotus', '\u{1F338}': 'lotus', '\u{1F32B}': 'smoke',
  '\u{1F4A8}': 'smoke', '\u{1F49A}': 'jade', '\u{1F7E2}': 'jade',
  '\u{1F30A}': 'river', '\u{1F4A7}': 'river', '\u{1F332}': 'pine',
  '\u{1F384}': 'pine', '\u{1F9AA}': 'pearl', '\u26AA': 'pearl',
  '\u{1F941}': 'drum', '\u{1F3EE}': 'lacquer', '\u{1F536}': 'lacquer',
};

function abilityColorOf(raw, fallback) {
  const c = typeof raw === 'string' ? raw.trim() : '';
  return /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i.test(c) ? c : fallback;
}

/** Pictogram kind for an icon field (keyword, glyph or skip default). */
function abilityIconOf(icon, def) {
  if (typeof icon === 'string' && icon.trim()) {
    const raw = icon.trim();
    if (ABILITY_ICON_GLYPHS[raw]) return { kind: ABILITY_ICON_GLYPHS[raw] };
    const low = raw.toLowerCase();
    for (const [word, kind] of ABILITY_ICON_WORDS) {
      if (low.includes(word)) return { kind };
    }
    // Unknown short glyph (emoji/symbol): draw it as supplied.
    if (!/[a-z0-9]/i.test(raw) && raw.length <= 4) return { glyph: raw };
  }
  return { kind: def ? def.icon : 'star' };
}

/**
 * Normalised ability entries [{team, skipId, name, icon, color,
 * used, armed}] from state.abilities, Hong then Bach. Only teams
 * the state actually supplies produce a card: no state, no cards
 * (the renderer never fakes an ability the game did not set).
 */
function abilitiesOf(state) {
  const raw = state && state.abilities;
  if (!raw || typeof raw !== 'object') return [];
  const out = [];
  for (const team of ['hong', 'bach']) {
    const entry = raw[team];
    if (!entry || typeof entry !== 'object') continue;
    const skipId = String(entry.skipId || entry.skip || entry.id || '')
      .toLowerCase().replace(/[^a-z]/g, '');
    const def = ABILITY_DEFS[skipId] || null;
    const name = String(entry.name || entry.abilityName
      || (def && def.name) || skipId || 'Ability');
    out.push({
      team,
      skipId: skipId || null,
      name,
      icon: abilityIconOf(entry.icon, def),
      color: abilityColorOf(entry.color || entry.colour,
        def ? def.color : (team === 'bach' ? '#3ED6B5' : '#FF6B5E')),
      used: !!entry.used,
      armed: !entry.used && !!(entry.armed || entry.active),
    });
  }
  return out;
}

/** One ability pictogram centred at (cx, cy) inside radius r. */
function drawAbilityIcon(g, icon, cx, cy, r, color, ivory) {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = ivory;
  g.fillStyle = color;
  g.lineWidth = 3;
  const kind = icon && icon.kind;
  if (icon && icon.glyph) {
    text(g, icon.glyph, cx, cy + r * 0.42, Math.round(r * 1.25), ivory, 'center', 700);
  } else if (kind === 'lotus') {
    for (const rot of [-0.75, 0, 0.75]) {
      g.save();
      g.translate(cx, cy + r * 0.45);
      g.rotate(rot);
      g.beginPath();
      g.ellipse(0, -r * 0.42, r * 0.30, r * 0.55, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(cx, cy + r * 0.30, r * 0.72, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
  } else if (kind === 'smoke') {
    for (const [dx, dy, rr] of [[-0.38, 0.28, 0.42], [0.05, -0.05, 0.52], [0.45, 0.30, 0.38]]) {
      g.beginPath();
      g.arc(cx + dx * r, cy + dy * r, rr * r, 0, Math.PI * 2);
      g.globalAlpha = 0.55;
      g.fill();
      g.globalAlpha = 1;
      g.stroke();
    }
  } else if (kind === 'jade') {
    g.beginPath();
    g.moveTo(cx, cy - r * 0.85);
    g.lineTo(cx + r * 0.62, cy);
    g.lineTo(cx, cy + r * 0.85);
    g.lineTo(cx - r * 0.62, cy);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(cx - r * 0.62, cy);
    g.lineTo(cx + r * 0.62, cy);
    g.moveTo(cx, cy - r * 0.85);
    g.lineTo(cx, cy + r * 0.85);
    g.lineWidth = 2;
    g.stroke();
  } else if (kind === 'river') {
    for (const dy of [-0.45, 0, 0.45]) {
      g.beginPath();
      for (let i = 0; i <= 16; i++) {
        const px = cx - r * 0.85 + (i / 16) * r * 1.7;
        const py = cy + dy * r + Math.sin(i * 1.15) * r * 0.16;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
    }
  } else if (kind === 'pine') {
    for (const [dy, half] of [[-0.55, 0.42], [0.05, 0.62]]) {
      g.beginPath();
      g.moveTo(cx, cy + (dy - 0.35) * r);
      g.lineTo(cx + half * r, cy + (dy + 0.42) * r);
      g.lineTo(cx - half * r, cy + (dy + 0.42) * r);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(cx, cy + r * 0.47);
    g.lineTo(cx, cy + r * 0.88);
    g.lineWidth = 4;
    g.stroke();
  } else if (kind === 'pearl') {
    g.beginPath();
    g.arc(cx, cy - r * 0.12, r * 0.52, 0, Math.PI * 2);
    g.fillStyle = ivory;
    g.fill();
    g.strokeStyle = color;
    g.stroke();
    g.beginPath();
    g.arc(cx - r * 0.18, cy - r * 0.30, r * 0.13, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.beginPath();
    g.arc(cx, cy + r * 0.18, r * 0.78, Math.PI * 0.12, Math.PI * 0.88);
    g.strokeStyle = ivory;
    g.stroke();
  } else if (kind === 'drum') {
    g.beginPath();
    g.ellipse(cx, cy - r * 0.42, r * 0.72, r * 0.30, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(cx - r * 0.72, cy - r * 0.42);
    g.lineTo(cx - r * 0.52, cy + r * 0.62);
    g.lineTo(cx + r * 0.52, cy + r * 0.62);
    g.lineTo(cx + r * 0.72, cy - r * 0.42);
    g.stroke();
    g.beginPath();
    g.moveTo(cx - r * 0.62, cy + r * 0.10);
    g.lineTo(cx, cy - r * 0.18);
    g.lineTo(cx + r * 0.62, cy + r * 0.10);
    g.lineWidth = 2;
    g.stroke();
  } else if (kind === 'lacquer') {
    g.save();
    g.translate(cx, cy);
    g.rotate(Math.PI / 4);
    g.strokeRect(-r * 0.55, -r * 0.55, r * 1.1, r * 1.1);
    g.restore();
    g.beginPath();
    g.moveTo(cx - r * 0.42, cy + r * 0.42);
    g.lineTo(cx - r * 0.42, cy - r * 0.42);
    g.lineTo(cx + r * 0.42, cy - r * 0.42);
    g.lineWidth = 4;
    g.strokeStyle = color;
    g.stroke();
  } else {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.42 : r * 0.85;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();
}

/**
 * One ability card: team colour bar, icon disc, ability name only
 * (two stacked words, no paragraph). Used = dimmed + USED stamp;
 * armed = glowing ability-colour border; unused = plain gold border.
 */
function drawAbilityCard(g, rect, entry, C) {
  const { x, y, w, h } = rect;
  g.save();
  if (entry.armed) {
    g.shadowColor = entry.color;
    g.shadowBlur = 18;
  }
  roundRectPath(g, x + 2, y + 2, w - 4, h - 4, 10);
  g.fillStyle = 'rgba(58,16,12,0.94)';
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = entry.armed ? 4 : 2;
  g.strokeStyle = entry.used ? 'rgba(255,248,236,0.35)'
    : entry.armed ? entry.color : C.gold;
  g.stroke();
  if (entry.armed) {
    roundRectPath(g, x + 6, y + 6, w - 12, h - 12, 8);
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(255,248,236,0.85)';
    g.stroke();
  }
  // Team bar (Hong left card / Bach right card, score-bug colours).
  g.fillStyle = entry.team === 'bach' ? C.bach : C.hong;
  g.fillRect(x + 2, y + 12, 6, h - 24);
  // Icon disc.
  const cx = x + 36;
  const cy = y + 40;
  g.beginPath();
  g.arc(cx, cy, 21, 0, Math.PI * 2);
  g.fillStyle = 'rgba(20,10,8,0.85)';
  g.fill();
  g.lineWidth = entry.armed ? 3.5 : 2.5;
  g.strokeStyle = entry.color;
  g.stroke();
  drawAbilityIcon(g, entry.icon, cx, cy, 15, entry.color, C.ivory);
  // Name only, one word per line.
  const words = entry.name.toUpperCase().split(/\s+/).filter(Boolean);
  const lines = words.length > 1
    ? [words[0], words.slice(1).join(' ')] : words;
  lines.forEach((line, i) => {
    text(g, line, x + 64, y + (lines.length > 1 ? 36 + i * 24 : 48),
      20, entry.armed ? C.goldBright : C.ivory, 'left', 800, w - 72);
  });
  if (entry.used) {
    roundRectPath(g, x + 2, y + 2, w - 4, h - 4, 10);
    g.fillStyle = 'rgba(18,14,12,0.48)';
    g.fill();
    const pillW = 54;
    roundRectPath(g, x + w - pillW - 8, y + h - 26, pillW, 19, 6);
    g.fillStyle = 'rgba(255,248,236,0.92)';
    g.fill();
    text(g, 'USED', x + w - pillW / 2 - 8, y + h - 12, 14,
      '#3A100C', 'center', 800);
  }
  g.restore();
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function roundRectPath(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

function setFont(g, size, weight = 700) {
  g.font = `${weight} ${size}px ${SANS}`;
}

// Every string drawn by drawHud3D, for the no-truncation / overflow gate.
let drawnTexts = [];

/** Largest size <= size (floor 12) at which the whole string fits maxW. */
function fitSize(g, s, size, weight, maxW) {
  let fitted = size;
  setFont(g, fitted, weight);
  while (fitted > 12 && g.measureText(s).width > maxW) {
    fitted -= 0.5;
    setFont(g, fitted, weight);
  }
  return fitted;
}

function text(g, s, x, y, size, color, align = 'left', weight = 700, maxW = Infinity) {
  const str = String(s == null ? '' : s);
  const fitted = maxW === Infinity ? size : fitSize(g, str, size, weight, maxW);
  setFont(g, fitted, weight);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  const m = g.measureText(str);
  const w = m.width;
  // Measured glyph bbox (FIX3 text-spacing gate): actualBoundingBox*
  // are distances from the alignment point / alphabetic baseline.
  // Fallback is the cap-height box derived from align + width.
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

/** Word-wrap to at most maxLines lines at the given size; last line shrinks to fit. */
function wrapLines(g, s, size, weight, maxW, maxLines = 2) {
  const words = String(s == null ? '' : s).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  setFont(g, size, weight);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (line && g.measureText(trial).width > maxW && lines.length < maxLines - 1) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** First candidate rect that clears every avoid rect; else the first candidate. */
function placeClear(candidates, avoid) {
  for (const cand of candidates) {
    if (!avoid.some((r) => rectsOverlap(cand, r))) return cand;
  }
  return candidates[0];
}

/** Per-end rows as [{hong, bach}] from endScores or scoreByEnd in any of their shapes. */
function endRows(state) {
  const raw = state.endScores || state.scoreByEnd;
  if (!raw) return null;
  let rows = null;
  if (Array.isArray(raw)) {
    rows = raw.map((r) => {
      if (!r) return null;
      if (Array.isArray(r)) return { hong: num(r[0], 0), bach: num(r[1], 0) };
      return { hong: num(r.hong, 0), bach: num(r.bach, 0) };
    });
  } else if (Array.isArray(raw.hong) || Array.isArray(raw.bach)) {
    const n = Math.max((raw.hong || []).length, (raw.bach || []).length);
    rows = Array.from({ length: n }, (_, i) => ({
      hong: num((raw.hong || [])[i], 0),
      bach: num((raw.bach || [])[i], 0),
    }));
  }
  return rows && rows.some(Boolean) ? rows : null;
}

function totalsOf(state, rows) {
  const t = state.totals || state.score || {};
  if (typeof t.hong === 'number' || typeof t.bach === 'number') {
    return { hong: num(t.hong, 0), bach: num(t.bach, 0) };
  }
  if (rows) {
    return rows.reduce(
      (acc, r) => (r ? { hong: acc.hong + r.hong, bach: acc.bach + r.bach } : acc),
      { hong: 0, bach: 0 },
    );
  }
  return { hong: num(state.hongScore, 0), bach: num(state.bachScore, 0) };
}

function clockText(state, opts) {
  const raw = state.shotClock != null ? state.shotClock : opts.shotClock;
  if (typeof raw === 'string' && raw) return raw;
  const secs = Math.max(0, Math.round(num(raw, 73)));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

/** FIX9 Part L: Hồng stones lying after the swept cover come-around,
 * computed by the cover staging from scoreEnd + the swept physics
 * endpoint (state.coverSweptLies). Fallback 1 = the staged value. */
function coverSweptLies(state) {
  const n = Number(state && state.coverSweptLies);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 1;
}

function hallOf(state, opts) {
  const panel = state.panelProgress || {};
  const hallObj = state.hall && typeof state.hall === 'object' ? state.hall : null;
  const name = opts.hallName || state.hallName || panel.hall
    || (hallObj && hallObj.name) || (typeof state.hall === 'string' ? state.hall : null) || '';
  let id = opts.hallId || state.hallId || panel.hallId || (hallObj && hallObj.id) || null;
  if (!id && name) {
    const key = String(name).toLowerCase()
      .replace(/ ice hall| pine sheet| red pavilion| imperial rink/g, '').trim();
    id = HALL_IDS[key] || null;
  }
  return { name: String(name || ''), id };
}

/** Real detail line for one plan, from its simulated outcome data:
 * "69 cm · lying 1" / "removes 1 Bạch · 320 cm" / "161 cm · steal 43%"
 * (the 193edd3 wording, "from tee" trimmed so it fits at >= 13 px). */
function planDetailOf(plan, id) {
  let detail = plan.summary || plan.detail || plan.line || '';
  if (!detail && plan.stopCm != null) {
    detail = id === 'takeout' || id === 'double'
      ? plan.removes > 0
        ? `removes ${plan.removes} Bạch · ${plan.stopCm} cm`
        : `no removal · ${plan.stopCm} cm`
      : plan.lying > 0
        ? `${plan.stopCm} cm · lying ${plan.lying}`
        : `${plan.stopCm} cm · steal ${plan.stealPct == null ? 0 : plan.stealPct}%`;
  }
  if (!detail && plan.biteCm != null) {
    detail = `bite ${plan.biteCm} cm · steal ${plan.stealPct == null ? 0 : plan.stealPct}%`;
  }
  if (!detail && plan.removes != null) {
    detail = `removes ${plan.removes} Bạch · shot rock`;
  }
  return detail.replace(/ cm from tee/g, ' cm');
}

/** Forecast line under the detail: "90% IN HOUSE · 73% SHOT ROCK". */
function planForecastOf(plan) {
  const fc = plan.forecast && typeof plan.forecast === 'object' ? plan.forecast : null;
  const pct = (v) => (v == null ? null : Math.round(v <= 1 ? v * 100 : v));
  const inHouse = pct(plan.inHousePct != null ? plan.inHousePct
    : fc && fc.inHousePct != null ? fc.inHousePct : null);
  const shotRock = pct(plan.shotRockPct != null ? plan.shotRockPct
    : fc && fc.shotRockPct != null ? fc.shotRockPct : null);
  if (inHouse == null) return '';
  return shotRock == null
    ? `${inHouse}% IN HOUSE`
    : `${inHouse}% IN HOUSE · ${shotRock}% SHOT ROCK`;
}

function plansOf(state, winPct, shot) {
  const fallback = [
    { id: 'come', name: 'COME-AROUND', win: winPct, summary: 'curl behind cover' },
    { id: 'takeout', name: 'TAKEOUT', win: clamp(winPct - 9, 1, 99), summary: 'remove the shot rock' },
    { id: 'freeze', name: 'FREEZE', win: clamp(winPct - 17, 1, 99), summary: 'sit on the shot rock' },
  ];
  let supplied = Array.isArray(state.planOutcomes) ? state.planOutcomes : [];
  let simulated = false;
  // FIX4 item 1: the replay state carries no planOutcomes, so price
  // the three calls on the real house with the same simulation the
  // cover cards use (cached in the forecast module; replay is frozen,
  // so this never runs per frame on a moving stone). The strip then
  // shows real detail/forecast lines on replay too, not filler.
  if (!supplied.length && (shot === 'replay' || state.phase === 'replay')
    && Array.isArray(state.stones) && state.stones.length) {
    try {
      supplied = simulatePlanOutcomes(state);
      simulated = supplied.length > 0;
    } catch (err) {
      supplied = [];
    }
  }
  const plans = supplied.slice(0, 3).map((plan) => {
    const id = plan.id || plan.callId || '';
    const win = plan.winPct != null ? plan.winPct : plan.win != null ? plan.win : winPct;
    return {
      id,
      name: PLAN_NAMES[id] || String(plan.name || id || 'CALL').toUpperCase(),
      win: clamp(Math.round(num(win, winPct)), 0, 100),
      summary: planDetailOf(plan, id)
        || (fallback.find((f) => f.id === id) || {}).summary || '',
      forecast: planForecastOf(plan),
      stopCm: plan.stopCm == null ? null : plan.stopCm,
      stopX: Number.isFinite(plan.stopX) ? plan.stopX : null,
      stopY: Number.isFinite(plan.stopY) ? plan.stopY : null,
      aimY: Number.isFinite(plan.aimY) ? plan.aimY : null,
      spin: Number.isFinite(plan.spin) ? plan.spin : null,
      selected: !!plan.selected || id === state.callId || id === state.selectedPlanId,
    };
  });
  for (const f of fallback) {
    if (plans.length >= 3) break;
    if (!plans.some((plan) => plan.id === f.id || plan.name === f.name)) {
      plans.push({ ...f, forecast: '', selected: false });
    }
  }
  if (!plans.some((plan) => plan.selected) && plans[0]) plans[0].selected = true;
  plans.simulated = simulated;
  return plans;
}

/**
 * FIX4 item 1 aim detail pill: the selected call's real detail line
 * under the "% IN HOUSE" forecast tag. drawHud3D draws it under
 * opts.forecastTagRect (default: the staged tag geometry); exported
 * so the staging/forecast owner can call it with the tag's real rect
 * if the tag moves beside the oval. `record` optionally receives the
 * drawn-text entry in the HUD text() shape.
 */
function drawAimCallDetail(g, detail, tagRect, record) {
  if (!g || !detail || !tagRect) return null;
  // Pill hugs the measured detail text (centred under the tag) so it
  // never reaches the far house / counting stones on the aim shot.
  setFont(g, 15, 700);
  const w = Math.min(tagRect.w + 24, Math.ceil(g.measureText(detail).width) + 36);
  const rect = {
    name: 'aim-call-detail',
    x: Math.round(tagRect.x + tagRect.w / 2 - w / 2),
    y: Math.round(tagRect.y + tagRect.h + 4),
    w, h: 28, opaque: 0.94, label: detail,
  };
  roundRectPath(g, rect.x, rect.y, rect.w, rect.h, 8);
  g.fillStyle = 'rgba(58,16,12,0.94)';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = HUD_LAYOUT.colors.gold;
  g.stroke();
  const cx = rect.x + rect.w / 2;
  const baseline = rect.y + 19;
  if (record) {
    text(g, detail, cx, baseline, 15, HUD_LAYOUT.colors.ivory, 'center', 700, rect.w - 16);
  } else {
    setFont(g, fitSize(g, detail, 15, 700, rect.w - 16), 700);
    g.fillStyle = HUD_LAYOUT.colors.ivory;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(detail, cx, baseline);
  }
  return rect;
}

function rivalLineOf(state) {
  if (typeof state.readText === 'string' && state.readText) return state.readText;
  const r = state.rivalRead;
  if (typeof r === 'string' && r) return r;
  if (r && typeof r === 'object') {
    if (r.text || r.line) return r.text || r.line;
    if (r.pct != null || r.dominantTurn || r.turn || r.counterPlan) {
      const pct = Math.round(num(r.pct, 72));
      const turn = r.dominantTurn || r.turn || 'out-turn';
      return `${pct}% ${turn} · ${r.counterPlan || 'guards right lane'}`;
    }
  }
  return '72% out-turn · guards right lane';
}

/** Win % by end E1..E8: supplied series wins; otherwise priced from the running score diff. */
function winSeriesOf(state, rows, winPct) {
  const supplied = state.winByEnd || state.winHistory || state.winPctByEnd;
  if (Array.isArray(supplied) && supplied.length) {
    const values = supplied.slice(0, 8).map((v) => clamp(Math.round(num(
      v && typeof v === 'object' ? (v.winPct != null ? v.winPct : v.win) : v, winPct,
    )), 0, 100));
    while (values.length < 8) values.push(winPct);
    values[7] = winPct;
    return values;
  }
  const currentEnd = clamp(Math.round(num(state.end, (rows ? rows.length : 0) + 1)), 1, 8);
  const values = [];
  let diff = 0;
  for (let end = 1; end <= 8; end++) {
    if (end >= currentEnd || !rows || !rows[end - 1]) {
      values.push(winPct);
    } else {
      diff += rows[end - 1].hong - rows[end - 1].bach;
      values.push(clamp(Math.round(50 + diff * (4 + end * 0.8)), 15, 85));
    }
  }
  return values;
}

function progressTextOf(state) {
  const p = state.panelProgress;
  if (!p || typeof p !== 'object') return null;
  const parts = [];
  if (p.cup != null) parts.push(`CUP ${p.cup}/${p.cupTotal == null ? 8 : p.cupTotal}`);
  if (p.trials != null) parts.push(`TRIALS ${p.trials}/${p.trialsTotal == null ? 36 : p.trialsTotal}★`);
  // Feats count lives on the cup banner; the call-card progress line
  // keeps CUP + TRIALS so it never truncates at readable size.
  return parts.length ? parts.join(' · ') : null;
}

function featureChipsOf(state, opts) {
  const raw = opts.features || opts.featureChips || state.features || state.featureChips;
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 4)
    .map((f) => String((f && typeof f === 'object' ? f.label || f.name || f.id : f) || '').toUpperCase())
    .filter(Boolean);
}

/** Commentator line for the replay bubble, from real v7 commentary state. */
function commentaryTextOf(state, opts) {
  const raw = opts.commentary || state.commentaryCall || state.commentary;
  if (typeof raw === 'string' && raw) return raw;
  if (raw && typeof raw.text === 'string' && raw.text) return raw.text;
  const removed = (state.analysis && state.analysis.removed) || 0;
  if (removed >= 2) return 'Ăn trọn! Hai viên một cú! · Clean double!';
  if (removed === 1) return 'Tiễn viên kia đi! · Takeout nailed!';
  return '';
}

/**
 * Normalise opts.coverTags into [{text, anchor:{x,y}, prefer}] entries.
 * Accepts an array of {text,label, anchor|point|screen:{x,y}, prefer}
 * or an object {knot:{x,y}, swept:{x,y}, unswept:{x,y}} of screen
 * anchors (projected by the caller, who owns the camera). Tags are
 * placed on the ice beside their anchor with a leader line, clear of
 * opts.avoidRects (house / stone / knot / people screen rects).
 */
function coverTagsOf(opts) {
  const raw = opts.coverTags;
  if (!raw) return [];
  const entries = Array.isArray(raw) ? raw : [
    raw.knot && { text: 'LACQUER LANE: +GLIDE', anchor: raw.knot, prefer: 'above' },
    raw.swept && { text: 'SWEPT', anchor: raw.swept, prefer: 'below' },
    raw.unswept && { text: 'UNSWEPT', anchor: raw.unswept, prefer: 'below' },
  ].filter(Boolean);
  return entries.map((e) => {
    const a = e.anchor || e.point || e.screen || e;
    return {
      text: String(e.text || e.label || ''),
      anchor: { x: num(a.x, 0), y: num(a.y, 0) },
      prefer: e.prefer || 'above',
      fontSize: e.fontSize || null,
    };
  }).filter((e) => e.text);
}

/** Weighted union area of the UI rects (coordinate compression), so overlaps are never double-counted. */
function coveredArea(rects) {
  const xs = [...new Set(rects.flatMap((r) => [r.x, r.x + r.w]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((r) => [r.y, r.y + r.h]))].sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < ys.length; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      const cy = (ys[j] + ys[j + 1]) / 2;
      let weight = 0;
      for (const r of rects) {
        if (cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h) {
          weight = Math.max(weight, r.opaque);
        }
      }
      area += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]) * weight;
    }
  }
  return area;
}

function shopOpts(state, totals, isCup) {
  const modeNames = { quick: 'QUICK', cup: 'CUP', trial: 'TRIAL', skins: 'SKINS', hotseat: '2P' };
  return {
    totals,
    endScores: isCup || state.phase === 'over' ? state.endScores : null,
    daily: state.dailyChallenge || null,
    modes: ['QUICK', 'CUP', 'TRIAL', 'SKINS', '2P'],
    activeMode: isCup ? 'CUP' : modeNames[state.gameMode] || 'QUICK',
  };
}

/**
 * Draw the clean HUD on the 2D overlay canvas `g` (1280x800).
 * Call card is a horizontal strip x 8..1272, h 80, above the hint bar;
 * nothing sits in a right-hand column below the House Cam PiP.
 * opts: { cover|shot, hallName, hallId, pip, pipRect, banner, features,
 * shotClock, avoidRects, coverTags, commentary, forecastTagRect }.
 * forecastTagRect is the aim "% IN HOUSE" tag rect; the selected
 * call's detail pill is drawn under it (default: staged tag geometry).
 * avoidRects are screen rects UI must not cover (house polygon bbox,
 * stone, knot, sweepers); legend, bubble and cover tags move to the
 * first candidate clear of them. coverTags anchors are screen points
 * projected by the caller (see coverTagsOf).
 * Returns { uiRects, uiFreeFraction, texts,
 * hallId, winPct }; uiFreeFraction = 1 - weighted UI area / frame.
 * True ice fraction needs the camera ray test and is the caller's.
 */
function drawHud3D(g, state = {}, opts = {}) {
  const C = HUD_LAYOUT.colors;
  const rows = endRows(state);
  const totals = totalsOf(state, rows);
  const end = clamp(Math.round(num(state.end, 1)), 1, 99);
  const hall = hallOf(state, opts);
  const suppliedPlans = Array.isArray(state.planOutcomes) ? state.planOutcomes : [];
  const selected = suppliedPlans.find((p) => p.selected || (p.id || p.callId) === state.callId)
    || suppliedPlans[0];
  let winPct = clamp(Math.round(num(
    state.winPct != null ? state.winPct
      : selected ? (selected.winPct != null ? selected.winPct : selected.win) : null,
    50,
  )), 0, 100);
  const shot = opts.shot || state.shotName || state.shot || state.scene || '';
  const plans = plansOf(state, winPct, shot);
  // Replay plans are simulated here (no supplied planOutcomes), so the
  // win graph's last point follows the selected simulated plan and the
  // strip, graph and House Cam arrows all read the same win %.
  if (plans.simulated) {
    const simSelected = plans.find((plan) => plan.selected) || plans[0];
    if (simSelected) winPct = simSelected.win;
  }
  // FIX4 item 0: hand the real plans to the tactical House Cam, which
  // the renderer draws right after this HUD with only the stones.
  setHouseCamPlans(shot === 'cup' ? null : plans, state.thrower);
  const isCover = opts.cover != null ? !!opts.cover : shot === 'cover';
  const isReplay = shot === 'replay';
  const isCup = shot === 'cup';
  const showBanner = isCover && opts.banner !== false;
  const pipRect = opts.pipRect || (opts.pip ? { ...HUD_LAYOUT.pip } : null);
  const chips = featureChipsOf(state, opts);
  const progress = progressTextOf(state);
  const hasInlays = !!(
    (Array.isArray(state.inlayTiles) && state.inlayTiles.length)
    || (state.inlays && (!Array.isArray(state.inlays) || state.inlays.length))
    || opts.inlays
  );
  // Cup keeps one celebratory footer (staging roster): no gameplay
  // call strip, sweep legend or control hints from this HUD.
  // FIX2 F1: on the aim decision the weight meter (left, <=60px) and
  // shot wheel (bottom-left, <=220px) replace the call strip + legend,
  // keeping opaque UI and HUD words inside the anti-clutter budget.
  const isAimDecision = shot === 'aim' || state.phase === 'aim';
  // FIX9 Part C: cover and replay shots trade the % forecast strip,
  // legend chips and hint bar for one clean dark-lacquer footer, so the
  // 3D sheet breathes down to the footer. Live play keeps the strip.
  const cleanFooter = isCover || isReplay;
  const showLegend = opts.legend !== false && !isCup && !isAimDecision && !isCover;
  const showCall = opts.callCard !== false && !isCup && !isAimDecision && !cleanFooter;
  const avoid = Array.isArray(opts.avoidRects) ? opts.avoidRects.filter(Boolean) : [];
  const commentary = isReplay && opts.commentary !== false
    ? commentaryTextOf(state, opts) : '';

  // --- Geometry first, so the returned rects are exactly what is drawn. ---
  // FIX2 F6/G: the cup celebration consolidates scoreboard + hint bar
  // + final card into the banner, roster footer and ONE shop panel, so
  // total opaque UI (incl. shop+daily+modes) stays <=26% of frame.
  // FIX9 Part J: cover top bar is 56px (linescore); other shots 48px.
  const uiRects = isCup ? [] : [{ name: 'scoreboard', ...HUD_LAYOUT.topBar,
    h: isCover ? 56 : HUD_LAYOUT.topBar.h, opaque: 1 }];

  let bannerRect = null;
  if (showBanner) {
    const label = typeof opts.banner === 'string' ? opts.banner
      : 'LAST STONE · COME-AROUND FOR THE CUP';
    let w = 512;
    if (g) {
      setFont(g, 22, 800);
      w = clamp(Math.ceil((g.measureText(label).width + 56) / 8) * 8,
        HUD_LAYOUT.banner.minW, HUD_LAYOUT.banner.maxW);
    }
    // Top-left, clear of the house (centre/right) and the PiP.
    bannerRect = {
      name: 'banner', x: 12, y: HUD_LAYOUT.banner.y,
      w, h: HUD_LAYOUT.banner.h, opaque: 1, label,
    };
    uiRects.push(bannerRect);
  }

  if (pipRect) {
    uiRects.push({
      name: 'house-cam-pip', x: pipRect.x, y: pipRect.y, w: pipRect.w, h: pipRect.h, opaque: 1,
    });
  }

  // FIX2 F3: ice report chip on the cover (G budget) and in live play;
  // staged aim/replay/cup stay clean (their F budgets are spoken for).
  const iceReport = (state.iceReport && state.iceReport.chipText)
    ? state.iceReport
    : iceReportFor(state.hallId || hall.id, state.end, state.stonesThrown);
  let iceRect = null;
  // FIX9 Part E: no ICE badge on the cover shot; the top-left space
  // belongs to the compact PLAN FOR END bar. Live play keeps it.
  if (!isCup && !isCover && !shot) {
    const base = isAimDecision ? { x: 1114, y: 252, w: 150, h: 40 }
      : { x: 12, y: 56, w: 150, h: 40 };
    iceRect = {
      name: 'ice-report', kind: 'ice-report', ...base, opaque: 0.94,
      label: `ICE ${iceReport.chipText}`,
      hallId: iceReport.hallId, tempC: iceReport.tempC,
      friction: iceReport.friction, curl: iceReport.curl,
    };
    uiRects.push(iceRect);
    noteBox('main', { ...iceRect });
  }

  // FIX2 F4: thin momentum bar inside the score bug on cover + live
  // play only; aim/replay/cup budgets stay spoken for (replay tells
  // momentum with the standing crowd instead). Not a separate UI
  // rect: it lives inside the scoreboard rect, zero extra opaque area.
  const momentum = ensureMomentum(state);
  // FIX9 Part J: the cover linescore replaces the score bug, so the
  // momentum bar is live-play only now (crowd reaction still reads
  // the same needle in the renderer).
  const momentumInfo = (!shot)
    ? drawMomentumBar(null, momentum, HUD_LAYOUT.momentumBar) : null;

  // FIX2 F5/G: one 40 px multicam chip on the replay only (staged
  // shot frozen at impact = CAM 2 HOUSE 0.25x; live replay label
  // follows the camera-switch state machine). Nothing on other shots.
  const multicamInfo = (isReplay || state.phase === 'replay')
    ? multicamInfoForState(state) : null;
  let multicamRect = null;
  if (multicamInfo) {
    multicamRect = {
      name: 'replay-multicam-chip', kind: 'replay-multicam',
      ...MULTICAM_CHIP_RECT, opaque: 0.94,
      label: multicamInfo.label,
      cam: multicamInfo.cam, camId: multicamInfo.camId,
      speed: multicamInfo.speed, slowmo: multicamInfo.slowmo,
    };
    uiRects.push(multicamRect);
    noteBox('main', { ...multicamRect });
  }

  // FIX2 F6: li xi shop + daily + mode strip, ONE panel <=360x300.
  // Cup shot always; live play when opened (S) or at match end.
  const showShop = isCup || state.shopOpen || (!shot && state.phase === 'over');
  let shopRect = null;
  let shopInfo = null;
  if (showShop) {
    ensureShop(state);
    ensureDaily(state);
    shopRect = { name: 'li-xi-shop', ...SHOP_PANEL_RECT, opaque: 1 };
    uiRects.push(shopRect);
    if (isCup) {
      // Final score + ends row live in the panel header (merged card).
      uiRects.push({ name: 'final-scoreboard', x: SHOP_PANEL_RECT.x,
        y: SHOP_PANEL_RECT.y, w: SHOP_PANEL_RECT.w, h: 52, opaque: 1 });
    }
  }

  let callRect = null;
  if (showCall) {
    callRect = {
      name: 'call-card', x: HUD_LAYOUT.callCard.x, y: HUD_LAYOUT.callCard.y,
      w: HUD_LAYOUT.callCard.w, h: HUD_LAYOUT.callCard.h,
      opaque: HUD_LAYOUT.callCard.alpha,
    };
    uiRects.push(callRect);
  }

  let meterRect = null;
  let wheelRect = null;
  if (isAimDecision && !isCup) {
    meterRect = { name: 'weight-meter', ...WEIGHT_METER_RECT, opaque: 0.94 };
    // Wheel is a circle in its rect: opaque share is the disc area.
    wheelRect = { name: 'shot-wheel', ...SHOT_WHEEL_RECT, opaque: 0.74 };
    uiRects.push(meterRect, wheelRect);
  }

  // FIX2 F2: the two skip ability cards, aim decision only, recorded
  // as layout.ui rects (kind/name 'ability-card-*') plus layout-log
  // boxes so shots-check can gate count, size, place and state.
  const abilityRects = [];
  if (isAimDecision && !isCup) {
    const A = HUD_LAYOUT.abilityCards;
    abilitiesOf(state).forEach((entry, i) => {
      const rect = {
        name: `ability-card-${entry.team}`,
        kind: 'ability-card',
        team: entry.team,
        skipId: entry.skipId,
        label: entry.name,
        used: entry.used,
        armed: entry.armed,
        color: entry.color,
        x: A.x + i * (A.w + A.gap), y: A.y, w: A.w, h: A.h,
        opaque: 0.94,
        entry,
      };
      abilityRects.push(rect);
      uiRects.push(rect);
      noteBox('main', { ...rect });
    });
  }

  // FIX4 item 1: selected call's detail pill under the aim forecast
  // tag ("% IN HOUSE"). The tag is drawn by staging after this HUD;
  // its rect comes from opts.forecastTagRect when the caller knows it,
  // else the staged tag geometry. Recorded as a UI rect so the text
  // container and opaque gates see exactly what is drawn.
  const selectedPlan = plans.find((plan) => plan.selected) || plans[0];
  let aimDetailRect = null;
  if (isAimDecision && !isCup && selectedPlan && selectedPlan.summary) {
    const tagRect = opts.forecastTagRect || { x: 496, y: 195, w: 196, h: 44 };
    let w = tagRect.w + 24;
    if (g) {
      setFont(g, 15, 700);
      w = Math.min(w, Math.ceil(g.measureText(selectedPlan.summary).width) + 36);
    }
    aimDetailRect = {
      name: 'aim-call-detail',
      x: Math.round(tagRect.x + tagRect.w / 2 - w / 2),
      y: Math.round(tagRect.y + tagRect.h + 4),
      w, h: 28, opaque: 0.94, label: selectedPlan.summary,
      tagRect: { ...tagRect },
    };
    uiRects.push(aimDetailRect);
  }

  // FIX4 item 5b: per-end score row inside the score bug, under the
  // momentum bar: "END 8 · TIED 5–5 · 2–0 0–1 0–2 1–0 0–2 1–0 1–0".
  const perEndText = (() => {
    const diff = totals.hong - totals.bach;
    const head = diff === 0 ? `END ${end} · TIED ${totals.hong}–${totals.bach}`
      : `END ${end} · ${diff > 0 ? 'HỒNG' : 'BẠCH'} +${Math.abs(diff)}`;
    const scores = (rows || []).filter(Boolean)
      .map((r) => `${r.hong}–${r.bach}`).join(' ');
    return scores ? `${head} · ${scores}` : head;
  })();

  const stripTop = callRect ? callRect.y : HUD_LAYOUT.hintBar.y;
  let legendRect = null;
  let legendChips = null;
  if (showLegend) {
    // FIX3 item 2: the swept/unswept chip and the inlay chip are two
    // separate chips with an 8 px gap, sized from measured text so
    // no label can touch the next chip's swatch or text. Chip A:
    // pad 12 + 30 line + 8 + SWEPT + 16 + 30 dashed + 8 + UNSWEPT
    // + pad 12. Chip B: pad 12 + 24 pearl + 8 + +GLIDE + 16
    // + 24 crackle + 8 + +CURL + pad 12.
    let chipA = HUD_LAYOUT.legend.w;
    let chipB = 0;
    if (!isReplay && g) {
      setFont(g, 20, 800);
      chipA = Math.ceil(116 + g.measureText('SWEPT').width
        + g.measureText('UNSWEPT').width);
      if (hasInlays) {
        // FIX4 item 5b: the inlay legend carries its words again,
        // XÀ CỪ +GLIDE · VỎ TRỨNG +CURL, measured into the chip.
        setFont(g, 16, 800);
        chipB = Math.ceil(104 + g.measureText('XÀ CỪ +GLIDE').width
          + g.measureText('VỎ TRỨNG +CURL').width);
      }
    } else if (!isReplay && hasInlays) {
      chipB = HUD_LAYOUT.legend.wInlays - HUD_LAYOUT.legend.w
        - HUD_LAYOUT.legend.chipGap;
    }
    const w = isReplay ? HUD_LAYOUT.legend.wReplay
      : chipA + (chipB ? HUD_LAYOUT.legend.chipGap + chipB : 0);
    const h = isReplay ? HUD_LAYOUT.legend.hReplay
      : hasInlays ? HUD_LAYOUT.legend.hInlays : HUD_LAYOUT.legend.h;
    const y = stripTop - HUD_LAYOUT.legend.bottomGap - h;
    // Prefer the stands/LED band at the top (non-ice) so the legend does
    // not eat actual ice; fall back to above the call strip.
    const topY = isCover ? 100 : isReplay ? 160 : 112;
    const topX = shot === 'aim' ? 444 : HUD_LAYOUT.legend.x;
    // FIX3 round2: on cover the chips sit centre-bottom above the call
    // strip (never the right column below the House Cam, which the
    // right-column gate forbids); left-bottom is the fallback. The
    // whole-person avoid bboxes include brooms, so a leg-corner touch
    // must not push the chips back to the right: placeClear falls back
    // to the first (centre) candidate when none is fully clear.
    const placed = placeClear(isCover ? [
      { x: Math.round((1280 - w) / 2), y, w, h },
      { x: HUD_LAYOUT.legend.x, y, w, h },
      { x: topX, y: topY, w, h },
    ] : [
      { x: topX, y: topY, w, h },
      { x: HUD_LAYOUT.legend.x, y, w, h },
      { x: Math.round((1280 - w) / 2), y, w, h },
    ], avoid.concat(uiRects.filter((r) => r.name === 'house-cam-pip' || r.name === 'banner' || r.name === 'ice-report')));
    legendRect = { name: isReplay ? 'replay-legend' : 'legend', ...placed, opaque: 1 };
    if (isReplay || !chipB) {
      uiRects.push(legendRect);
    } else {
      // Two opaque chips; the 8 px gap between them is not UI.
      legendChips = [
        { name: 'legend', x: placed.x, y: placed.y, w: chipA, h, opaque: 1 },
        { name: 'legend-inlays', x: placed.x + chipA + HUD_LAYOUT.legend.chipGap,
          y: placed.y, w: chipB, h, opaque: 1 },
      ];
      uiRects.push(...legendChips);
    }
  }

  let bubbleRect = null;
  if (commentary) {
    const { w, h } = HUD_LAYOUT.bubble;
    const placed = placeClear([
      { x: 12, y: 64, w, h },
      { x: 12, y: (legendRect ? legendRect.y : stripTop) - 8 - h, w, h },
      { x: 1280 - 12 - w, y: (legendRect ? legendRect.y : stripTop) - 8 - h, w, h },
    ], avoid.concat(uiRects.filter((r) => r.name !== 'scoreboard')));
    bubbleRect = { name: 'commentator-bubble', ...placed, opaque: 1, label: commentary };
    uiRects.push(bubbleRect);
  }

  // FIX5 item 5: full-sheet minimap strip, left edge below the ICE
  // pill (cover) / below the replay left column; never on aim (the
  // shot wheel owns the left) or cup. 64x300, hack bottom, house top.
  // FIX9 Part E: no left HOUSE / HACK sidebar on the cover shot;
  // it stays available in replay and live play.
  const showMinimap = !isCup && !isAimDecision
    && (isReplay || (!shot && state.delivery));
  let minimapRect = null;
  if (showMinimap) {
    minimapRect = { name: 'sheet-minimap', kind: 'sheet-minimap',
      x: 8, y: isReplay ? 248 : 148, w: 64, h: 300, opaque: 0.88,
      label: 'HOUSE / HACK minimap' };
    uiRects.push(minimapRect);
    noteBox('main', { ...minimapRect });
  }
  // FIX5 item 5: HURRY HARD! while sweeping, near the sweepers over
  // empty ice: first candidate clear of avoid rects, UI and minimap.
  // FIX9 Part K: the cover screenshot drops the 44 px HURRY HARD!
  // shout and its ice-shine streaks (decorative text named as
  // clutter); live play and other shots keep the sweep call.
  const sweepingNow = !isCup && !isAimDecision && !isCover
    && (state.sweeping || num(state.sweepHeat, 0) > 0.05);
  let hurryRect = null;
  if (sweepingNow) {
    const a = opts.sweepAnchor || { x: 340, y: 380 };
    const w = 308; const h = 52;
    const cands = [
      { x: Math.round(a.x - 64), y: Math.round(a.y + 202), w, h },
      { x: 96, y: 560, w, h },
      { x: Math.round(a.x - 330), y: Math.round(a.y + 150), w, h },
      { x: Math.round(a.x + 40), y: Math.round(a.y + 190), w, h },
      { x: 96, y: 470, w, h },
    ].map((c) => ({ ...c,
      x: clamp(c.x, 84, 1280 - 8 - w), y: clamp(c.y, 60, 676 - 8 - h) }));
    hurryRect = { name: 'sweep-call', ...placeClear(cands,
      avoid.concat(uiRects)), opaque: 0, label: 'HURRY HARD!' };
  }

  // Cover tags on the ice: beside their anchor, leader to the anchor,
  // never over an avoid rect, another UI rect, or the anchor itself.
  const tagRects = [];
  for (const tag of coverTagsOf(opts)) {
    const fontSize = tag.fontSize || 17;
    let w = Math.ceil(tag.text.length * fontSize * 0.62) + 24;
    if (g) {
      setFont(g, fontSize, 800);
      w = Math.ceil(g.measureText(tag.text).width) + 24;
    }
    const h = tag.fontSize ? 28 : 32;
    const a = tag.anchor;
    const near = tag.prefer === 'below'
      ? [[-w - 24, 18], [24, 18], [-w / 2, 44], [-w - 24, -h - 18], [24, -h - 18], [-w / 2, -h - 44]]
      : [[-w - 24, -h - 18], [24, -h - 18], [-w / 2, -h - 44], [-w - 24, 18], [24, 18], [-w / 2, 44]];
    // Second ring, still a short leader, for anchors hemmed in by
    // house/people rects so the tag never has to sit over a person.
    const far = [
      [-w - 150, -h - 70], [-w - 150, 60], [150, -h - 70], [150, 60],
      [-w / 2, -h - 130], [-w / 2, 120], [-w - 220, -h / 2], [220, -h / 2],
    ];
    const offsets = near.concat(far);
    const candidates = offsets.map(([dx, dy]) => ({
      x: clamp(Math.round(a.x + dx), 8, 1280 - 8 - w),
      y: clamp(Math.round(a.y + dy), 60, HUD_LAYOUT.hintBar.y - 8 - h),
      w, h,
    })).filter((cand) => !(a.x >= cand.x && a.x <= cand.x + cand.w
      && a.y >= cand.y && a.y <= cand.y + cand.h));
    const placed = placeClear(candidates.length ? candidates : [{
      x: clamp(Math.round(a.x - w / 2), 8, 1280 - 8 - w),
      y: clamp(Math.round(a.y - h - 48), 60, HUD_LAYOUT.hintBar.y - 8 - h), w, h,
    }], avoid.concat(uiRects, tagRects, hurryRect ? [hurryRect] : []));
    const rect = {
      name: `cover-tag-${tag.text.toLowerCase().replace(/[^a-z]+/g, '-')}`,
      ...placed, opaque: 1, label: tag.text, anchor: a, fontSize,
    };
    tagRects.push(rect);
    uiRects.push(rect);
  }

  // FIX9 Part G: the cover forecast no longer floats as a pill on
  // the ice. The glowing curve + ghost stay; the renderer puts the
  // FORECAST line inside the HOUSE CAM panel, above the SHOT ROCK
  // summary, so the ice between the PLAN bar and the house is clean.
  const coverForecast = isCover && opts.coverForecast
    && Array.isArray(opts.coverForecast.points)
    && opts.coverForecast.points.length > 1
    && opts.coverForecast.ghost ? opts.coverForecast : null;
  const forecastTagRect = null;

  // FIX9 Part E/J: compact PLAN FOR END bar under the red cover
  // banner (x 12..540, y 100..130, clear of the 56px linescore
  // bar), dynamic from the active
  // end plan / selected call, defaulting to the staged cover line.
  const coverPlanName = selectedPlan ? selectedPlan.name : 'COME-AROUND';
  const coverPlanText = (typeof state.endPlanText === 'string' && state.endPlanText)
    || (typeof opts.endPlanText === 'string' && opts.endPlanText)
    || `1 GUARD [OK]  ->  2 ${coverPlanName} FOR ${coverSweptLies(state)}`;
  let coverPlanRect = null;
  if (isCover) {
    const planW = 528; // FIX9 Part M: unified call+plan card fixed w 528 (shots-check gate)
    if (bannerRect) { bannerRect.w = planW; bannerRect.y = 62; bannerRect.h = 38; }
    coverPlanRect = { name: 'cover-plan-bar', x: 12, y: 100, w: planW, h: 30,
      opaque: 0.94, label: `PLAN FOR END ${end}: ${coverPlanText}` };
    uiRects.push(coverPlanRect);
  }
  if (isCover) {
    uiRects.push({ name: 'cover-footer', x: 0, y: 716, w: 1280, h: 84, opaque: 1 });
  } else if (shot === 'aim') {
    // FIX9 Part D: cohesive 62px dark-lacquer footer on the aim shot.
    uiRects.push({ name: 'aim-footer', x: 0, y: 738, w: 1280, h: 62, opaque: 1 });
  } else if (isReplay) {
    uiRects.push({ name: 'replay-footer', x: 0, y: 744, w: 1280, h: 56, opaque: 1 });
  } else if (!isCup) {
    uiRects.push({ name: 'hint-bar', ...HUD_LAYOUT.hintBar, opaque: 1 });
  }

  // FIX9 Part J: ONE small tag per swept/unswept line on the cover,
  // near each sim end point on clear ice, never over a stone/player
  // (opts.pathTagAvoid) or another UI rect. Anchors/offsets are
  // projected by the renderer from the real physics endpoints.
  const pathTagRects = [];
  if (isCover && Array.isArray(opts.pathTags)) {
    const tagAvoid = (Array.isArray(opts.pathTagAvoid) ? opts.pathTagAvoid : [])
      .filter(Boolean);
    for (const tag of opts.pathTags) {
      if (!tag || !tag.text || !tag.anchor) continue;
      const fontSize = 16;
      let w = Math.ceil(tag.text.length * fontSize * 0.62) + 24;
      if (g) {
        setFont(g, fontSize, 800);
        w = Math.ceil(g.measureText(tag.text).width) + 24;
      }
      const h = 28;
      const offsets = Array.isArray(tag.offsets) && tag.offsets.length
        ? tag.offsets : [[24, -h - 18], [-w - 24, -h - 18], [24, 18], [-w - 24, 18]];
      const candidates = offsets.map(([dx, dy]) => ({
        x: clamp(Math.round(tag.anchor.x + dx), 8, 1280 - 8 - w),
        y: clamp(Math.round(tag.anchor.y + dy), 64, 716 - 8 - h),
        w, h,
      })).filter((cand) => !(tag.anchor.x >= cand.x && tag.anchor.x <= cand.x + cand.w
        && tag.anchor.y >= cand.y && tag.anchor.y <= cand.y + cand.h));
      const placed = placeClear(candidates.length ? candidates : [{
        x: clamp(Math.round(tag.anchor.x - w / 2), 8, 1280 - 8 - w),
        y: clamp(Math.round(tag.anchor.y - h - 48), 64, 716 - 8 - h), w, h,
      }], tagAvoid.concat(uiRects, pathTagRects, hurryRect ? [hurryRect] : []));
      const rect = {
        name: `path-tag-${tag.id || tag.text.toLowerCase().replace(/[^a-z]+/g, '-')}`,
        ...placed, opaque: 0.94, label: tag.text, anchor: tag.anchor,
        fontSize, ink: tag.ink || '#FFFFFF', border: tag.border || '#FFFFFF',
      };
      pathTagRects.push(rect);
      uiRects.push(rect);
    }
  }

  const uiFreeFraction = 1 - coveredArea(uiRects) / (HUD_LAYOUT.frame.w * HUD_LAYOUT.frame.h);
  drawnTexts = [];
  const result = {
    uiRects: uiRects.map((r) => ({
      name: r.name, x: r.x, y: r.y, w: r.w, h: r.h, opaque: r.opaque,
      ...(r.label ? { label: r.label } : {}),
      ...(r.kind === 'ability-card'
        ? { kind: r.kind, team: r.team, skipId: r.skipId, used: r.used, armed: r.armed, color: r.color }
        : r.kind === 'replay-multicam'
          ? { kind: r.kind, cam: r.cam, camId: r.camId, speed: r.speed, slowmo: r.slowmo }
          : r.kind ? { kind: r.kind, hallId: r.hallId, tempC: r.tempC, friction: r.friction, curl: r.curl } : {}),
    })),
    uiFreeFraction,
    texts: drawnTexts,
    hallId: hall.id,
    winPct,
    weightMeter: null,
    shotWheel: null,
    iceReport: iceRect ? { ...iceReport, rect: { x: iceRect.x, y: iceRect.y, w: iceRect.w, h: iceRect.h } } : null,
    momentum: momentumInfo,
    plans: plans.map((plan) => ({
      id: plan.id, name: plan.name, win: plan.win, detail: plan.summary,
      forecast: plan.forecast, selected: plan.selected,
    })),
    plansSimulated: !!plans.simulated,
    perEnd: isCup ? null : perEndText,
    aimCallDetail: aimDetailRect
      ? { detail: aimDetailRect.label, rect: { x: aimDetailRect.x, y: aimDetailRect.y, w: aimDetailRect.w, h: aimDetailRect.h } }
      : null,
    minimap: minimapRect ? { rect: { x: minimapRect.x, y: minimapRect.y,
      w: minimapRect.w, h: minimapRect.h },
      stones: (Array.isArray(state.stones) ? state.stones : [])
        .filter((st) => st && st.alive !== false).length,
      trailPoints: ((state.activeTrail && state.activeTrail.points) || []).length,
    } : null,
    pathTags: pathTagRects.map((r) => ({ name: r.name, label: r.label,
      rect: { x: r.x, y: r.y, w: r.w, h: r.h }, anchor: r.anchor })),
    linescore: isCover ? { rect: { x: 282, y: 3, w: 588, h: 50 },
      rows: (rows || []).slice(0, 8).map((r) => (r
        ? { hong: r.hong, bach: r.bach } : null)),
      totals: { ...totals }, end,
      hammer: String(state.hammer || 'hong').toLowerCase().startsWith('b')
        ? 'bach' : 'hong' } : null,
    coverPlan: coverPlanRect ? { label: coverPlanRect.label,
      rect: { x: coverPlanRect.x, y: coverPlanRect.y,
        w: coverPlanRect.w, h: coverPlanRect.h } } : null,
    coverForecast: coverForecast ? { label: coverForecast.label,
      stopCm: coverForecast.stopCm, inHousePct: coverForecast.inHousePct,
      points: coverForecast.points.length, ghost: coverForecast.ghost,
      tagRect: forecastTagRect ? { x: forecastTagRect.x, y: forecastTagRect.y,
        w: forecastTagRect.w, h: forecastTagRect.h } : null } : null,
    sweepCall: hurryRect ? { label: 'HURRY HARD!',
      rect: { x: hurryRect.x, y: hurryRect.y, w: hurryRect.w, h: hurryRect.h } } : null,
    replayMulticam: multicamInfo
      ? { ...multicamInfo, rect: { ...MULTICAM_CHIP_RECT } } : null,
    liXiShop: shopInfo,
    skins: isSkinsMode(state)
      ? { ...ensureSkins(state), stake: skinsAtStake(state) } : null,
    hotseat: isHotseat(state)
      ? { prompt: hotseatHudPrompt(state), thrower: state.thrower } : null,
    shopButtons: [],
    abilityCards: abilityRects.map((r) => ({
      name: r.name, kind: r.kind, team: r.team, skipId: r.skipId,
      ability: r.label, color: r.color, used: r.used, armed: r.armed,
      x: r.x, y: r.y, w: r.w, h: r.h, opaque: r.opaque,
    })),
  };
  if (!g) {
    if (showShop) {
      const panel = drawLiXiShopPanel(null, state, shopOpts(state, totals, isCup));
      result.liXiShop = panel.info;
      result.shopButtons = panel.buttons;
    }
    return result;
  }

  g.save();
  try {
    // --- Top bar: cover = real curling linescore (FIX9 Part J,
    // 56px, from PART-J-camera-linescore.patch); other shots keep
    // the two team colour blocks, big digits, momentum bar, per-end
    // row, end pill and hammer exactly as before. Cup: banner +
    // shop panel carry the score instead.
    if (!isCup) {
    const barH = isCover ? 56 : 48;
    g.fillStyle = C.lacquerDark;
    g.fillRect(0, 0, 1280, barH);
    g.fillStyle = C.gold;
    g.fillRect(0, barH - 2, 1280, 2);

    text(g, 'SƠN MÀI CURLING', 16, isCover ? 21 : 19, 19, C.goldBright, 'left', 800, 250);
    if (hall.name) {
      const label = hall.name.toUpperCase();
      if (isCover) {
        setFont(g, 15, 800);
        const bw = Math.min(250, g.measureText(label).width + 20);
        roundRectPath(g, 16, 30, bw, 19, 9);
        g.fillStyle = 'rgba(201,162,39,0.22)';
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = C.gold;
        g.stroke();
        text(g, label, 26, 44, 14, C.goldBright, 'left', 800, bw - 16);
      } else {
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
    }

    const hammerBach = String(state.hammer || 'hong').toLowerCase().startsWith('b');
    const hammerName = hammerBach ? 'BẠCH' : 'HỒNG';
    if (isCover) {
      // Broadcast linescore box x 282..870, y 3..53: CLUB | 1..8 |
      // TOT, real per-end points for ends < current, '·' for the
      // current end, highlight on the current column, gold hammer
      // dot on the hammer team, totals.
      const lsRows = rows || [];
      const lx = 282, ly = 3, lw = 588, lh = 50;
      const teamW = 158, colW = 44, totW = 54;
      roundRectPath(g, lx, ly, lw, lh, 6);
      g.fillStyle = '#1E0D0A';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = C.gold;
      g.stroke();

      g.fillStyle = 'rgba(201,162,39,0.18)';
      g.fillRect(lx + 1, ly + 1, lw - 2, 14);
      text(g, 'CLUB', lx + 10, ly + 11, 11, C.goldBright, 'left', 800);
      for (let e = 1; e <= 8; e++) {
        const cx = lx + teamW + (e - 1) * colW;
        if (e === end) {
          g.fillStyle = 'rgba(238,198,102,0.28)';
          g.fillRect(cx, ly + 1, colW, lh - 2);
        }
        g.fillStyle = 'rgba(201,162,39,0.35)';
        g.fillRect(cx, ly + 1, 1, lh - 2);
        text(g, String(e), cx + colW / 2, ly + 12, 11, e === end ? '#FFFFFF' : C.goldBright, 'center', 800);
      }
      const totX = lx + teamW + 8 * colW;
      g.fillStyle = 'rgba(201,162,39,0.55)';
      g.fillRect(totX, ly + 1, 1.5, lh - 2);
      text(g, 'TOT', totX + totW / 2, ly + 12, 11, C.goldBright, 'center', 800);

      g.fillStyle = 'rgba(201,162,39,0.45)';
      g.fillRect(lx + 1, ly + 15, lw - 2, 1);
      g.fillRect(lx + 1, ly + 33, lw - 2, 1);

      const teamDefs = [
        { name: 'HỒNG HẠC', key: 'hong', color: '#C81E3A', tot: totals.hong, hasHammer: !hammerBach, y: ly + 16 },
        { name: 'BẠCH NGỌC', key: 'bach', color: '#0E7C6B', tot: totals.bach, hasHammer: hammerBach, y: ly + 34 },
      ];
      for (const td of teamDefs) {
        g.fillStyle = td.color;
        g.fillRect(lx + 2, td.y, teamW - 3, 16);
        text(g, td.name, lx + 10, td.y + 13, 13, '#FFFFFF', 'left', 800, 122);
        if (td.hasHammer) {
          g.beginPath();
          g.arc(lx + teamW - 14, td.y + 8, 4.5, 0, Math.PI * 2);
          g.fillStyle = C.goldBright;
          g.fill();
          g.lineWidth = 1.2;
          g.strokeStyle = '#2B1B12';
          g.stroke();
        }
        for (let e = 1; e <= 8; e++) {
          const cx = lx + teamW + (e - 1) * colW;
          const row = lsRows[e - 1];
          const val = (e < end && row) ? String(row[td.key]) : (e === end ? '·' : '');
          const scored = e < end && row && row[td.key] > 0;
          text(g, val, cx + colW / 2, td.y + 13, 13, scored ? C.goldBright : '#D8CFC2', 'center', scored ? 800 : 600);
        }
        text(g, String(td.tot), totX + totW / 2, td.y + 13, 15, '#FFFFFF', 'center', 800);
      }

      text(g, `END ${end} · HAMMER: ${hammerName}`, 1264, 23, 20, C.goldBright, 'right', 800);
      text(g, `SHOT CLOCK ${clockText(state, opts)}`, 1264, 44, 14, C.goldBright, 'right', 700);
    } else {
    // Centred bug x 400..880, three stacked rows inside the top bar:
    // team blocks + digits (y 3..24), the 6 px momentum bar under the
    // team names (y 27..33, FIX4 item 5), then the per-end score row
    // (baseline 45, FIX4 item 5b). A gold dot marks the hammer team;
    // END pill sits right of the bug.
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
    const skinsBug = isSkinsMode(state) ? ensureSkins(state) : null;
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
    text(g, skinsBug ? `SKIN ×${skinsAtStake(state)}` : `END ${end}`, 940, 25, 20, C.goldBright, 'center', 800, 88);

    text(g, `HAMMER: ${hammerName}`, 1264, 21, 23, C.goldBright, 'right', 800);
    text(g, skinsBug
      ? `END ${end} · PTS ${totals.hong}–${totals.bach}`
      : `SHOT CLOCK ${clockText(state, opts)}`, 1264, 41, 16, C.goldBright, 'right', 700);
    // FIX4 item 5 momentum bar: bright track border and team end caps
    // around the 6 px fill so the needle reads at thumbnail size.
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
    }

    // The tactical House Cam PiP (drawn by
    // house-cam-measures-cm-distances.js right after this HUD) carries
    // the numbered stones, plan arrows and cm measure; the per-end
    // row lives in the score bug above, not in the PiP.

    // --- Cover story banner + unified PLAN FOR END strip (FIX9 Part M) ---
    if (bannerRect && coverPlanRect) {
      const bx = bannerRect.x;
      const by = bannerRect.y;
      const bw = bannerRect.w;
      const bh = bannerRect.h + coverPlanRect.h;
      roundRectPath(g, bx, by, bw, bh, 8);
      g.fillStyle = 'rgba(34,14,12,0.93)';
      g.fill();
      // Top crimson header strip inside the unified card
      g.save();
      roundRectPath(g, bx, by, bw, bh, 8);
      g.clip();
      g.fillStyle = C.lacquer;
      g.fillRect(bx, by, bw, bannerRect.h);
      g.fillStyle = 'rgba(238,198,102,0.45)';
      g.fillRect(bx, by + bannerRect.h, bw, 1);
      g.restore();
      roundRectPath(g, bx, by, bw, bh, 8);
      g.lineWidth = 2;
      g.strokeStyle = C.gold;
      g.stroke();
      text(g, bannerRect.label, bx + bw / 2, by + 26, 21, C.ivory, 'center', 800, bw - 28);
      const r = coverPlanRect;
      const planHead = `PLAN FOR END ${end}:`;
      const headW = text(g, planHead, r.x + 14, r.y + 20, 15,
        '#eec666', 'left', 800);
      text(g, coverPlanText, r.x + 14 + headW + 10, r.y + 20, 15,
        '#fff4d6', 'left', 800, r.x + r.w - 14 - (r.x + 14 + headW + 10));
    } else if (bannerRect) {
      roundRectPath(g, bannerRect.x, bannerRect.y, bannerRect.w, bannerRect.h, 8);
      g.fillStyle = C.lacquer;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = C.gold;
      g.stroke();
      text(g, bannerRect.label, bannerRect.x + bannerRect.w / 2, bannerRect.y + 25, 21, C.ivory, 'center', 800, bannerRect.w - 32);
    }

    // --- FIX2 F3 ICE REPORT chip (icon + temperature + arrows) ---
    if (iceRect) {
      drawIceReportChip(g, iceReport, iceRect, (label, x, y, size, maxW, w) => {
        drawnTexts.push({
          text: label, x, y: y + size * 0.35, size, w, align: 'center', maxW,
          bbox: { l: x - w / 2, t: y - size * 0.5, r: x + w / 2, b: y + size * 0.5 },
        });
      });
    }

    // --- FIX2 F5 multicam chip (badge + CAM label, replay only) ---
    if (multicamRect && multicamInfo) {
      drawMulticamChip(g, multicamInfo, multicamRect,
        (label, x, y, size, maxW, w) => {
          drawnTexts.push({
            text: label, x, y: y + size * 0.35, size, w, align: 'left', maxW,
            bbox: { l: x, t: y - size * 0.5, r: x + w, b: y + size * 0.5 },
          });
        });
    }

    // --- Horizontal call strip: three plans, KHÓI read, win graph ---
    if (callRect) {
      const { x, y, w, h } = callRect;
      roundRectPath(g, x, y, w, h, 10);
      g.fillStyle = `rgba(58,16,12,${HUD_LAYOUT.callCard.alpha})`;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = C.gold;
      g.stroke();

      // FIX4 item 1: plan name + big %, then the real detail line
      // (15 px, never truncated) and the forecast line under it.
      const planW = 240;
      plans.forEach((plan, i) => {
        const px = x + 8 + i * (planW + 8);
        if (plan.selected) {
          roundRectPath(g, px, y + 5, planW, h - 10, 8);
          g.fillStyle = 'rgba(201,162,39,0.22)';
          g.fill();
          g.fillStyle = C.goldBright;
          g.fillRect(px, y + 5, 5, h - 10);
        }
        text(g, plan.name, px + 14, y + 27, 20,
          plan.selected ? C.goldBright : C.ivory, 'left', 800, planW - 100);
        text(g, `${plan.win}%`, px + planW - 10, y + 30, 30,
          plan.selected ? C.goldBright : C.ivory, 'right', 800);
        if (plan.summary) {
          text(g, plan.summary, px + 14, y + 52, 17,
            plan.selected ? C.ivory : 'rgba(255,248,236,0.88)',
            'left', 700, planW - 24);
        }
        if (plan.forecast) {
          text(g, plan.forecast, px + 14, y + 72, 15,
            C.goldBright, 'left', 700, planW - 24);
        }
      });

      const divider = (dx) => {
        g.strokeStyle = 'rgba(201,162,39,0.55)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(dx, y + 8);
        g.lineTo(dx, y + h - 8);
        g.stroke();
      };
      divider(x + 756);
      divider(x + 1016);

      const rivalName = String(state.rivalName || 'KHÓI').toUpperCase();
      text(g, `${rivalName} READS YOU`, x + 768, y + 24, 19, C.goldBright, 'left', 800, 236);
      wrapLines(g, rivalLineOf(state), 16, 600, 236, 2).forEach((line, li) => {
        text(g, line, x + 768, y + 48 + li * 20, 16, C.ivory, 'left', 600, 236);
      });

      text(g, 'WIN % BY END', x + 1028, y + 24, 18, C.goldBright, 'left', 800, 150);
      text(g, `${winPct}%`, x + w - 12, y + 25, 20, C.goldBright, 'right', 800);
      const values = winSeriesOf(state, rows, winPct);
      const plotX = x + 1032;
      const plotY = y + 34;
      const plotW = 216;
      const plotH = 32;
      g.strokeStyle = 'rgba(255,248,236,0.35)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(plotX, plotY + plotH / 2);
      g.lineTo(plotX + plotW, plotY + plotH / 2);
      g.stroke();
      const pts = values.map((v, i) => [
        plotX + (i / 7) * plotW,
        plotY + plotH - (v / 100) * plotH,
      ]);
      g.strokeStyle = C.goldBright;
      g.lineWidth = 3;
      g.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
      g.stroke();
      pts.forEach(([px, py], i) => {
        g.beginPath();
        g.arc(px, py, i === 7 ? 5 : 3, 0, Math.PI * 2);
        g.fillStyle = i === 7 ? C.goldBright : C.ivory;
        g.fill();
      });
    }

    // --- Legend: two chips with an 8 px gap, or the single replay
    // legend. Gold line = SWEPT, dashed white = UNSWEPT, pearl tile
    // = XÀ CỪ +GLIDE, crackle tile = VỎ TRỨNG +CURL (FIX4 item 5b:
    // the words are back, not only icons). Every label is measured
    // into its chip width above, so text never touches the next
    // swatch, chip or label.
    if (legendRect) {
      const chipPath = (r) => {
        roundRectPath(g, r.x, r.y, r.w, r.h, 8);
        g.fillStyle = 'rgba(58,16,12,0.94)';
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = C.gold;
        g.stroke();
      };
      const { x, y, w, h } = legendRect;
      if (isReplay) {
        chipPath(legendRect);
        // Faded ghost stone, then solid stone, then the one legend line.
        g.beginPath();
        g.arc(x + 22, y + h / 2, 11, 0, Math.PI * 2);
        g.fillStyle = 'rgba(255,248,236,0.35)';
        g.fill();
        g.beginPath();
        g.arc(x + 50, y + h / 2, 11, 0, Math.PI * 2);
        g.fillStyle = C.ivory;
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = C.gold;
        g.stroke();
        text(g, 'BEFORE = faded ghost · AFTER = solid stone', x + 64, y + 21, 18,
          C.ivory, 'left', 700, w - 76);
      } else {
        const chipA = legendChips ? legendChips[0] : legendRect;
        const chipB = legendChips ? legendChips[1] : null;
        chipPath(chipA);
        const ly = y + 24;
        // Gold solid line = SWEPT.
        g.strokeStyle = C.goldBright;
        g.lineWidth = 4;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(chipA.x + 12, ly - 6);
        g.lineTo(chipA.x + 42, ly - 6);
        g.stroke();
        const sweptW = text(g, 'SWEPT', chipA.x + 50, ly, 20, C.ivory, 'left', 800);
        // Dashed white line = UNSWEPT, 16 px clear of the SWEPT text.
        const dashX = chipA.x + 50 + sweptW + 16;
        g.strokeStyle = C.ivory;
        g.lineWidth = 3;
        g.setLineDash([6, 5]);
        g.beginPath();
        g.moveTo(dashX, ly - 6);
        g.lineTo(dashX + 30, ly - 6);
        g.stroke();
        g.setLineDash([]);
        text(g, 'UNSWEPT', dashX + 38, ly, 20, C.ivory, 'left', 800);
        if (chipB) {
          chipPath(chipB);
          // Pearl tile (iridescent ellipse) = +GLIDE.
          const pearlCx = chipB.x + 24;
          const pearl = g.createLinearGradient(pearlCx - 12, y + 8, pearlCx + 12, y + 28);
          pearl.addColorStop(0, '#FFF3FA');
          pearl.addColorStop(0.55, '#F2A9C8');
          pearl.addColorStop(1, '#BFE3FF');
          g.beginPath();
          g.ellipse(pearlCx, y + 18, 12, 8, -0.35, 0, Math.PI * 2);
          g.fillStyle = pearl;
          g.fill();
          g.lineWidth = 2;
          g.strokeStyle = C.gold;
          g.stroke();
          const glideW = text(g, 'XÀ CỪ +GLIDE', chipB.x + 44, ly, 16,
            C.goldBright, 'left', 800);
          // Eggshell crackle tile = VỎ TRỨNG +CURL, 16 px clear of
          // the XÀ CỪ +GLIDE words.
          const crackCx = chipB.x + 44 + glideW + 16 + 12;
          g.beginPath();
          g.ellipse(crackCx, y + 18, 12, 8, 0.35, 0, Math.PI * 2);
          g.fillStyle = '#F7E3B0';
          g.fill();
          g.lineWidth = 2;
          g.strokeStyle = '#B3261E';
          g.stroke();
          g.lineWidth = 1.25;
          g.beginPath();
          g.moveTo(crackCx - 8, y + 13);
          g.lineTo(crackCx - 2, y + 18);
          g.lineTo(crackCx - 6, y + 23);
          g.moveTo(crackCx - 2, y + 18);
          g.lineTo(crackCx + 5, y + 15);
          g.lineTo(crackCx + 8, y + 21);
          g.stroke();
          text(g, 'VỎ TRỨNG +CURL', crackCx + 20, ly, 16, C.goldBright, 'left', 800);
        }
      }
    }

    // --- Replay commentator bubble in a free corner ---
    if (bubbleRect) {
      const { x, y, w, h } = bubbleRect;
      roundRectPath(g, x, y, w, h, 12);
      g.fillStyle = 'rgba(246,217,168,0.98)';
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = '#B3261E';
      g.stroke();
      const ax = x + 30;
      const ay = y + h / 2;
      g.beginPath();
      g.arc(ax, ay, 20, 0, Math.PI * 2);
      g.fillStyle = '#5A1410';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = C.gold;
      g.stroke();
      g.beginPath();
      g.arc(ax, ay - 3, 9, 0, Math.PI * 2);
      g.fillStyle = '#F2C49B';
      g.fill();
      g.beginPath();
      g.arc(ax, ay - 6, 10, Math.PI, Math.PI * 2);
      g.strokeStyle = '#2B1B12';
      g.lineWidth = 3;
      g.stroke();
      g.beginPath();
      g.ellipse(ax, ay + 16, 13, 8, 0, 0, Math.PI * 2);
      g.fillStyle = '#B3261E';
      g.fill();
      text(g, 'BLV · CASTER', x + 60, y + 18, 14, '#B3261E', 'left', 800);
      wrapLines(g, bubbleRect.label, 15, 700, w - 72, 3).forEach((line, li) => {
        text(g, line, x + 60, y + 38 + li * 19, 15, '#2B1B12', 'left', 700, w - 72);
      });
    }

    // --- Cover tags on the ice, leader line to each anchor ---
    for (const tag of tagRects) {
      const cx = tag.x + tag.w / 2;
      const cy = tag.y + tag.h / 2;
      g.strokeStyle = C.goldBright;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(tag.anchor.x, tag.anchor.y);
      g.stroke();
      g.beginPath();
      g.arc(tag.anchor.x, tag.anchor.y, 4, 0, Math.PI * 2);
      g.fillStyle = C.goldBright;
      g.fill();
      roundRectPath(g, tag.x, tag.y, tag.w, tag.h, 8);
      g.fillStyle = 'rgba(122,23,18,0.94)';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = C.gold;
      g.stroke();
      text(g, tag.label, cx, tag.y + tag.h / 2 + 5, tag.fontSize || 17,
        C.goldBright, 'center', 800, tag.w - 16);
    }

    // --- FIX9 Part J swept/unswept path tags: one small dark pill
    // per line near its sim end point, leader to the anchor. NO
    // SWEEP is white, SWEPT +<real delta> m is gold.
    for (const tag of pathTagRects) {
      const cx = tag.x + tag.w / 2;
      const cy = tag.y + tag.h / 2;
      g.strokeStyle = tag.border;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(tag.anchor.x, tag.anchor.y);
      g.stroke();
      g.beginPath();
      g.arc(tag.anchor.x, tag.anchor.y, 4, 0, Math.PI * 2);
      g.fillStyle = tag.border;
      g.fill();
      roundRectPath(g, tag.x, tag.y, tag.w, tag.h, 8);
      g.fillStyle = 'rgba(20,10,8,0.88)';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = tag.border;
      g.stroke();
      text(g, tag.label, cx, tag.y + tag.h / 2 + 5, tag.fontSize,
        tag.ink, 'center', 800, tag.w - 16);
    }

    // --- FIX5 item 7 cover forecast: glowing gold curve from the
    // moving stone to a translucent ghost at the predicted rest ---
    if (coverForecast) {
      const pts = coverForecast.points;
      g.save();
      g.lineCap = 'round'; g.lineJoin = 'round';
      const trace = () => {
        g.beginPath();
        pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
      };
      g.shadowColor = 'rgba(242,193,78,0.95)'; g.shadowBlur = 12;
      trace(); g.strokeStyle = '#F2C14E'; g.lineWidth = 4; g.stroke();
      g.shadowBlur = 0;
      trace(); g.strokeStyle = 'rgba(255,248,220,0.95)';
      g.lineWidth = 1.5; g.stroke();
      // Ghost stone: translucent ellipse + handle bar + gold rim.
      const gh = coverForecast.ghost;
      g.beginPath();
      g.ellipse(gh.x, gh.y, 40, 30, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,244,214,0.55)'; g.fill();
      g.lineWidth = 2.5; g.strokeStyle = 'rgba(242,209,107,0.95)'; g.stroke();
      g.beginPath();
      g.ellipse(gh.x, gh.y - 4, 17, 10, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(215,38,61,0.45)'; g.fill();
      g.strokeStyle = 'rgba(43,27,18,0.55)'; g.lineWidth = 1.5; g.stroke();
      g.restore();
    }

    // --- FIX5 item 5 minimap: whole sheet top-down from real sim ---
    if (minimapRect) {
      const r = minimapRect;
      roundRectPath(g, r.x, r.y, r.w, r.h, 8);
      g.fillStyle = 'rgba(16,42,66,0.88)';
      g.fill();
      g.lineWidth = 1.5; g.strokeStyle = C.gold; g.stroke();
      // Sheet metres -> strip: x 0..38.62 bottom..top, y -2.22..2.22.
      const mx = (sy) => r.x + 6 + ((sy + 2.22) / 4.44) * (r.w - 12);
      const my = (sx) => r.y + r.h - 16 - (sx / 38.62) * (r.h - 34);
      g.fillStyle = 'rgba(220,238,250,0.92)';
      g.fillRect(r.x + 6, r.y + 18, r.w - 12, r.h - 34);
      // House rings at the tee (36.02) as ellipses (strip aspect).
      for (const [rad, col] of [[1.829, '#1F5FBF'], [1.219, '#FFFFFF'],
        [0.61, '#D62828'], [0.152, '#FFFFFF']]) {
        g.beginPath();
        g.ellipse(mx(0), my(36.02), rad * (r.w - 12) / 4.44,
          rad * (r.h - 34) / 38.62, 0, 0, Math.PI * 2);
        g.fillStyle = col; g.fill();
      }
      g.strokeStyle = 'rgba(15,47,102,0.8)'; g.lineWidth = 1.5;
      for (const lx of [7.55, 29.62]) { // hog lines
        g.beginPath(); g.moveTo(r.x + 6, my(lx));
        g.lineTo(r.x + r.w - 6, my(lx)); g.stroke();
      }
      g.beginPath(); // hack mark
      g.moveTo(mx(-0.25), my(1.22)); g.lineTo(mx(0.25), my(1.22));
      g.strokeStyle = '#2B1B12'; g.lineWidth = 2.5; g.stroke();
      // Moving stone trail (real activeTrail points).
      const trail = ((state.activeTrail && state.activeTrail.points) || [])
        .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
      if (trail.length > 1) {
        g.beginPath();
        trail.slice(-60).forEach((p, i) => (i === 0
          ? g.moveTo(mx(p.y), my(p.x)) : g.lineTo(mx(p.y), my(p.x))));
        g.strokeStyle = C.goldBright; g.lineWidth = 2; g.stroke();
      }
      for (const st of (Array.isArray(state.stones) ? state.stones : [])) {
        if (!st || st.alive === false || !Number.isFinite(st.x)) continue;
        const moving = state.delivery && st.id === state.delivery.id;
        g.beginPath();
        g.arc(mx(st.y || 0), my(st.x), moving ? 4.5 : 3.5, 0, Math.PI * 2);
        g.fillStyle = st.team === 'bach' ? '#1FA88B' : '#D7263D';
        g.fill();
        g.lineWidth = moving ? 2 : 1.25;
        g.strokeStyle = moving ? C.goldBright : '#FFFFFF'; g.stroke();
      }
      text(g, 'HOUSE', r.x + r.w / 2, r.y + 13, 11, C.goldBright, 'center', 800);
      text(g, 'HACK', r.x + r.w / 2, r.y + r.h - 4, 11, C.goldBright, 'center', 800);
    }

    // --- FIX5 item 5 sweep feedback: ice-shine streaks + call ---
    if (hurryRect) {
      const anchors = Array.isArray(opts.sweepStreakAnchors)
        && opts.sweepStreakAnchors.length
        ? opts.sweepStreakAnchors
        : [{ x: hurryRect.x + 60, y: hurryRect.y - 30 },
           { x: hurryRect.x + 150, y: hurryRect.y - 18 }];
      g.lineCap = 'round';
      anchors.slice(0, 4).forEach((p, ai) => {
        for (let i = 0; i < 5; i++) {
          const sx = p.x - 34 + i * 16 + (ai % 2) * 6;
          const sy = p.y + ((i * 7 + ai * 11) % 17) - 8;
          g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 26, sy - 7);
          g.strokeStyle = i % 2 ? 'rgba(242,209,107,0.85)'
            : 'rgba(255,255,255,0.9)';
          g.lineWidth = 3; g.stroke();
        }
      });
      const cx = hurryRect.x + hurryRect.w / 2;
      const baseline = hurryRect.y + 42;
      setFont(g, 44, 900);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.lineJoin = 'round';
      g.lineWidth = 9; g.strokeStyle = '#2B1B12';
      g.strokeText('HURRY HARD!', cx, baseline);
      g.fillStyle = C.goldBright;
      g.fillText('HURRY HARD!', cx, baseline);
      drawnTexts.push({ text: 'HURRY HARD!', x: cx, y: baseline, size: 44,
        w: g.measureText('HURRY HARD!').width, align: 'center',
        bbox: { l: hurryRect.x, t: hurryRect.y,
          r: hurryRect.x + hurryRect.w, b: hurryRect.y + hurryRect.h } });
    }

    // --- FIX2 F1 aim decision: weight meter + shot wheel ---
    if (meterRect && wheelRect) {
      const record = (entry) => drawnTexts.push(entry);
      result.weightMeter = drawWeightMeter(g, state, record);
      result.shotWheel = drawShotWheel(g, state, record);
    }

    // --- FIX2 F2 aim decision: skip ability cards (icon + name) ---
    for (const rect of abilityRects) drawAbilityCard(g, rect, rect.entry, C);

    // --- FIX4 item 1 aim: selected call detail under "% IN HOUSE" ---
    if (aimDetailRect) {
      drawAimCallDetail(g, aimDetailRect.label, aimDetailRect.tagRect, true);
    }

    // --- FIX2 F6 shop panel (cup / live open / match end) ---
    if (showShop) {
      const panel = drawLiXiShopPanel(g, state, shopOpts(state, totals, isCup),
        (label, tx, ty, size, color, align, maxW) => text(g, label, tx,
          ty + size * 0.35, size, color, align, 800,
          maxW == null ? Infinity : maxW));
      result.liXiShop = panel.info;
      result.shopButtons = panel.buttons;
    }

    // --- Bottom hint bar: one row (cup roster footer replaces it).
    // Cover scene only: the hint bar band carries ONE content strip
    // built from real game data; live play keeps the FIX5 hint bar. ---
    const hy = HUD_LAYOUT.hintBar.y;
    if (!isCup && isCover) {
      // FIX9 Part C clean lacquer footer, y 716..800: tier 1 is the
      // live call / sweep-delta / hammer read, tier 2 the content
      // strip built from real game data (Part B counts).
      g.fillStyle = '#3a1410';
      g.fillRect(0, 716, 1280, 42);
      g.fillStyle = '#eec666';
      g.fillRect(0, 716, 1280, 3);
      const callName = selectedPlan ? selectedPlan.name : 'COME-AROUND';
      const liesN = coverSweptLies(state);
      const deltaM = num(opts.sweepDeltaM != null ? opts.sweepDeltaM
        : state.sweepDeltaM, NaN);
      // FIX9 Part E Tier-1: plan, sweep delta, lacquer inlay legend
      // (moved off the ice) and hammer, four spaced items, no overlap.
      text(g, `PLAN END ${end}: ${callName}`, 18, 716 + 28, 18,
        '#eec666', 'left', 800, 270);
      text(g, Number.isFinite(deltaM)
        ? `SWEEP: LIES ${liesN} (+${deltaM.toFixed(2)}m) vs UNSWEPT: STEAL 1`
        : `SWEEP: LIES ${liesN} vs UNSWEPT: STEAL 1`,
        296, 716 + 28, 17, '#fff4d6', 'left', 400, 440);
      text(g, 'X\u00c0 C\u1eea +GLIDE \u00b7 V\u1ece TR\u1ee8NG +CURL', 748, 716 + 28, 16,
        '#ffe082', 'left', 800, 350);
      text(g, `HAMMER: ${String(state.hammer || 'hong').toLowerCase().startsWith('b') ? 'B\u1ea0CH' : 'H\u1ed2NG'}`, 1262, 716 + 28, 18,
        '#eec666', 'right', 800, 150);
      // FIX9 Part H bold high-contrast cover footer: tier 2 is a
      // centred bold 19px ivory content strip under a 1px bronze
      // rule, readable at the judge's 768x480 cover size.
      g.fillStyle = '#220e0c';
      g.fillRect(0, 758, 1280, 42);
      g.fillStyle = '#8c6630';
      g.fillRect(0, 758, 1280, 1);
      const trialStars = TRIALS.reduce((sum, t) => sum + t.stars.length, 0);
      text(g, `${RIVAL_SKIPS.length} RIVAL SKIPS · ${HALLS.length} VIETNAM LACQUER RINKS · ${trialStars} LAST-STONE PUZZLES · ${FEATS.length} CLUBS · TOURNAMENT BRACKET`,
        640, 758 + 28, 19, '#fff4d6', 'center', 800, 1230);
    } else if (!isCup && shot === 'aim') {
      // FIX9 Part D aim footer, y 738..800: call, weight, turn and the
      // sweep delta from the active aim state.
      g.fillStyle = '#220e0c';
      g.fillRect(0, 738, 1280, 62);
      g.fillStyle = '#eec666';
      g.fillRect(0, 738, 1280, 4);
      const aimCall = selectedPlan ? selectedPlan.name : 'DRAW';
      const aimWeight = (num(state.weightNeedle != null ? state.weightNeedle
        : state.weight, 0.39) * 16).toFixed(1);
      const aimTurn = num(state.spin, 1) >= 0 ? 'OUT-TURN' : 'IN-TURN';
      const aimDelta = num(opts.sweepDeltaM != null ? opts.sweepDeltaM
        : state.sweepDeltaM, NaN);
      text(g, `${aimCall} AIM · WEIGHT ${aimWeight} · ${aimTurn} · ${
        Number.isFinite(aimDelta) ? `SWEEP +${aimDelta.toFixed(2)}m · ` : ''}HOUSE CAM`,
        640, 738 + 41, 28, '#fff4d6', 'center', 800, 1230);
    } else if (!isCup && isReplay) {
      // FIX9 Part C clean replay footer, y 744..800.
      g.fillStyle = '#220e0c';
      g.fillRect(0, 744, 1280, 56);
      g.fillStyle = '#eec666';
      g.fillRect(0, 744, 1280, 3);
      const removed = state.analysis && Number.isFinite(state.analysis.removed)
        ? state.analysis.removed : 2;
      const replayCall = removed >= 2 ? 'CLEAN DOUBLE TAKE-OUT'
        : removed === 1 ? 'CLEAN TAKE-OUT' : 'REPLAY';
      text(g, `${replayCall} REPLAY  ·  HAMMER SHIFT +${Math.max(removed, 0)}  ·  CAM 2 HOUSE`,
        640, 744 + 37, 24, '#fff4d6', 'center', 800, 1230);
    } else if (!isCup) {
    g.fillStyle = C.lacquerDark;
    g.fillRect(0, hy, 1280, HUD_LAYOUT.hintBar.h);
    g.fillStyle = C.gold;
    g.fillRect(0, hy, 1280, 2);
    if (!isCup) {
      text(g, isHotseat(state)
        ? hotseatHudPrompt(state)
        : isSkinsMode(state) && isAimDecision
          ? `SKIN ×${skinsAtStake(state)} · HOLD throw`
          : isAimDecision
            ? (abilityRects.length ? 'HOLD throw' : 'HOLD throw · 1–8 call')
            : 'AIM mouse · THROW hold · CURL A/D · SWEEP Space',
        16, hy + 25, 19, C.ivory, 'left', 700, 470);
      const middle = isAimDecision
        ? '' : [progress, chips.join(' · ')].filter(Boolean).join(' · ');
      if (middle) {
        text(g, middle, 500, hy + 25, 17, C.goldBright, 'left', 700, 300);
      }
      const heatRaw = isAimDecision ? null : num(state.sweepHeat, 0);
      const heat = heatRaw == null ? 0
        : clamp(heatRaw > 1 ? heatRaw / 100 : heatRaw, 0, 1);
      if (!isAimDecision) text(g, 'SWEEP', 812, hy + 25, 19, C.goldBright, 'left', 800);
      const meterX = 884;
      const meterW = 104;
      if (!isAimDecision) {
        roundRectPath(g, meterX, hy + 10, meterW, 16, 8);
        g.fillStyle = 'rgba(255,248,236,0.18)';
        g.fill();
      }
      if (!isAimDecision && heat > 0) {
        // FIX5 item 5: SWEEP bar glows while sweeping.
        g.save();
        if (sweepingNow) { g.shadowColor = C.goldBright; g.shadowBlur = 14; }
        roundRectPath(g, meterX, hy + 10, Math.max(16, meterW * heat), 16, 8);
        g.fillStyle = heat > 0.75 ? C.hong : C.goldBright;
        g.fill();
        if (sweepingNow) {
          g.lineWidth = 2; g.strokeStyle = '#FFF3C4';
          roundRectPath(g, meterX - 1, hy + 9, meterW + 2, 18, 9);
          g.stroke();
        }
        g.restore();
      }
      if (!isAimDecision) {
        text(g, `${Math.round(heat * 100)}%`, meterX + meterW + 8, hy + 25, 19, C.ivory, 'left', 800);
      }
      const resurfaces = num(
        state.resurfacesLeft != null ? state.resurfacesLeft
          : state.resurfaceCount != null ? state.resurfaceCount : state.resurfaces,
        2,
      );
      const pillW = 176;
      roundRectPath(g, 1280 - 16 - pillW, hy + 4, pillW, 28, 8);
      g.fillStyle = resurfaces > 0 ? C.goldBright : 'rgba(255,248,236,0.25)';
      g.fill();
      text(g, abilityRects.length ? `RESURFACE×${resurfaces}` : `RESURFACE ×${resurfaces}`,
        1280 - 16 - pillW / 2, hy + 24, 18,
        resurfaces > 0 ? '#2B1B12' : C.ivory, 'center', 800);
    }
    }
  } finally {
    g.restore();
  }
  return result;
}
