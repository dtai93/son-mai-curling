import { TEAMS, SHEET, otherTeam } from './config.js';

/** Lì xì shop cosmetics (FIX2 F6): match rewards in lì xì currency buy
 * 3 broom heads (the real BROOM_STYLES sweep rigs: lane / carry / curl
 * trade-offs), 3 jacket patterns (accent trim on the red Hồng jacket)
 * and 3 stone handle colours. Equipped items are applied to the 3D
 * models (brush head colour + sweep physics, jacket trim, stone
 * handle material) and persist in localStorage for live play. The cup
 * shot shows shop + daily + mode strip as ONE compact panel (G/H:
 * icons, colour, numbers; max 360x300, clear of trophy and map). */

export const SHOP_PANEL_RECT = Object.freeze({ x: 960, y: 64, w: 308, h: 254 }); // FIX7 PART4 smaller cup shop
export const LI_XI_ICON = '\u{1F9E7}'; // red envelope

// Broom heads map 1:1 onto data-skips BROOM_STYLES ids, so buying one
// really changes sweep physics (laneBoost / carryBoost / curlHold),
// not just the brush colour. First item in each row is the starter kit.
export const SHOP_ITEMS = Object.freeze([
  { id: 'broom-gold-leaf', kind: 'broom', equipId: 'gold-leaf', name: 'GOLD-LEAF',
    short: 'GOLD', price: 0, color: '#F2C14E', stat: 'LANE▲' },
  { id: 'broom-bamboo', kind: 'broom', equipId: 'bamboo', name: 'BAMBOO',
    short: 'BAMBOO', price: 140, color: '#D2A679', stat: 'CARRY▲' },
  { id: 'broom-jade', kind: 'broom', equipId: 'jade', name: 'JADE',
    short: 'JADE', price: 220, color: '#2CC4A4', stat: 'CURL▲' },
  { id: 'jacket-lacquer-red', kind: 'jacket', equipId: 'lacquer-red', name: 'LACQUER RED',
    short: 'RED', price: 0, color: '#E8112D', accent: '#E7B53C', pattern: 'swirl' },
  { id: 'jacket-jade-green', kind: 'jacket', equipId: 'jade-green', name: 'JADE GREEN',
    short: 'JADE', price: 120, color: '#0E7C6B', accent: '#2EE6A8', pattern: 'band' },
  { id: 'jacket-imperial-gold', kind: 'jacket', equipId: 'imperial-gold', name: 'IMPERIAL GOLD',
    short: 'GOLD', price: 240, color: '#C9A227', accent: '#FFE27A', pattern: 'double-band' },
  { id: 'handle-ruby', kind: 'handle', equipId: 'ruby', name: 'RUBY',
    short: 'RUBY', price: 0, color: '#D7263D' },
  { id: 'handle-pearl-pink', kind: 'handle', equipId: 'pearl-pink', name: 'PEARL PINK',
    short: 'PEARL', price: 100, color: '#F27DA9' },
  { id: 'handle-imperial-gold', kind: 'handle', equipId: 'imperial-gold', name: 'IMPERIAL GOLD',
    short: 'GOLD', price: 200, color: '#F2C14E' },
]);

const STARTERS = SHOP_ITEMS.filter((item) => item.price === 0).map((item) => item.id);
const STORAGE_KEY = 'son-mai-li-xi-shop-v1';

export function shopItemById(id) {
  return SHOP_ITEMS.find((item) => item.id === id) || null;
}

function defaultEquipped() {
  return { broom: 'gold-leaf', jacket: 'lacquer-red', handle: 'ruby' };
}

/** Wallet + owned + equipped on the state; idempotent, never resets a
 * live wallet. Starting lì xì 60: one match (or the daily) tops it up
 * to the first purchase. */
export function ensureShop(state) {
  if (!state) return null;
  if (!state.liXi || typeof state.liXi !== 'object') {
    state.liXi = {
      balance: 60, earned: 0, spent: 0,
      owned: [...STARTERS], equipped: defaultEquipped(),
      lastReward: null, history: [],
    };
  }
  const shop = state.liXi;
  if (!Number.isFinite(shop.balance)) shop.balance = 60;
  if (!Array.isArray(shop.owned)) shop.owned = [...STARTERS];
  for (const id of STARTERS) if (!shop.owned.includes(id)) shop.owned.push(id);
  shop.owned = shop.owned.filter((id) => shopItemById(id));
  if (!shop.equipped || typeof shop.equipped !== 'object') shop.equipped = defaultEquipped();
  for (const kind of ['broom', 'jacket', 'handle']) {
    const item = SHOP_ITEMS.find((entry) => entry.kind === kind
      && entry.equipId === shop.equipped[kind] && shop.owned.includes(entry.id));
    if (!item) shop.equipped[kind] = defaultEquipped()[kind];
  }
  syncCosmetics(state);
  return shop;
}

