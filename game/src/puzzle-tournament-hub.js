/** Puzzle & Tournament Hub (FIX9 Part F): the real in-game showcase
 * screen for the 36 last-stone puzzle challenges, the 8 adaptive rival
 * skips and the 18-club Tet Cup ladder.
 *
 * Data is the game's own, never staged text: the 36 cards are the 12
 * tactical trials in strategy/last-stone-puzzles.js (via data-trials.js)
 * at their three star tiers, each card drawing that trial's real seeded
 * stones on a top-down house diagram; the ladder rows are the 8 rival
 * skips in data-skips.js with their Tet Cup stage/result from
 * tet-cup.js (TET_STAGES + the live cup ladder when a cup is running);
 * the club count is the 18 feats in data-feats.js. Selecting a card
 * starts that trial; selecting a ladder row challenges that skip.
 * Open with T in live play, paginate with the on-screen buttons or
 * arrow keys, close with T/Esc. The staged ?shot=replay scene opens
 * the hub in showcase mode (cards 1/12/18/24/30/36) for screenshot 3;
 * the live multicam replay itself is untouched. */

import { TRIALS } from './data-trials.js';
import { HALLS, RIVAL_SKIPS, hallById } from './data-skips.js';
import { TET_STAGES } from './tet-cup.js';
import { FEATS } from './data-feats.js';

const SANS = '"Segoe UI", Candara, "Trebuchet MS", sans-serif';
const GOLD = '#eec666';
const CREAM = '#fff4d6';
const GREEN = '#a0ebb4';
const PANEL = '#3a1410';
const PANEL_DARK = '#1e0e0c';
const TEE_X = 36.02;
const HOUSE_R = 1.829;

/** Short tactical objective for one star tier of a trial, priced from
 * the trial's real star thresholds (evaluateTrial grades the same
 * numbers, so the card never promises what the grader does not). */
function objectiveFor(trial, tier) {
  const t = trial.stars[tier - 1];
  switch (trial.metric) {
    case 'guard': return `Centre guard within ${t} cm of the line`;
    case 'freeze': return `Freeze gap ${t} cm or less`;
    case 'peel': return tier === 1 ? 'Peel 1 guard out of the zone'
      : tier === 2 ? 'Peel both guards out' : 'Peel both guards, roll clear';
    case 'double': return tier === 1 ? 'Remove 1 rival stone'
      : tier === 2 ? 'Remove 2 rival stones' : 'Remove 2, stay in the house';
    case 'takeout': return tier === 3 ? 'Remove rival, lie shot rock'
      : 'Remove the rival, stay in house';
    case 'hit-roll': return tier === 3 ? 'Take out, roll behind cover'
      : 'Take out and roll to cover';
    case 'steal': return tier === 3 ? 'Steal 2 without the hammer'
      : 'Score without the hammer';
    case 'come-around': return `Curl behind guard, within ${t} cm`;
    case 'knot-ride': return tier === 1 ? 'Ride the Gold-Jade Knot'
      : tier === 2 ? 'Ride knot, finish in house'
        : 'Ride knot, within 30 cm';
    case 'raise': return `Raise guard within ${t} cm`;
    default: return `Finish within ${t} cm of the button`;
  }
}

/** The 36 puzzle cards: 12 trials x 3 star tiers, in trial order. */
export const PUZZLE_CARDS = TRIALS.flatMap((trial, trialIndex) =>
  [1, 2, 3].map((tier) => ({
    n: trialIndex * 3 + tier,
    trialIndex,
    trialId: trial.id,
    tier,
    title: trial.name.toUpperCase(),
    venue: hallById(trial.hall).name.replace(/ (Ice Hall|Red Pavilion|Pine Sheet|Imperial Rink|Lantern Sheet)$/, ''),
    objective: objectiveFor(trial, tier),
    goal: trial.goal,
    stones: trial.stones || [],
  })));

/** Showcase spread for the staged screenshot: first, then every sixth
 * card to the finale, exactly the spread the hub opens on for shot 3. */
export const HUB_SHOWCASE = Object.freeze([0, 11, 17, 23, 29, 35]);
export const HUB_PAGE_SIZE = 6;
export const HUB_PAGES = Math.ceil(PUZZLE_CARDS.length / HUB_PAGE_SIZE);

export function ensureHub(state) {
  if (!state) return null;
  if (!state.hub || typeof state.hub !== 'object') {
    state.hub = { open: false, page: 0, selected: 0, ladderSelected: 0, showcase: false };
  }
  return state.hub;
}

