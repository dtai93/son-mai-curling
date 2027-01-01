/** Compact club scoreboard: two team rows, ends 1–8, a large total. */

export const CLUB_BOARD_RECT = Object.freeze({ x: 8, y: 4, w: 700, h: 84 });

export function createClubScoreboard(root) {
  ensureStyle();
  const board = document.createElement('div');
  board.id = 'club-scoreboard';
  board.style.width = `${CLUB_BOARD_RECT.w}px`;
  board.style.height = `${CLUB_BOARD_RECT.h}px`;
  const ends = 8;

  const endLabel = cell('div', 'end-label', 'END 1');
  const lastBadge = cell('div', 'last-stone', 'LAST STONE');
  lastBadge.dataset.badge = 'last-stone';
  lastBadge.hidden = true;
  const hammerWord = cell('div', 'hammer-word', 'HAMMER: Hồng');
  const headerMeta = cell('div', 'header-meta');
  headerMeta.appendChild(endLabel);
  headerMeta.appendChild(lastBadge);
  headerMeta.appendChild(hammerWord);

  const hongCards = [];
  const bachCards = [];
  const endNums = [];
  const hongRow = cell('div', 'team-row hong');
  const midRow = cell('div', 'end-row');
  const bachRow = cell('div', 'team-row bach');
  hongRow.appendChild(teamName('Hồng', 'hong'));
  midRow.appendChild(headerMeta);
  bachRow.appendChild(teamName('Bạch', 'bach'));

  for (let i = 0; i < ends; i++) {
    const num = cell('div', 'end-number', String(i + 1));
    num.dataset.endNumber = String(i + 1);
    endNums.push(num);
    midRow.appendChild(num);

    const hongCard = cell('div', 'point-card', '-');
    hongCard.dataset.team = 'hong';
    hongCard.dataset.end = String(i + 1);
    hongCards.push(hongCard);
    hongRow.appendChild(hongCard);

    const bachCard = cell('div', 'point-card', '-');
    bachCard.dataset.team = 'bach';
    bachCard.dataset.end = String(i + 1);
    bachCards.push(bachCard);
    bachRow.appendChild(bachCard);
  }

  const totalHead = cell('div', 'total-head', 'TOT');
  const hongTotal = cell('div', 'total', '0');
  const bachTotal = cell('div', 'total', '0');
  midRow.appendChild(totalHead);
  hongRow.appendChild(hongTotal);
  bachRow.appendChild(bachTotal);

  board.appendChild(midRow);
  board.appendChild(hongRow);
  board.appendChild(bachRow);
  if (root && root.appendChild) root.appendChild(board);

  const api = {
    element: board,
    update(state) {
      const s = state || {};
      const end = Math.max(1, Math.min(ends, Math.round(s.end || 1)));
      const final = isFinal(s);
      endLabel.textContent = final ? 'FINAL' : `END ${end}`;
      const hammer = hammerTeam(s, end, final);
      const scores = Array.isArray(s.endScores) ? s.endScores : [];
      let sumHong = 0;
      let sumBach = 0;
      for (let i = 0; i < ends; i++) {
        const row = scores[i];
        const played = !!row;
        const hongPts = played ? (row.hong || 0) : null;
        const bachPts = played ? (row.bach || 0) : null;
        paintCard(hongCards[i], hongPts);
        paintCard(bachCards[i], bachPts);
        endNums[i].className = i + 1 === end && !final ? 'end-number now' : 'end-number';
        if (played) {
          sumHong += row.hong || 0;
          sumBach += row.bach || 0;
        }
      }
      const totals = s.totals || { hong: sumHong, bach: sumBach };
      hongTotal.textContent = String(totals.hong || 0);
      bachTotal.textContent = String(totals.bach || 0);
      markHammer(hongRow, hammer === 'hong');
      markHammer(bachRow, hammer === 'bach');
      hammerWord.textContent = hammerLine(hammer, s, final);
      const last = !final && s.lastStone === true;
      lastBadge.hidden = !last;
      board.dataset.end = final ? 'FINAL' : String(end);
      board.dataset.hammer = hammer;
      board.dataset.score = `${hongTotal.textContent}-${bachTotal.textContent}`;
      board.dataset.final = final ? '1' : '0';
      return api;
    },
  };
  api.update({});
  return api;
}

const FONT = '"Segoe UI","Segoe UI Variable",Candara,"Trebuchet MS",sans-serif';