/** Resolved equipped cosmetics for the 3D renderers + HUD. */
export function cosmeticsForState(state) {
  const shop = (state && state.liXi) || null;
  const equipped = (shop && shop.equipped) || defaultEquipped();
  const pick = (kind) => SHOP_ITEMS.find((item) => item.kind === kind
    && item.equipId === equipped[kind]) || SHOP_ITEMS.find((item) => item.kind === kind);
  const broom = pick('broom');
  const jacket = pick('jacket');
  const handle = pick('handle');
  return {
    broom: { id: broom.equipId, itemId: broom.id, name: broom.name, color: broom.color },
    jacket: { id: jacket.equipId, itemId: jacket.id, name: jacket.name,
      color: jacket.color, accent: jacket.accent, pattern: jacket.pattern },
    handle: { id: handle.equipId, itemId: handle.id, name: handle.name, color: handle.color },
  };
}

function syncCosmetics(state) {
  state.cosmetics = cosmeticsForState(state);
  // The equipped broom head IS the sweep rig in play.
  state.broomStyleId = state.cosmetics.broom.id;
  return state.cosmetics;
}

/** Credit lì xì (match reward, daily claim). Returns the new balance. */
export function awardLiXi(state, amount, reason) {
  const shop = ensureShop(state);
  const credit = Math.max(0, Math.round(amount || 0));
  shop.balance += credit;
  shop.earned += credit;
  shop.history.push({ amount: credit, reason: reason || 'reward', balance: shop.balance });
  saveShop(state);
  return shop.balance;
}

/**
 * Match reward in lì xì: win 150 / draw 90 / loss 60 from the human
 * team's side (hotseat: winner's purse 120), +5 per point of margin
 * (cap 25), +40 per Tết Cup stage. Breakdown rides on lastReward so
 * the panel/message can show why. Once per match (state flag).
 */
export function awardMatchReward(state, result = {}) {
  const shop = ensureShop(state);
  if (state.liXiRewarded) return shop.lastReward;
  state.liXiRewarded = true;
  const human = state.human || 'hong';
  const winner = result.winner || null;
  const hong = result.hong != null ? result.hong : (state.totals || {}).hong || 0;
  const bach = result.bach != null ? result.bach : (state.totals || {}).bach || 0;
  const hotseat = state.gameMode === 'hotseat' || state.mode === 'local';
  const base = hotseat ? (winner ? 120 : 90)
    : winner === human ? 150 : winner ? 60 : 90;
  const marginBonus = Math.min(25, Math.abs(hong - bach) * 5);
  const cupBonus = (state.mode === 'cup' || state.gameMode === 'cup')
    ? 40 * ((state.cup && state.cup.stage != null ? state.cup.stage : 0) + 1) : 0;
  const total = base + marginBonus + cupBonus;
  shop.lastReward = {
    total, base, marginBonus, cupBonus, winner,
    label: `${winner === human || hotseat && winner ? 'WIN' : winner ? 'LOSS' : 'DRAW'} +${base}`
      + (marginBonus ? ` · MARGIN +${marginBonus}` : '')
      + (cupBonus ? ` · CUP +${cupBonus}` : ''),
  };
  awardLiXi(state, total, 'match');
  return shop.lastReward;
}

/**
 * Buy (if needed) and equip one item. Owned items equip free; a buy
 * deducts the price exactly once. Insufficient lì xì changes nothing.
 */
export function buyOrEquip(state, itemId) {
  const shop = ensureShop(state);
  const item = shopItemById(itemId);
  if (!item) return { ok: false, reason: 'unknown-item', balance: shop.balance };
  const owned = shop.owned.includes(item.id);
  if (!owned && shop.balance < item.price) {
    return { ok: false, reason: 'insufficient', item, price: item.price,
      balance: shop.balance, need: item.price - shop.balance };
  }
  let bought = false;
  if (!owned) {
    shop.balance -= item.price;
    shop.spent += item.price;
    shop.owned.push(item.id);
    shop.history.push({ amount: -item.price, reason: `buy:${item.id}`, balance: shop.balance });
    bought = true;
  }
  shop.equipped[item.kind] = item.equipId;
  syncCosmetics(state);
  saveShop(state);
  return { ok: true, bought, item, balance: shop.balance,
    equipped: { ...shop.equipped }, cosmetics: state.cosmetics };
}

