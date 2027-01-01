/** Sweep decision card: the NO SWEEP vs SWEEP HARD! cover card with */
import { sweepDecisionLabel } from './sweep-decision-split.js';
import {
  clamp, num, placeClear, roundRectPath, setFont, text,
} from './hud-3d-scoreboard.js';

export function decisionRectOf(h) {
  const { state, isCover, isReplay, uiRects } = h;
const decisionLabel = (isCover || isReplay)
  ? sweepDecisionLabel(state.sweepDecision) : null;
let decisionRect = null;
if (decisionLabel && isCover) {
  // FIX7 PART1/3: clearest element after the house, docked just
  // above the one-row bottom strip (y724).
  decisionRect = { name: 'sweep-decision-card', x: 84, y: 636, w: 510, h: 80,
    opaque: 0.94, label: `NO SWEEP UNSWEPT ${decisionLabel.noSweep} SWEEP HARD SWEPT ${decisionLabel.sweep} ${decisionLabel.delta}` };
  uiRects.push(decisionRect);
}
  return { decisionLabel, decisionRect };
}

export function hurryRectOf(h) {
  const { state, opts, isCup, isAimDecision, avoid, uiRects } = h;
const sweepingNow = !isCup && !isAimDecision
  && (state.sweeping || num(state.sweepHeat, 0) > 0.05);
let hurryRect = null;
if (sweepingNow) {
  const a = opts.sweepAnchor || { x: 340, y: 380 };
  const w = 308; const h = 52;
  const cands = [
    { x: 96, y: 496, w, h },
    { x: Math.round(a.x - 64), y: Math.round(a.y + 202), w, h },
    { x: 96, y: 560, w, h },
    { x: Math.round(a.x - 330), y: Math.round(a.y + 150), w, h },
    { x: Math.round(a.x + 40), y: Math.round(a.y + 190), w, h },
    { x: 96, y: 470, w, h },
  ].map((c) => ({ ...c,
    x: clamp(c.x, 84, 1280 - 8 - w), y: clamp(c.y, 60, 724 - 8 - h) }));
  hurryRect = { name: 'sweep-call', ...placeClear(cands,
    avoid.concat(uiRects)), opaque: 0, label: 'HURRY HARD!' };
}

  return { sweepingNow, hurryRect };
}

export function drawSweepDecisionCard(h) {
  const { g, C, decisionRect, decisionLabel, selected } = h;
  if (decisionRect && decisionLabel) {
    const r = decisionRect;
    roundRectPath(g, r.x, r.y, r.w, r.h, 12);
    g.fillStyle = 'rgba(22,16,14,0.94)'; g.fill();
    g.lineWidth = 3; g.strokeStyle = C.goldBright; g.stroke();
    // Legend inside the card: slate dashed = UNSWEPT (left),
    g.lineCap = 'round';
    g.strokeStyle = '#8FA6BC'; g.lineWidth = 4; g.setLineDash([7, 5]);
    g.beginPath(); g.moveTo(r.x + 16, r.y + 18); g.lineTo(r.x + 52, r.y + 18); g.stroke();
    g.setLineDash([]);
    text(g, 'UNSWEPT', r.x + 60, r.y + 24, 16, '#9FB4C7', 'left', 800);
    text(g, 'NO SWEEP', r.x + 152, r.y + 24, 16, '#9FB4C7', 'left', 800);
    text(g, decisionLabel.noSweep, r.x + 16, r.y + 52, 19, C.ivory, 'left', 800, 216);
    text(g, '\u2192', r.x + r.w / 2, r.y + 46, 26, C.goldBright, 'center', 900);
    g.strokeStyle = '#E39A00'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(r.x + 272, r.y + 18); g.lineTo(r.x + 308, r.y + 18); g.stroke();
    text(g, 'SWEPT', r.x + 316, r.y + 24, 16, C.goldBright, 'left', 800);
    text(g, 'SWEEP HARD!', r.x + 384, r.y + 24, 16, C.goldBright, 'left', 800);
    text(g, decisionLabel.sweep, r.x + 272, r.y + 52, 19, C.ivory, 'left', 800, 216);
    const pct = selected && selected.forecast && selected.forecast.inHousePct != null
      ? ` \u00b7 ${Math.round(selected.forecast.inHousePct)}% in house` : '';
    text(g, decisionLabel.delta + pct, r.x + 16, r.y + 72, 14, C.goldBright, 'left', 700, r.w - 32);
  }

}

export function drawHurryCall(h) {
  const { g, opts, C, hurryRect, isCover } = h;
  if (hurryRect) {
    const anchors = Array.isArray(opts.sweepStreakAnchors)
      && opts.sweepStreakAnchors.length
      ? opts.sweepStreakAnchors
      : [{ x: hurryRect.x + 60, y: hurryRect.y - 30 },
         { x: hurryRect.x + 150, y: hurryRect.y - 18 }];
    g.lineCap = 'round';
    // FIX7 PART1: no white shine streaks on the cover ice.
    (isCover ? [] : anchors).slice(0, 4).forEach((p, ai) => {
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
    h.texts.push({ text: 'HURRY HARD!', x: cx, y: baseline, size: 44,
      w: g.measureText('HURRY HARD!').width, align: 'center',
      bbox: { l: hurryRect.x, t: hurryRect.y,
        r: hurryRect.x + hurryRect.w, b: hurryRect.y + hurryRect.h } });
  }

}