export function openPuzzleHub(state, opts = {}) {
  const hub = ensureHub(state);
  if (!hub) return null;
  hub.open = true;
  hub.showcase = !!opts.showcase;
  if (opts.showcase) {
    hub.selected = HUB_SHOWCASE[HUB_SHOWCASE.length - 1];
    hub.ladderSelected = 1;
  } else if (Number.isFinite(opts.selected)) {
    hub.selected = Math.max(0, Math.min(PUZZLE_CARDS.length - 1, opts.selected));
    hub.page = Math.floor(hub.selected / HUB_PAGE_SIZE);
  }
  if (!state.frozen) {
    hub.prevPaused = !!state.paused;
    state.paused = true;
  }
  return hub;
}

export function closePuzzleHub(state) {
  const hub = ensureHub(state);
  if (!hub) return null;
  hub.open = false;
  hub.showcase = false;
  if (!state.frozen) state.paused = !!hub.prevPaused;
  return hub;
}

export function hubSetPage(state, page) {
  const hub = ensureHub(state);
  if (!hub) return null;
  hub.showcase = false;
  hub.page = ((page % HUB_PAGES) + HUB_PAGES) % HUB_PAGES;
  hub.selected = hub.page * HUB_PAGE_SIZE;
  return hub;
}

/** Cards visible right now: the showcase spread or one page of six. */
export function hubVisibleCards(state) {
  const hub = ensureHub(state);
  const indices = hub && hub.showcase
    ? HUB_SHOWCASE
    : Array.from({ length: HUB_PAGE_SIZE },
      (_, i) => (hub ? hub.page : 0) * HUB_PAGE_SIZE + i)
      .filter((i) => i < PUZZLE_CARDS.length);
  return indices.map((i) => PUZZLE_CARDS[i]);
}

/** Ladder rows: the 8 rival skips in roster order, status from the
 * live cup ladder/stage when a cup exists, else their Tet Cup stage
 * or signature role. The hub shows the first six; all eight are here. */
export function hubLadderRows(state) {
  const cup = (state && (state.cup || state.tetCup)) || null;
  return RIVAL_SKIPS.map((skip, i) => {
    const stage = TET_STAGES.find((s) => s.skip === skip.id) || null;
    const row = cup && Array.isArray(cup.ladder)
      ? cup.ladder.find((entry) => entry.skip === skip.id) : null;
    let status;
    if (row && row.result) {
      const won = /^W /.test(row.result) || /FINAL W /.test(row.result);
      const score = row.result.replace(/^(FINAL )?W /, '').replace(/^L /, '');
      status = won ? `DEFEATED ${score}` : row.result.startsWith('L ') ? `LOST ${score}` : row.result;
    } else if (cup && stage && cup.stage === TET_STAGES.indexOf(stage) && !cup.complete) {
      status = `${stage.label} · NEXT MATCH`;
    } else if (stage) {
      status = `${stage.label} · ${stage.name.toUpperCase()}`;
    } else {
      status = `ACCURACY ${Math.round(skip.accuracy * 100)}%`;
    }
    return {
      rank: i + 1,
      skipId: skip.id,
      name: skip.name.toUpperCase(),
      stop: skip.stop,
      status,
      signature: skip.signature.name,
      accuracy: skip.accuracy,
    };
  });
}

function starsEarned(state) {
  if (state && Number.isFinite(state.trialStarsTotal) && state.trialStarsTotal > 0) {
    return state.trialStarsTotal;
  }
  if (state && state.progress && Number.isFinite(state.progress.trials)) {
    return state.progress.trials;
  }
  return 0;
}

// --- Drawing ---------------------------------------------------------------

const GRID = { x: 32, y: 118, w: 826, h: 558 };
const CARD = { w: 264, h: 271, gapX: 17, gapY: 16 };
const SIDE = { x: 880, y: 118, w: 368, h: 558 };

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

/** Top-down mini house: 12-ft blue, 8-ft white, 4-ft red, button, and
 * the trial's real seeded stones (hong red, bach green) at sheet
 * coordinates, guards included. */
function drawMiniHouse(g, card, cx, cy, scale) {
  const px = (wx) => cx + (wx - TEE_X) * scale;
  const py = (wy) => cy + wy * scale;
  g.fillStyle = '#dcebf2';
  roundRectPath(g, cx - 2.62 * scale, cy - 2.32 * scale, 5.24 * scale, 4.64 * scale, 8);
  g.fill();
  g.strokeStyle = 'rgba(58,20,16,0.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(px(TEE_X - 2.62), py(0));
  g.lineTo(px(TEE_X + 2.62), py(0));
  g.moveTo(px(TEE_X), py(-2.32));
  g.lineTo(px(TEE_X), py(2.32));
  g.stroke();
  const rings = [[HOUSE_R, '#2456c8'], [1.219, '#f4f7f9'], [0.610, '#d7263d'], [0.152, '#f4f7f9']];
  for (const [r, color] of rings) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(px(TEE_X), py(0), r * scale, 0, Math.PI * 2);
    g.fill();
  }
  for (const stone of card.stones) {
    const sx = px(stone.x);
    const sy = py(stone.y);
    g.fillStyle = stone.team === 'hong' ? '#d7263d' : '#1fa88b';
    g.strokeStyle = '#3a1410';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(sx, sy, Math.max(5, 0.292 * scale), 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,244,214,0.9)';
    g.beginPath();
    g.arc(sx, sy, Math.max(2, 0.09 * scale), 0, Math.PI * 2);
    g.fill();
  }
}