export function shopSummary(state) {
  const shop = ensureShop(state);
  return {
    balance: shop.balance, earned: shop.earned, spent: shop.spent,
    owned: [...shop.owned], equipped: { ...shop.equipped },
    cosmetics: cosmeticsForState(state),
    items: SHOP_ITEMS.map((item) => ({
      id: item.id, kind: item.kind, name: item.name, price: item.price,
      color: item.color, owned: shop.owned.includes(item.id),
      equipped: shop.equipped[item.kind] === item.equipId,
      affordable: shop.owned.includes(item.id) || shop.balance >= item.price,
    })),
    lastReward: shop.lastReward,
  };
}

/** Persist the wallet for live play (never in frozen shot scenes, so
 * captures stay deterministic). Storage failures are silent. */
export function saveShop(state) {
  try {
    if (!state || state.frozen || state.shotName) return false;
    if (typeof localStorage === 'undefined') return false;
    const shop = state.liXi;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      balance: shop.balance, earned: shop.earned, spent: shop.spent,
      owned: shop.owned, equipped: shop.equipped,
    }));
    return true;
  } catch (err) { return false; }
}

export function loadShop(state) {
  try {
    if (!state || state.frozen || state.shotName) return false;
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    ensureShop(state);
    if (Number.isFinite(saved.balance)) state.liXi.balance = Math.max(0, Math.round(saved.balance));
    if (Number.isFinite(saved.earned)) state.liXi.earned = saved.earned;
    if (Number.isFinite(saved.spent)) state.liXi.spent = saved.spent;
    if (Array.isArray(saved.owned)) state.liXi.owned = saved.owned.filter((id) => shopItemById(id));
    if (saved.equipped) state.liXi.equipped = { ...defaultEquipped(), ...saved.equipped };
    ensureShop(state); // re-validate owned/equipped, sync cosmetics
    return true;
  } catch (err) { return false; }
}

/* ------------------------- cup panel drawing ------------------------- */

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function drawItemIcon(g, item, cx, cy) {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (item.kind === 'broom') {
    // Broom head: handle diagonal into a coloured brush block.
    g.strokeStyle = '#6B3A1E';
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx + 14, cy - 16); g.lineTo(cx - 2, cy + 5); g.stroke();
    g.fillStyle = item.color;
    rr(g, cx - 17, cy + 4, 30, 12, 3); g.fill();
    g.strokeStyle = 'rgba(43,27,18,0.8)';
    g.lineWidth = 1.5;
    rr(g, cx - 17, cy + 4, 30, 12, 3); g.stroke();
    g.strokeStyle = 'rgba(43,27,18,0.65)';
    g.lineWidth = 1.5;
    for (const dx of [-10, -3, 4]) {
      g.beginPath(); g.moveTo(cx + dx, cy + 8); g.lineTo(cx + dx, cy + 14); g.stroke();
    }
  } else if (item.kind === 'jacket') {
    // Jacket torso in team red with the pattern accent trim.
    g.fillStyle = '#C81E3A';
    g.beginPath();
    g.moveTo(cx - 13, cy - 13); g.lineTo(cx + 13, cy - 13);
    g.lineTo(cx + 16, cy + 15); g.lineTo(cx - 16, cy + 15);
    g.closePath(); g.fill();
    g.strokeStyle = item.accent;
    g.lineWidth = item.pattern === 'double-band' ? 5 : 3.5;
    g.beginPath(); g.moveTo(cx, cy - 12); g.lineTo(cx, cy + 14); g.stroke();
    g.beginPath(); g.moveTo(cx - 15, cy + 9); g.lineTo(cx + 15, cy + 9); g.stroke();
    if (item.pattern === 'double-band') {
      g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(cx - 14, cy + 2); g.lineTo(cx + 14, cy + 2); g.stroke();
    } else if (item.pattern === 'swirl') {
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(cx - 7, cy - 2, 4.5, 0, Math.PI * 1.6); g.stroke();
      g.beginPath(); g.arc(cx + 7, cy - 2, 4.5, Math.PI, Math.PI * 2.6); g.stroke();
    }
  } else {
    // Stone handle: granite body + coloured gooseneck grip.
    g.fillStyle = '#9AA1A9';
    g.beginPath(); g.ellipse(cx, cy + 9, 17, 8, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = item.color;
    g.lineWidth = 6;
    g.beginPath(); g.arc(cx, cy + 4, 10, Math.PI, 0); g.stroke();
    g.beginPath(); g.moveTo(cx - 11, cy - 6); g.lineTo(cx + 11, cy - 6); g.stroke();
  }
  g.restore();
}