const CSS = [
  '#club-scoreboard > #club-scoreboard{box-sizing:border-box;position:relative;width:700px;height:84px;display:flex;flex-direction:column;',
  'background:#6E120E;color:#FFF8EC;border:2px solid #F2D16B;border-radius:4px;',
  `font-family:${FONT};letter-spacing:0;overflow:hidden;}`,
  '#club-scoreboard > #club-scoreboard .team-row,#club-scoreboard > #club-scoreboard .end-row{display:grid;',
  'grid-template-columns:188px repeat(8,minmax(0,1fr)) 68px;align-items:center;min-height:0;}',
  '#club-scoreboard > #club-scoreboard .end-row{height:30px;background:#4E0C0A;color:#F2D16B;}',
  '#club-scoreboard > #club-scoreboard .team-row{flex:1 1 26px;background:#7A1814;}',
  '#club-scoreboard > #club-scoreboard .team-row.bach{background:#641410;}',
  '#club-scoreboard > #club-scoreboard .team-id{display:flex;align-items:center;gap:6px;padding-left:8px;min-width:0;}',
  '#club-scoreboard > #club-scoreboard .chip{width:14px;height:14px;flex:0 0 14px;border-radius:2px;}',
  '#club-scoreboard > #club-scoreboard .chip.hong{background:#E10600;}',
  '#club-scoreboard > #club-scoreboard .chip.bach{background:#1FA88B;}',
  '#club-scoreboard > #club-scoreboard .team-label{font-size:16px;font-weight:800;line-height:22px;letter-spacing:0;}',
  '#club-scoreboard > #club-scoreboard .team-label.hong{color:#FFB4BC;}',
  '#club-scoreboard > #club-scoreboard .team-label.bach{color:#8EFBDE;}',
  '#club-scoreboard > #club-scoreboard .header-meta{display:flex;flex-direction:column;justify-content:center;padding-left:8px;min-width:0;}',
  '#club-scoreboard > #club-scoreboard .end-label{font-size:16px;line-height:16px;font-weight:800;color:#FFE28A;letter-spacing:0;}',
  '#club-scoreboard > #club-scoreboard .hammer-word{font-size:12px;line-height:13px;font-weight:800;color:#FFF8EC;letter-spacing:0;white-space:nowrap;}',
  '#club-scoreboard > #club-scoreboard .last-stone{display:inline-block;margin-top:1px;font-size:10px;line-height:12px;font-weight:800;',
  'color:#2B1B12;background:#F2D16B;padding:0 3px;letter-spacing:0;width:max-content;}',
  '#club-scoreboard > #club-scoreboard .last-stone[hidden]{display:none;}',
  '#club-scoreboard > #club-scoreboard .end-number{text-align:center;font-size:13px;font-weight:800;letter-spacing:0;color:#F2D16B;}',
  '#club-scoreboard > #club-scoreboard .end-number.now{color:#FFF8EC;background:#9A221C;}',
  '#club-scoreboard > #club-scoreboard .point-card{justify-self:stretch;align-self:stretch;margin:2px;display:flex;align-items:center;justify-content:center;',
  'font-weight:800;font-size:22px;line-height:22px;color:#2B1B12;background:#FFF8EC;border-radius:2px;letter-spacing:0;}',
  '#club-scoreboard > #club-scoreboard .point-card.open{color:#8A7060;background:#F4E6D4;}',
  '#club-scoreboard > #club-scoreboard .total{text-align:center;font-size:28px;line-height:26px;font-weight:800;color:#2B1B12;background:#FFE28A;margin:2px;border-radius:2px;letter-spacing:0;}',
  '#club-scoreboard > #club-scoreboard .total-head{text-align:center;font-size:12px;font-weight:800;color:#FFE28A;letter-spacing:0;}',
  '#club-scoreboard > #club-scoreboard .hammer-icon{width:14px;height:14px;flex:0 0 14px;background:',
  'linear-gradient(#F2D16B,#F2D16B) 0 1px/14px 4px no-repeat,',
  'linear-gradient(#FFF8EC,#FFF8EC) 5px 5px/4px 8px no-repeat;}',
  '#club-scoreboard > #club-scoreboard .hammer-icon[hidden]{display:none;}',
].join('');

function ensureStyle() {
  if (typeof document === 'undefined' || !document.getElementById || !document.createElement) return;
  if (document.getElementById('club-scoreboard-style')) return;
  const style = document.createElement('style');
  style.id = 'club-scoreboard-style';
  style.textContent = CSS;
  const parent = document.head || document.body || document.documentElement;
  if (parent && parent.appendChild) parent.appendChild(style);
}

function teamName(text, team) {
  const wrap = cell('div', 'team-id');
  const chip = cell('span', `chip ${team}`);
  chip.dataset.chip = team;
  const label = cell('span', `team-label ${team}`, text);
  const icon = cell('span', 'hammer-icon');
  icon.dataset.hammerFor = team;
  icon.hidden = true;
  icon.setAttribute('aria-hidden', 'true');
  wrap.appendChild(chip);
  wrap.appendChild(label);
  wrap.appendChild(icon);
  return wrap;
}

function cell(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function isFinal(state) {
  return state.shotName === 'cup' || state.matchFinal === true || state.phase === 'over';
}

function hammerTeam(state, end, final) {
  const scores = Array.isArray(state.endScores) ? state.endScores : [];
  if (final) {
    const row = scores[7] || scores[end - 1];
    if (row && (row.hammer === 'hong' || row.hammer === 'bach')) return row.hammer;
  }
  if (state.hammer === 'hong' || state.hammer === 'bach') return state.hammer;
  return 'bach';
}

function hammerLine(hammer, state, final) {
  const name = hammer === 'hong' ? 'Hồng' : 'Bạch';
  const pct = stealPercent(state);
  if (!final && pct != null) return `HAMMER: ${name} · steal ${pct}%`;
  return `HAMMER: ${name}`;
}

/** A live 0–100 steal chance. Point values ("1.7", "+0.1 pts") are not a percent. */
function stealPercent(state) {
  const raw = Number(state.stealPct);
  if (!Number.isFinite(raw) || raw < 0 || raw > 100) return null;
  return Math.round(raw);
}

function markHammer(row, on) {
  const icon = row && row.children && row.children[0]
    && row.children[0].children
    ? findIcon(row.children[0])
    : null;
  if (icon) icon.hidden = !on;
}

function findIcon(node) {
  const kids = node.children || [];
  for (let i = 0; i < kids.length; i++) {
    if (kids[i].className === 'hammer-icon') return kids[i];
  }
  return null;
}

function paintCard(node, points) {
  if (points == null) {
    node.textContent = '-';
    node.className = 'point-card open';
    return;
  }
  node.textContent = String(points);
  node.className = 'point-card';
}
