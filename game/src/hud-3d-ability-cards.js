/** Skip ability cards on the aim decision: one once-per-match card
 * per skip, drawn as pictogram + name. */
import { HUD_LAYOUT, clamp, num, roundRectPath, setFont, text } from './hud-3d-scoreboard.js';
import { noteBox } from './layout-log.js';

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
export function abilitiesOf(state) {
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
export function drawAbilityCard(g, rect, entry, C) {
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


export function abilityRectsOf(h) {
  const { state, isAimDecision, isCup, uiRects } = h;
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

  return abilityRects;
}
