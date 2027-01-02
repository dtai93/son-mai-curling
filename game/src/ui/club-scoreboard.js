/** Club scoreboard: line score, hammer, and rocks still to throw.
 * Extracted verbatim from scoreboard.js (FIX9 Part A); FIX5 numbers and
 * paint order unchanged. No imports: palette/theme deps arrive through
 * the createClubScoreboard binder. */

export function createClubScoreboard(deps) {
  const { PALETTE, SHEET, otherTeam, SANS, text } = deps;

  function boardRows(state) {
    const rows = state.endScores.slice();
    if ((state.phase === 'summary' || state.phase === 'over') && state.summary && rows.length < state.end) {
      const row = { hong: 0, bach: 0, blank: !state.summary.team || !!state.summary.blank };
      if (!row.blank) row[state.summary.team] = state.summary.points;
      rows.push(row);
    }
    return rows;
  }

  function shownHammer(state) {
    if (state.phase === 'summary' && state.summary && state.summary.team && !state.summary.blank) {
      return otherTeam(state.summary.team);
    }
    return state.hammer;
  }

  function remainingRocks(state, team) {
    const used = state.hammer === team ? Math.floor(state.stonesThrown / 2) : Math.ceil(state.stonesThrown / 2);
    return Math.max(0, SHEET.rocksPerTeam - used);
  }

  function drawHammerIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = Math.max(1, s * 0.1);
    ctx.beginPath();
    ctx.rect(-s * 0.55, -s * 0.42, s * 1.15, s * 0.36);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(-s * 0.1, -s * 0.08, s * 0.2, s * 0.72);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function paintLineScore(ctx, state, x, y, w, h, digit) {
    const rows = boardRows(state);
    const hammer = shownHammer(state);
    const size = digit || 18;
    const nameW = 136;
    const cols = 9;
    const colW = (w - nameW) / cols;
    ctx.font = `700 ${size}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const teams = [
      ['hong', 'HỒNG HẠC', '#D7263D'],
      ['bach', 'BẠCH NGỌC', '#1FA88B'],
    ];
    for (let r = 0; r < 2; r++) {
      const cy = y + (r === 0 ? h * 0.28 : h * 0.72);
      ctx.fillStyle = teams[r][2];
      ctx.beginPath();
      ctx.arc(x + 8, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `700 14px ${SANS}`;
      const nameWidth = ctx.measureText(teams[r][1]).width;
      text(ctx, teams[r][1], x + 18, cy - 7, 14, '#FFF8EC', 'left');
      if (hammer === teams[r][0]) drawHammerIcon(ctx, Math.min(x + nameW - 14, x + 28 + nameWidth), cy - 1, 8);
      let hong = 0;
      let bach = 0;
      for (let c = 0; c < 8; c++) {
        const row = rows[c];
        const cx = x + nameW + colW * c + colW / 2;
        if (c + 1 === state.end) {
          ctx.fillStyle = 'rgba(242, 209, 107, 0.35)';
          ctx.fillRect(cx - colW / 2 + 1, y + 2, colW - 2, h - 4);
        }
        const value = row ? (teams[r][0] === 'hong' ? row.hong : row.bach) : '';
        if (row) {
          hong += row.hong || 0;
          bach += row.bach || 0;
        }
        ctx.fillStyle = c + 1 === state.end ? PALETTE.goldBright : '#FFF8EC';
        ctx.font = `700 ${size}px ${SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(value === '' || value == null ? '' : String(value), cx, cy);
      }
      const total = teams[r][0] === 'hong' ? (state.totals ? state.totals.hong : hong) : (state.totals ? state.totals.bach : bach);
      ctx.fillStyle = '#F2D16B';
      ctx.fillText(String(total || 0), x + nameW + colW * 8 + colW / 2, cy);
    }
  }

  return { boardRows, shownHammer, remainingRocks, drawHammerIcon, paintLineScore };
}