/**
 * The ONE cup progression panel (G): final score + ends row, 3x3 shop
 * grid, daily challenge row, mode strip. 340x272 at top-right, clear
 * of the trophy (centre) and the tour map (left). recordText(label, x,
 * y, size, color, align, maxW) draws + records like the HUD helper;
 * without it, texts are returned for the caller to record.
 * Returns { rect, finalRect, buttons, texts, info }.
 */
export function drawLiXiShopPanel(g, state, opts = {}, recordText = null) {
  const shop = ensureShop(state);
  const summary = shopSummary(state);
  const { x, y, w, h } = SHOP_PANEL_RECT;
  const texts = [];
  const buttons = [];
  const say = (label, tx, ty, size, color, align = 'center', maxW = null) => {
    if (recordText) { recordText(label, tx, ty, size, color, align, maxW); return; }
    if (g) {
      g.font = `800 ${size}px system-ui, Arial, sans-serif`;
      g.fillStyle = color;
      g.textAlign = align;
      g.textBaseline = 'middle';
      g.fillText(label, tx, ty);
      texts.push({ text: label, x: tx, y: ty, size,
        w: g.measureText(label).width, align });
    }
  };
  if (!g) {
    // Headless info path: same mode strip geometry as the drawn panel.
    const modes = opts.modes || ['QUICK', 'CUP', 'TRIAL', 'SKINS', '2P'];
    const modeY = y + 50 + 3 * (38 + 4) + 2 + 42;
    const modeW = (w - 24 - (modes.length - 1) * 6) / modes.length;
    modes.forEach((mode, i) => {
      buttons.push({ id: `shopMode:${mode}`, x: x + 12 + i * (modeW + 6), y: modeY, w: modeW, h: 26 });
    });
    return { rect: { ...SHOP_PANEL_RECT }, finalRect: null, buttons, texts,
      info: { ...summary, daily: opts.daily || null, modes,
        activeMode: opts.activeMode || null } };
  }
  // Lacquer panel, gold rim.
  rr(g, x, y, w, h, 12);
  g.fillStyle = 'rgba(90,20,16,0.97)';
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = '#C9A227';
  g.stroke();

  const totals = opts.totals || state.totals || { hong: 0, bach: 0 };
  // Header: shop title + wallet left, final score right (merged card).
  say(`${LI_XI_ICON} LÌ XÌ SHOP`, x + 12, y + 19, 17, '#F2D16B', 'left', 150);
  say(`${LI_XI_ICON} ${shop.balance}`, x + 142, y + 19, 16, '#FFF8EC', 'left', 70);
  say(`FINAL ${totals.hong}–${totals.bach}`, x + w - 12, y + 19, 16, '#FFF8EC', 'right', 96);
  // Ends row, numbers only (H), when the match carries them.
  const ends = (opts.endScores || state.endScores || []).slice(0, 8);
  if (ends.length) {
    const cellW = (w - 24) / ends.length;
    ends.forEach((end, i) => {
      say(`${end.hong}–${end.bach}`, x + 12 + cellW * (i + 0.5), y + 41, 13,
        end.hong > end.bach ? '#F2D16B' : '#E8D9BE', 'center', cellW - 4);
    });
  } else if (shop.lastReward) {
    say(shop.lastReward.label, x + w / 2, y + 41, 13, '#E8D9BE', 'center', w - 24);
  }
  const finalRect = { name: 'final-scoreboard', x, y, w, h: 52, opaque: 1 };

  // 3x3 shop grid: rows broom / jacket / handle, icon + name + price.
  const gridY = y + 50;
  const cellW = (w - 24 - 12) / 3;
  const cellH = 38;
  SHOP_ITEMS.forEach((item, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = x + 12 + col * (cellW + 6);
    const cy = gridY + row * (cellH + 4);
    const entry = summary.items[i];
    rr(g, cx, cy, cellW, cellH, 8);
    g.fillStyle = entry.equipped ? 'rgba(242,209,107,0.96)'
      : entry.owned ? 'rgba(255,248,236,0.92)'
        : entry.affordable ? 'rgba(255,248,236,0.78)' : 'rgba(120,90,70,0.55)';
    g.fill();
    g.lineWidth = entry.equipped ? 3 : 1.5;
    g.strokeStyle = entry.equipped ? '#B3261E' : '#C9A227';
    g.stroke();
    drawItemIcon(g, item, cx + 21, cy + cellH / 2);
    const ink = entry.affordable || entry.owned ? '#2B1B12' : '#E8D9BE';
    say(item.short, cx + 40, cy + 11, item.short.length >= 6 ? 10.5 : 12.5, ink, 'left', cellW - 42);
    const priceLabel = entry.equipped ? '✓ ON'
      : entry.owned ? '✓ OWN' : `${LI_XI_ICON}${item.price}`;
    say(priceLabel, cx + 40, cy + 28, 12.5,
      entry.equipped ? '#B3261E' : ink, 'left', cellW - 46);
    // Broom stat (LANE/CARRY/CURL trade-off) rides in the equip
    // message; the cell stays icon + name + price (H text budget).
    buttons.push({ id: `shop:${item.id}`, x: cx, y: cy, w: cellW, h: cellH });
  });

  // Daily challenge row: sun icon, goal, progress pips, reward.
  const dailyY = gridY + 3 * (cellH + 4) + 2;
  const daily = opts.daily || state.dailyChallenge || null;
  rr(g, x + 12, dailyY, w - 24, 36, 8);
  g.fillStyle = daily && daily.complete ? 'rgba(31,168,139,0.92)' : 'rgba(42,14,10,0.88)';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = '#C9A227';
  g.stroke();
  if (daily) {
    say(`☀ ${daily.short || daily.goal}`, x + 22, dailyY + 18, 14, '#FFF8EC', 'left', 170);
    const pips = '●'.repeat(Math.min(daily.progress || 0, daily.target || 1))
      + '○'.repeat(Math.max(0, (daily.target || 1) - (daily.progress || 0)));
    say(pips, x + 198, dailyY + 18, 13, '#F2D16B', 'left', 42);
    say(daily.claimed ? '✓ PAID' : `+${LI_XI_ICON}${daily.reward}`,
      x + w - 22, dailyY + 18, 14, '#F2D16B', 'right', 70);
    buttons.push({ id: 'daily:claim', x: x + 12, y: dailyY, w: w - 24, h: 36 });
  }

  // Mode strip (F7): QUICK / CUP / TRIAL / SKINS / 2P, real switches.
  const modes = opts.modes || ['QUICK', 'CUP', 'TRIAL', 'SKINS', '2P'];
  const activeMode = opts.activeMode || null;
  const modeY = dailyY + 42;
  const modeW = (w - 24 - (modes.length - 1) * 6) / modes.length;
  modes.forEach((mode, i) => {
    const mx = x + 12 + i * (modeW + 6);
    const on = mode === activeMode;
    rr(g, mx, modeY, modeW, 26, 7);
    g.fillStyle = on ? '#F2D16B' : 'rgba(255,248,236,0.16)';
    g.fill();
    say(mode, mx + modeW / 2, modeY + 14, 13, on ? '#2B1B12' : '#FFF8EC', 'center', modeW - 6);
    buttons.push({ id: `shopMode:${mode}`, x: mx, y: modeY, w: modeW, h: 26 });
  });

  return {
    rect: { name: 'li-xi-shop', ...SHOP_PANEL_RECT, opaque: 1 },
    finalRect, buttons, texts,
    info: { ...summary, daily, modes, activeMode,
      rect: { ...SHOP_PANEL_RECT } },
  };
}

