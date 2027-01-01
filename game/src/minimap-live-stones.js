/** FIX6 PART4: live full-sheet minimap. Every dot is a real stone from
 * state.stones at its true normalized (x,y): sheet x (hack->back
 * board) maps bottom->top, lateral y maps across the strip. Hoglines,
 * FGZ shading, house rings and remembered lacquer lanes are drawn
 * from SHEET geometry and state.lanes; no static/fake dots. */
import { PALETTE, SHEET } from './config.js';

/** Far-left strip of the 1280x800 frame (PART6 layout). */
export const MINIMAP_RECT = Object.freeze({ x: 12, y: 62, w: 58, h: 260 });

const TEAM_COLOUR = { hong: PALETTE.cinnabar, bach: PALETTE.jade };

/** Project sheet metres to minimap pixels inside rect. */
export function minimapProject(x, y, rect = MINIMAP_RECT) {
  const top = rect.y + 16, bottom = rect.y + rect.h - 16;
  const span = SHEET.backBoard - SHEET.hackX;
  return {
    x: rect.x + rect.w / 2 + (y / SHEET.halfWidth) * (rect.w / 2 - 5),
    y: bottom - ((x - SHEET.hackX) / span) * (bottom - top),
  };
}

/* Paint; returns {drawn,stones:[{id,team,px,py,moving}]} for checks. */
export function drawLiveSheetMinimap(g, state, rect = MINIMAP_RECT) {
  if (!g || !rect) return { drawn: 0, stones: [] };
  const { x, y, w, h } = rect;
  const pxPerM_Y = (h - 32) / (SHEET.backBoard - SHEET.hackX);
  const pxPerM_X = (w - 10) / (2 * SHEET.halfWidth);
  g.save();
  g.beginPath();
  g.moveTo(x + 8, y);
  g.arcTo(x + w, y, x + w, y + h, 8);
  g.arcTo(x + w, y + h, x, y + h, 8);
  g.arcTo(x, y + h, x, y, 8);
  g.arcTo(x, y, x + w, y, 8);
  g.closePath();
  g.fillStyle = 'rgba(22,16,14,0.88)';
  g.fill();
  g.strokeStyle = 'rgba(201,151,63,0.75)';
  g.lineWidth = 1.2;
  g.stroke();
  g.clip();

  // Ice strip between the side lines.
  const iceL = minimapProject(SHEET.hackX, -SHEET.sideLine, rect).x;
  const iceR = minimapProject(SHEET.hackX, SHEET.sideLine, rect).x;
  g.fillStyle = PALETTE.ice;
  g.fillRect(iceL, y + 14, iceR - iceL, h - 28);

  // Free Guard Zone shading: far hogline to tee, house excluded below.
  const hogY = minimapProject(SHEET.hogX, 0, rect).y;
  const teeY = minimapProject(SHEET.teeX, 0, rect).y;
  g.fillStyle = 'rgba(31,95,191,0.16)';
  g.fillRect(iceL, teeY, iceR - iceL, hogY - teeY);

  // House rings as true ellipses under the anisotropic map.
  const tee = minimapProject(SHEET.teeX, 0, rect);
  const rings = [
    [SHEET.houseR, PALETTE.houseBlue], [SHEET.ring8, PALETTE.houseWhite],
    [SHEET.ring4, PALETTE.houseRed], [SHEET.buttonR, PALETTE.houseWhite],
  ];
  for (const [r, colour] of rings) {
    g.beginPath();
    g.ellipse(tee.x, tee.y, r * pxPerM_X, r * pxPerM_Y, 0, 0, Math.PI * 2);
    g.fillStyle = colour;
    g.fill();
  }

  // Centre line, hoglines (near + far), back line.
  g.strokeStyle = 'rgba(15,47,102,0.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x + w / 2, y + 14);
  g.lineTo(x + w / 2, y + h - 14);
  g.stroke();
  g.strokeStyle = PALETTE.houseRed;
  g.lineWidth = 1.6;
  for (const lineX of [SHEET.nearHogX, SHEET.hogX, SHEET.backX]) {
    const ly = minimapProject(lineX, 0, rect).y;
    g.beginPath();
    g.moveTo(iceL, ly);
    g.lineTo(iceR, ly);
    g.stroke();
  }

  // Remembered lacquer lanes: real polylines, alpha from strength.
  for (const lane of (state && state.lanes) || []) {
    if (!lane || !Array.isArray(lane.points) || lane.points.length < 2) continue;
    const strength = Math.max(0, Math.min(1, lane.strength ?? lane.heat ?? 0.5));
    g.beginPath();
    lane.points.forEach((p, i) => {
      const q = minimapProject(p.x, p.y, rect);
      if (i === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y);
    });
    g.strokeStyle = lane.team === 'bach'
      ? `rgba(31,168,139,${0.18 + strength * 0.4})`
      : `rgba(201,151,63,${0.18 + strength * 0.4})`;
    g.lineWidth = 1.6;
    g.stroke();
  }

  // Every live stone at its true position; moving stone gets a halo
  // pulsed by the real match clock.
  const clock = state && Number.isFinite(state.clock) ? state.clock : 0;
  const drawn = [];
  for (const s of (state && state.stones) || []) {
    if (!s || s.alive === false || !Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
    const p = minimapProject(s.x, s.y, rect);
    const rPx = Math.max(3, (s.r > 0 ? s.r : SHEET.stoneR) * pxPerM_X * 0.72);
    if (s.moving) {
      const pulse = 1 + 0.35 * (0.5 + 0.5 * Math.sin(clock * 7));
      g.beginPath();
      g.arc(p.x, p.y, rPx * 1.9 * pulse, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(242,209,107,0.95)';
      g.lineWidth = 1.8;
      g.stroke();
    }
    g.beginPath();
    g.arc(p.x, p.y, rPx, 0, Math.PI * 2);
    g.fillStyle = TEAM_COLOUR[s.team] || '#5A646E';
    g.fill();
    g.strokeStyle = '#FFFFFF';
    g.lineWidth = 1.2;
    g.stroke();
    drawn.push({ id: s.id, team: s.team, px: p.x, py: p.y, moving: !!s.moving });
  }

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 8.5px system-ui, sans-serif';
  g.fillStyle = '#F2D16B';
  g.fillText('HOUSE', x + w / 2, y + 7.5);
  g.fillText('HACK', x + w / 2, y + h - 7.5);
  g.restore();
  return { drawn: drawn.length, stones: drawn };
}