/**
 * Draw the full-screen hub on the HUD canvas and return its layout
 * record ({ rects, texts, buttons, cards, ladder, ... }) for the
 * capture sidecar and input hit-testing. With g null it only computes
 * the record (headless checks).
 */
export function drawPuzzleHub(g, state) {
  const hub = ensureHub(state) || { page: 0, selected: 0, ladderSelected: 0, showcase: false };
  const cards = hubVisibleCards(state);
  const ladder = hubLadderRows(state).slice(0, 6);
  const earned = starsEarned(state);
  const texts = [];
  const rects = [];
  const buttons = [];

  const text = (str, x, y, size, color, align = 'left', weight = 700, maxW = Infinity) => {
    let fitted = size;
    let w = str.length * size * 0.58;
    if (g) {
      g.font = `${weight} ${fitted}px ${SANS}`;
      w = g.measureText(str).width;
      while (w > maxW && fitted > 9) {
        fitted -= 0.5;
        g.font = `${weight} ${fitted}px ${SANS}`;
        w = g.measureText(str).width;
      }
      g.fillStyle = color;
      g.textAlign = align;
      g.textBaseline = 'alphabetic';
      g.fillText(str, x, y);
    }
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    texts.push({
      text: str, x, y, size: fitted, w, align,
      bbox: { l: x0, t: y - fitted * 0.8, r: x0 + w, b: y + fitted * 0.25 },
    });
    return w;
  };
  const panel = (x, y, w, h, fill, border, borderW = 2, r = 10) => {
    if (!g) return;
    roundRectPath(g, x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
    if (border) {
      g.lineWidth = borderW;
      g.strokeStyle = border;
      g.stroke();
    }
  };

  // Backdrop + header (y 0..92) + footer (y 738..800).
  if (g) {
    g.fillStyle = PANEL_DARK;
    g.fillRect(0, 0, 1280, 800);
    g.fillStyle = PANEL;
    g.fillRect(0, 0, 1280, 92);
    g.fillStyle = GOLD;
    g.fillRect(0, 88, 1280, 4);
    g.fillRect(0, 738, 1280, 4);
    g.fillStyle = PANEL;
    g.fillRect(0, 742, 1280, 58);
  }
  rects.push({ name: 'hub-backdrop', x: 0, y: 0, w: 1280, h: 800, opaque: 1 });
  rects.push({ name: 'hub-header', x: 0, y: 0, w: 1280, h: 92, opaque: 1 });
  rects.push({ name: 'hub-footer', x: 0, y: 738, w: 1280, h: 62, opaque: 1 });
  text(`${PUZZLE_CARDS.length} LAST-STONE PUZZLES  ·  ${RIVAL_SKIPS.length} RIVAL SKIPS  ·  ${HALLS.length} LACQUER RINKS`,
    640, 58, 34, GOLD, 'center', 800, 1220);
  text(`${PUZZLE_CARDS.length} LAST-STONE PUZZLES · ${RIVAL_SKIPS.length} ADAPTIVE RIVAL SKIPS · ${FEATS.length}-CLUB TẾT CUP`,
    640, 780, 28, GOLD, 'center', 800, 1220);

  // Left 3x2 puzzle grid (x 32..858, y 118..676).
  const cardRects = [];
  cards.forEach((card, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = GRID.x + col * (CARD.w + CARD.gapX);
    const y = GRID.y + row * (CARD.h + CARD.gapY);
    const selected = (card.n - 1) === hub.selected;
    panel(x, y, CARD.w, CARD.h, selected ? '#4a1a12' : PANEL,
      selected ? GOLD : 'rgba(238,198,102,0.45)', selected ? 4 : 2, 12);
    const rect = {
      name: `hub-card-${card.n}`, x, y, w: CARD.w, h: CARD.h, opaque: 1,
      label: `#${String(card.n).padStart(2, '0')} ${card.title}`,
    };
    rects.push(rect);
    cardRects.push({ ...rect, n: card.n, trialId: card.trialId, tier: card.tier });
    buttons.push({ id: `hub:card:${card.n - 1}`, x, y, w: CARD.w, h: CARD.h });
    text(`#${String(card.n).padStart(2, '0')} ${card.title}`, x + 16, y + 34, 20,
      selected ? GOLD : CREAM, 'left', 800, CARD.w - 92);
    text(`${card.tier}/3 ★`,
      x + CARD.w - 14, y + 34, 17, '#ffe082', 'right', 800);
    if (g) drawMiniHouse(g, card, x + CARD.w / 2, y + 122, 29);
    const venueLine = card.n === PUZZLE_CARDS.length
      ? `${card.venue} · ${card.tier}★ · TẾT CUP FINAL`
      : `${card.venue} · ${card.tier}★ target`;
    text(venueLine, x + 16, y + 212, 16, GREEN, 'left', 700, CARD.w - 32);
    text(card.objective, x + 16, y + 238, 16, CREAM, 'left', 700, CARD.w - 32);
    text(card.goal, x + 16, y + 260, 13, 'rgba(255,244,214,0.72)', 'left', 400, CARD.w - 32);
  });

  // Right Tet Cup ladder panel (x 880..1248, y 118..676).
  panel(SIDE.x, SIDE.y, SIDE.w, SIDE.h, PANEL, GOLD, 3, 12);
  rects.push({ name: 'hub-ladder', x: SIDE.x, y: SIDE.y, w: SIDE.w, h: SIDE.h, opaque: 1 });
  text(`TẾT CUP · ${FEATS.length}-CLUB LADDER`, SIDE.x + SIDE.w / 2, SIDE.y + 40,
    25, GOLD, 'center', 800, SIDE.w - 28);
  text(`${FEATS.length} CLUBS · ${RIVAL_SKIPS.length} SKIPS · ${TET_STAGES.length} STAGES · ${earned}/${PUZZLE_CARDS.length}★`,
    SIDE.x + SIDE.w / 2, SIDE.y + 66, 15, GREEN, 'center', 700, SIDE.w - 28);
  const ladderRects = [];
  ladder.forEach((row, i) => {
    const x = SIDE.x + 16;
    const y = SIDE.y + 84 + i * 78;
    const w = SIDE.w - 32;
    const h = 68;
    const selected = i === hub.ladderSelected;
    panel(x, y, w, h, selected ? '#4a1a12' : PANEL_DARK,
      selected ? GOLD : 'rgba(238,198,102,0.4)', selected ? 3 : 1.5, 9);
    const rect = {
      name: `hub-ladder-${row.skipId}`, x, y, w, h, opaque: 1,
      label: `${row.rank}. ${row.name} (${row.stop}) — ${row.status}`,
    };
    rects.push(rect);
    ladderRects.push({ ...rect, skipId: row.skipId, status: row.status });
    buttons.push({ id: `hub:ladder:${row.skipId}`, x, y, w, h });
    text(`${row.rank}. ${row.name} (${row.stop})`, x + 14, y + 28, 19,
      selected ? GOLD : CREAM, 'left', 800, w - 28);
    text(`${row.status} · ${row.signature}`, x + 14, y + 53, 14,
      row.status.startsWith('DEFEATED') ? GREEN : '#ffe082', 'left', 700, w - 28);
  });

  // Nav strip between grid and footer (y 688..726).
  const pageLabel = hub.showcase
    ? `SHOWCASE · 6 OF ${PUZZLE_CARDS.length} PUZZLES`
    : `PAGE ${hub.page + 1}/${HUB_PAGES}`;
  panel(32, 688, 118, 38, PANEL, GOLD, 2, 8);
  panel(162, 688, 118, 38, PANEL, GOLD, 2, 8);
  rects.push({ name: 'hub-nav-prev', x: 32, y: 688, w: 118, h: 38, opaque: 1 });
  rects.push({ name: 'hub-nav-next', x: 162, y: 688, w: 118, h: 38, opaque: 1 });
  buttons.push({ id: 'hub:prev', x: 32, y: 688, w: 118, h: 38 });
  buttons.push({ id: 'hub:next', x: 162, y: 688, w: 118, h: 38 });
  text('◀ PREV', 91, 713, 16, GOLD, 'center', 800);
  text('NEXT ▶', 221, 713, 16, GOLD, 'center', 800);
  text(`${pageLabel} · CLICK A PUZZLE TO PLAY · CLICK A SKIP TO CHALLENGE · T CLOSE`,
    1248, 713, 16, CREAM, 'right', 700, 940);

  return {
    open: true,
    showcase: !!hub.showcase,
    page: hub.page,
    pages: HUB_PAGES,
    selected: hub.selected,
    ladderSelected: hub.ladderSelected,
    puzzleTotal: PUZZLE_CARDS.length,
    rivalTotal: RIVAL_SKIPS.length,
    clubTotal: FEATS.length,
    hallTotal: HALLS.length,
    starsEarned: earned,
    cards: cardRects,
    ladder: ladderRects,
    rects,
    texts,
    buttons,
  };
}