/** Daily seeded challenge (FIX2 F6): one goal per calendar day, picked
 * deterministically from the date seed (same date, same challenge on
 * every machine), tracked from real shot outcomes in finishDelivery,
 * paying a lì xì reward into the shop wallet on completion. Shown as
 * one row inside the cup shop panel (icon + goal + pips + reward). */



// Goals are all measurable from the graded shot event the match loop
// already computes (removed / bestCm / guard / freezeGapCm / knot).
export const DAILY_TEMPLATES = Object.freeze([
  { id: 'takeouts', icon: '◎', goal: 'Remove 2 rival stones', short: '2 TAKEOUTS',
    target: 2, reward: 100, gain: (e) => Math.min(2, e.removed || 0) },
  { id: 'double', icon: '◎◎', goal: 'Land one clean double', short: '1 DOUBLE',
    target: 1, reward: 120, gain: (e) => ((e.removed || 0) >= 2 ? 1 : 0) },
  { id: 'button', icon: '◉', goal: 'Draw within 50 cm twice', short: '2× ≤50cm',
    target: 2, reward: 100, gain: (e) => (e.bestCm != null && e.bestCm <= 50 && e.lying ? 1 : 0) },
  { id: 'guard', icon: '⛨', goal: 'Set a centre guard', short: 'CENTRE GUARD',
    target: 1, reward: 80, gain: (e) => (e.centreGuard || e.guard ? 1 : 0) },
  { id: 'freeze', icon: '❄', goal: 'Freeze within 20 cm', short: 'FREEZE ≤20cm',
    target: 1, reward: 110, gain: (e) => (e.freezeGapCm != null && e.freezeGapCm <= 20 ? 1 : 0) },
  { id: 'knot', icon: '◆', goal: 'Ride the Gold-Jade Knot', short: 'RIDE THE KNOT',
    target: 1, reward: 110, gain: (e) => (e.rodeKnot ? 1 : 0) },
  { id: 'takeout-one', icon: '◎', goal: 'Remove a rival stone', short: '1 TAKEOUT',
    target: 1, reward: 80, gain: (e) => ((e.removed || 0) >= 1 ? 1 : 0) },
]);

/** FNV-1a hash of the ISO date: the daily seed. */
export function dailySeed(dateStr) {
  let hash = 0x811c9dc5;
  const text = String(dateStr || '');
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function todayISO(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The challenge for a date: deterministic template + reward. */
export function dailyChallengeForDate(dateStr) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? dateStr : todayISO();
  const seed = dailySeed(date);
  const template = DAILY_TEMPLATES[seed % DAILY_TEMPLATES.length];
  return {
    date, seed, id: template.id, icon: template.icon,
    goal: template.goal, short: template.short,
    target: template.target, reward: template.reward,
    progress: 0, complete: false, claimed: false,
  };
}

/**
 * Attach today's challenge to the state. Frozen shot scenes pin the
 * date (state.dailyDate or the Tết final date) so captures stay
 * deterministic; live play uses the real calendar day and rolls over
 * when the date changes (progress resets, unclaimed reward expires).
 */
export function ensureDaily(state, dateStr) {
  if (!state) return null;
  const date = dateStr || state.dailyDate
    || (state.shotName || state.frozen ? '2027-01-01' : todayISO());
  if (!state.dailyChallenge || state.dailyChallenge.date !== date) {
    state.dailyChallenge = dailyChallengeForDate(date);
  }
  return state.dailyChallenge;
}

/**
 * Feed one graded shot into the daily goal. Only the human side counts
 * (both sides in hotseat). Returns { gained, completedNow, challenge }.
 */
export function recordDailyShot(state, event = {}) {
  const challenge = ensureDaily(state);
  if (!challenge || challenge.complete) {
    return { gained: 0, completedNow: false, challenge };
  }
  const hotseat = state.gameMode === 'hotseat' || state.mode === 'local';
  if (!hotseat && event.team && event.team !== (state.human || 'hong')) {
    return { gained: 0, completedNow: false, challenge };
  }
  const template = DAILY_TEMPLATES.find((entry) => entry.id === challenge.id);
  const gained = template ? Math.max(0, template.gain(event) || 0) : 0;
  if (!gained) return { gained: 0, completedNow: false, challenge };
  challenge.progress = Math.min(challenge.target, challenge.progress + gained);
  const completedNow = challenge.progress >= challenge.target && !challenge.complete;
  challenge.complete = challenge.progress >= challenge.target;
  return { gained, completedNow, challenge };
}

/** Pay the daily reward into the lì xì wallet, exactly once. */
export function claimDailyReward(state) {
  const challenge = ensureDaily(state);
  ensureShop(state);
  if (!challenge.complete || challenge.claimed) {
    return { ok: false, reason: challenge.claimed ? 'already-claimed' : 'incomplete',
      challenge, balance: state.liXi.balance };
  }
  challenge.claimed = true;
  const balance = awardLiXi(state, challenge.reward, `daily:${challenge.date}`);
  return { ok: true, reward: challenge.reward, challenge, balance };
}

/** Local two-player hotseat (FIX2 F7): two humans share one mouse,
 * Hồng Hạc is Player 1 and Bạch Ngọc is Player 2. Both sides aim,
 * throw and sweep by hand; the AI never plans, throws or sweeps in
 * this mode, and the daily challenge counts both players' shots.
 * Every turn change names the player to throw (pass-the-mouse prompt
 * in the message, P1/P2 prompt in the hint bar). Shown in the cup
 * mode strip as 2P. */



export const HOTSEAT_MODE_ID = 'hotseat';
export const HOTSEAT_LABEL = '2P';
export const HOTSEAT_PLAYERS = Object.freeze([
  Object.freeze({ team: 'hong', player: 'P1', name: 'Player 1', teamName: TEAMS.hong.name }),
  Object.freeze({ team: 'bach', player: 'P2', name: 'Player 2', teamName: TEAMS.bach.name }),
]);

export function isHotseat(state) {
  return !!state && (state.gameMode === HOTSEAT_MODE_ID || state.mode === 'local');
}

export function hotseatPlayerFor(team) {
  return HOTSEAT_PLAYERS.find((entry) => entry.team === team) || HOTSEAT_PLAYERS[0];
}

/** Attach the hotseat ledger (turn counts per player); idempotent. */
export function ensureHotseat(state) {
  if (!state) return null;
  if (!isHotseat(state)) return state.hotseat || null;
  if (!state.hotseat || typeof state.hotseat !== 'object') {
    state.hotseat = {
      players: HOTSEAT_PLAYERS.map((entry) => ({ ...entry })),
      turns: { hong: 0, bach: 0 },
      lastThrower: null,
    };
  }
  const hotseat = state.hotseat;
  if (!hotseat.turns || typeof hotseat.turns !== 'object') {
    hotseat.turns = { hong: 0, bach: 0 };
  }
  for (const team of ['hong', 'bach']) {
    if (!Number.isFinite(hotseat.turns[team]) || hotseat.turns[team] < 0) {
      hotseat.turns[team] = 0;
    }
  }
  if (!Array.isArray(hotseat.players) || hotseat.players.length !== 2) {
    hotseat.players = HOTSEAT_PLAYERS.map((entry) => ({ ...entry }));
  }
  return hotseat;
}

/**
 * Whose hands are on the mouse: in hotseat (and trials) every throw
 * is human; otherwise only the human team's turns are.
 */
export function isHumanTurn(state) {
  if (!state) return false;
  if (isHotseat(state) || state.gameMode === 'trial') return true;
  return state.thrower === state.human;
}

/** The AI plans and throws only outside hotseat and trials. */
export function aiEnabled(state) {
  if (!state || isHotseat(state) || state.gameMode === 'trial') return false;
  return state.thrower !== state.human;
}

/** Pass-the-mouse prompt naming the player to throw next. */
export function hotseatTurnPrompt(state) {
  const entry = hotseatPlayerFor(state && state.thrower);
  return `${entry.player} · ${entry.teamName} to throw — pass the mouse.`;
}

/** Short hint-bar prompt (H text budget: player + team + verb). */
export function hotseatHudPrompt(state) {
  const entry = hotseatPlayerFor(state && state.thrower);
  const verb = state && state.phase === 'slide' ? 'SWEEP' : 'THROW';
  return `${entry.player} ${TEAMS[entry.team].short} ${verb}`;
}

/** Record a human throw by `team`; returns the next player's prompt. */
export function noteHotseatThrow(state, team) {
  const hotseat = ensureHotseat(state);
  if (!hotseat) return null;
  const side = team === 'bach' ? 'bach' : 'hong';
  hotseat.turns[side] += 1;
  hotseat.lastThrower = side;
  return hotseat;
}

/** Mode-menu line when a hotseat match starts. */
export function hotseatModeMessage(state) {
  const first = hotseatPlayerFor(state && state.thrower);
  return `Hotseat 2 players, AI off: P1 ${TEAMS.hong.name} vs P2 ${TEAMS.bach.name}. `
    + `${first.player} ${first.teamName} throws first.`;
}

/** End-of-match line naming the winning player, not just the team. */
export function hotseatWinnerMessage(winner, totals) {
  if (!winner) return 'Hotseat honours shared: the match is level.';
  const entry = hotseatPlayerFor(winner);
  const pts = totals || { hong: 0, bach: 0 };
  return `${entry.player} ${entry.teamName} wins the hotseat match ${pts.hong}–${pts.bach}.`;
}

/** Skins mode with carry-over (FIX2 F7): every end is worth one skin.
 * The hammer team must score 2+ to take the skin; the team without
 * hammer takes it with any steal. A blank end, or the hammer team
 * scoring exactly 1, wins nobody the skin: it carries over and the
 * next end is worth one more. Points still count on the scoreboard,
 * but the match is won on skins (points break a skins tie). Eight
 * ends, extra ends while the skins are level or a live carry can
 * still change the winner, capped at eleven. Shown in the cup mode
 * strip as SKINS; live, the score bug digits are skins won and the
 * pill is the skin value at stake this end. */



export const SKINS_MODE_ID = 'skins';
export const SKINS_LABEL = 'SKINS';
export const SKINS_MAX_ENDS = 11;

export function isSkinsMode(state) {
  return !!state && state.gameMode === SKINS_MODE_ID;
}

export function createSkinsState() {
  return { hong: 0, bach: 0, carry: 0, history: [], last: null };
}

/** Attach the skins ledger; idempotent, never resets a live match. */
export function ensureSkins(state) {
  if (!state) return null;
  if (!state.skins || typeof state.skins !== 'object') {
    state.skins = createSkinsState();
  }
  const skins = state.skins;
  for (const team of ['hong', 'bach']) {
    if (!Number.isFinite(skins[team]) || skins[team] < 0) skins[team] = 0;
  }
  if (!Number.isFinite(skins.carry) || skins.carry < 0) skins.carry = 0;
  if (!Array.isArray(skins.history)) skins.history = [];
  if (!('last' in skins)) skins.last = null;
  return skins;
}

/** Skins at stake this end: the end's own skin plus every carry. */
export function skinsAtStake(state) {
  return ensureSkins(state).carry + 1;
}

/**
 * Pure skin ruling for one finished end. `result` is scoreEnd's
 * { team, points, blank }; `hammer` held last stone; `carry` is the
 * skins carried into the end. Returns who takes how many, or that
 * the whole stake carries on.
 */
export function skinOutcome(result, hammer, carry) {
  const stake = Math.max(0, carry || 0) + 1;
  const hammerTeam = hammer === 'bach' ? 'bach' : 'hong';
  if (!result || result.blank || !result.team || !(result.points > 0)) {
    return { winner: null, amount: 0, stake, carry: stake, reason: 'blank' };
  }
  if (result.team !== hammerTeam) {
    return { winner: result.team, amount: stake, stake, carry: 0, reason: 'steal' };
  }
  if (result.points >= 2) {
    return { winner: result.team, amount: stake, stake, carry: 0, reason: 'hammer-two' };
  }
  return { winner: null, amount: 0, stake, carry: stake, reason: 'hammer-one' };
}

/**
 * Award (or carry) the skin for a finished end, exactly once per end
 * number, so a summary repaint or a repeated close can never pay the
 * same skin twice. Returns the recorded outcome.
 */
export function awardSkinForEnd(state, result, hammer, end) {
  const skins = ensureSkins(state);
  const endNo = end || state.end || skins.history.length + 1;
  const done = skins.history.find((row) => row.end === endNo);
  if (done) return done;
  const outcome = skinOutcome(result, hammer, skins.carry);
  if (outcome.winner) skins[outcome.winner] += outcome.amount;
  skins.carry = outcome.carry;
  const row = {
    end: endNo,
    hammer: hammer === 'bach' ? 'bach' : 'hong',
    scorer: result && result.team ? result.team : null,
    points: result && result.points ? result.points : 0,
    winner: outcome.winner,
    amount: outcome.amount,
    stake: outcome.stake,
    carry: outcome.carry,
    reason: outcome.reason,
    skins: { hong: skins.hong, bach: skins.bach },
  };
  skins.history.push(row);
  skins.last = row;
  return row;
}

/** Match winner on skins; total points break a skins tie. */
export function skinsWinner(state, totals) {
  const skins = ensureSkins(state);
  if (skins.hong !== skins.bach) return skins.hong > skins.bach ? 'hong' : 'bach';
  const pts = totals || state.totals || { hong: 0, bach: 0 };
  if ((pts.hong || 0) === (pts.bach || 0)) return null;
  return (pts.hong || 0) > (pts.bach || 0) ? 'hong' : 'bach';
}

/**
 * Is the skins match decided after `playedEnds` ends? Regulation is
 * SHEET.ends; play on while the skins are level, or a carried stake
 * can still flip the winner, up to SKINS_MAX_ENDS.
 */
export function skinsMatchOver(state, playedEnds) {
  const skins = ensureSkins(state);
  const played = playedEnds || 0;
  if (played >= SKINS_MAX_ENDS) return true;
  if (played < SHEET.ends) return false;
  const diff = Math.abs(skins.hong - skins.bach);
  if (diff === 0) return false;
  if (skins.carry > 0 && diff <= skins.carry) return false;
  return true;
}

/** Compact score-bug label: skins won and the stake this end. */
export function skinsLabel(state) {
  const skins = ensureSkins(state);
  return `SKINS ${skins.hong}–${skins.bach} · ×${skins.carry + 1}`;
}

/** One-line ruling for the end summary / next-end message. */
export function skinsEndMessage(row) {
  if (!row) return '';
  const stakeWord = row.stake === 1 ? 'skin' : 'skins';
  if (row.winner) {
    const how = row.reason === 'steal' ? 'steals' : 'scores';
    return `${TEAMS[row.winner].name} ${how} and takes ${row.amount} ${stakeWord} `
      + `(skins ${row.skins.hong}–${row.skins.bach}).`;
  }
  const why = row.reason === 'blank'
    ? 'Blank end'
    : `${TEAMS[row.hammer].name} scores 1 with hammer, no skin`;
  return `${why}. ${row.carry} ${row.carry === 1 ? 'skin carries' : 'skins carry'}: `
    + `next end worth ×${row.carry + 1}.`;
}

/** Mode-menu line when a skins match starts. */
export function skinsModeMessage(state) {
  const skins = ensureSkins(state);
  return `Skins match: each end 1 skin, hammer needs 2, a steal takes it, `
    + `blank or hammer-1 carries (now ×${skins.carry + 1}). `
    + `${TEAMS[otherTeam(state.hammer || 'bach')].name} throws first.`;
}
