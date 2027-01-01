export function createClubScoreboard(root) {
  ensureStyle();
  const board = document.createElement('div');
  board.id = 'club-scoreboard';
  board.style.height = '88px';
  const ends = 8;

  const hongName = namePlate('HỒNG HẠC', '#FF8A96');
  const bachName = namePlate('BẠCH NGỌC', '#7EEDD4');
  const endLabel = cell('div', 'end-label', 'END 1');
  const lastBadge = cell('div', 'last-stone', 'LAST STONE');
  lastBadge.dataset.badge = 'last-stone';
  lastBadge.hidden = true;
  const midMeta = cell('div', 'mid-meta');
  midMeta.appendChild(endLabel);
  midMeta.appendChild(lastBadge);

  const hongCards = [];
  const bachCards = [];
  const endNums = [];
  const hongRow = cell('div', 'team-row hong');
  const midRow = cell('div', 'end-row');
  const bachRow = cell('div', 'team-row bach');
  hongRow.appendChild(hongName);
  midRow.appendChild(midMeta);
  bachRow.appendChild(bachName);

  for (let i = 0; i < ends; i++) {
    const hongCard = cell('div', 'point-card');
    hongCard.dataset.team = 'hong';
    hongCard.dataset.end = String(i + 1);
    hongCards.push(hongCard);
    hongRow.appendChild(hongCard);

    const num = cell('div', 'end-number', String(i + 1));
    num.dataset.endNumber = String(i + 1);
    endNums.push(num);
    midRow.appendChild(num);

    const bachCard = cell('div', 'point-card');
    bachCard.dataset.team = 'bach';
    bachCard.dataset.end = String(i + 1);
    bachCards.push(bachCard);
    bachRow.appendChild(bachCard);
  }

  const hongTotal = cell('div', 'total', '0');
  const bachTotal = cell('div', 'total', '0');
  const totalGap = cell('div', 'total-gap', '');
  hongRow.appendChild(hongTotal);
  midRow.appendChild(totalGap);
  bachRow.appendChild(bachTotal);

  const hongHammer = hammerSlot('hong');
  const bachHammer = hammerSlot('bach');
  const hammerGap = cell('div', 'hammer-gap');
  hongRow.appendChild(hongHammer.wrap);
  midRow.appendChild(hammerGap);
  bachRow.appendChild(bachHammer.wrap);

  board.appendChild(hongRow);
  board.appendChild(midRow);
  board.appendChild(bachRow);
  if (root && root.appendChild) root.appendChild(board);

  const api = {
    element: board,
    update(state) {
      const s = state || {};
      const end = Math.max(1, Math.min(ends, Math.round(s.end || 1)));
      endLabel.textContent = `END ${end}`;
      const scores = Array.isArray(s.endScores) ? s.endScores : [];
      let sumHong = 0;
      let sumBach = 0;
      for (let i = 0; i < ends; i++) {
        const row = scores[i];
        const hongPts = row && row.hong > 0 ? row.hong : 0;
        const bachPts = row && row.bach > 0 ? row.bach : 0;
        paintCard(hongCards[i], hongPts);
        paintCard(bachCards[i], bachPts);
        if (row) {
          sumHong += row.hong || 0;
          sumBach += row.bach || 0;
        }
      }
      const totals = s.totals || { hong: sumHong, bach: sumBach };
      hongTotal.textContent = String(totals.hong || 0);
      bachTotal.textContent = String(totals.bach || 0);
      const hammer = s.hammer === 'hong' ? 'hong' : 'bach';
      const evText = formatEv(readEv(s));
      showHammer(hongHammer, hammer === 'hong', evText);
      showHammer(bachHammer, hammer === 'bach', evText);
      const last = s.lastStone === true || (s.end || 1) >= ends;
      lastBadge.hidden = !last;
      board.dataset.end = String(end);
      board.dataset.hammer = hammer;
      board.dataset.score = `${hongTotal.textContent}-${bachTotal.textContent}`;
      return api;
    },
  };
  api.update({});
  return api;
}


const FONT = '"Segoe UI","Segoe UI Variable",Candara,"Trebuchet MS",sans-serif';
const COLS = '168px repeat(8,minmax(0,1fr)) 72px 280px';

const CSS = [
  '#club-scoreboard{box-sizing:border-box;position:relative;height:88px;width:100%;display:flex;flex-direction:column;',
  'background:linear-gradient(#9A221C,#6A100E);color:#F4E9D8;border-bottom:3px solid #F2D16B;',
  `font-family:${FONT};letter-spacing:0;overflow:hidden;}`,
  '#club-scoreboard .team-row,#club-scoreboard .end-row{display:grid;',
  `grid-template-columns:${COLS};align-items:center;min-height:0;overflow:hidden;}`,
  '#club-scoreboard .team-row{flex:1 1 30px;}',
  '#club-scoreboard .end-row{height:28px;background:#7A120E;color:#F2D16B;',
  'border-top:2px solid #F2D16B;border-bottom:2px solid #F2D16B;}',
  '#club-scoreboard .team-name{display:block;width:158px;height:28px;margin-left:6px;}',
  '#club-scoreboard .end-number{text-align:center;font-size:16px;font-weight:700;letter-spacing:0;}',
  '#club-scoreboard .point-card{justify-self:center;align-self:center;width:26px;height:24px;line-height:24px;text-align:center;',
  'font-weight:700;font-size:16px;color:transparent;letter-spacing:0;}',
  '#club-scoreboard .point-card.on{background:#FFF8EC;color:#2B1B12;border:1px solid #C9A227;box-shadow:0 1px 0 #F2D16B;}',
  '#club-scoreboard .total{text-align:center;font-size:40px;line-height:30px;font-weight:800;color:#FFF8EC;letter-spacing:0;}',
  '#club-scoreboard .mid-meta{padding-left:8px;display:flex;gap:6px;align-items:center;}',
  '#club-scoreboard .end-label{font-size:16px;line-height:22px;font-weight:800;color:#F2D16B;letter-spacing:0;}',
  '#club-scoreboard .last-stone{font-size:10px;font-weight:800;color:#2B1B12;background:#F2D16B;padding:1px 4px;letter-spacing:0;}',
  '#club-scoreboard .hammer-slot{display:flex;align-items:center;gap:4px;padding-right:6px;white-space:nowrap;}',
  '#club-scoreboard .hammer-slot[hidden]{display:none;}',
  '#club-scoreboard .hammer-icon{width:16px;height:16px;flex:0 0 16px;background:',
  'linear-gradient(#F2D16B,#F2D16B) 0 2px/16px 5px no-repeat,',
  'linear-gradient(#FFF8EC,#FFF8EC) 6px 7px/4px 9px no-repeat;}',
  '#club-scoreboard .hammer-word{font-size:18px;line-height:26px;font-weight:800;letter-spacing:0;color:#F2D16B;}',
  '#club-scoreboard .ev-slot{font-size:15px;font-weight:800;color:#FFF8EC;letter-spacing:0;}',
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

function namePlate(text, color) {
  const canvas = document.createElement('canvas');
  canvas.className = 'team-name';
  canvas.width = 360;
  canvas.height = 64;
  canvas.dataset.fullName = text;
  canvas.setAttribute('aria-label', text);
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `700 40px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, 0, 32);
  }
  return canvas;
}

function cell(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function hammerSlot(team) {
  const wrap = cell('div', 'hammer-slot');
  wrap.dataset.hammerFor = team;
  const icon = cell('span', 'hammer-icon');
  icon.setAttribute('aria-hidden', 'true');
  const word = cell('span', 'hammer-word', 'HAMMER');
  const ev = cell('span', 'ev-slot');
  ev.dataset.slot = 'hammer-ev';
  wrap.appendChild(icon);
  wrap.appendChild(word);
  wrap.appendChild(ev);
  return { wrap, ev };
}

function showHammer(slot, on, evText) {
  slot.wrap.hidden = !on;
  slot.ev.textContent = on ? evText : '';
}

function paintCard(node, points) {
  if (points > 0) {
    node.textContent = String(points);
    node.className = 'point-card on';
  } else {
    node.textContent = '';
    node.className = 'point-card';
  }
}

function readEv(state) {
  if (Number.isFinite(state.hammerExpected)) return state.hammerExpected;
  if (Number.isFinite(state.expectedPoints)) return state.expectedPoints;
  if (Number.isFinite(state.hammerEv)) return state.hammerEv;
  return null;
}

function formatEv(value) {
  if (!Number.isFinite(value)) return '';
  const rounded = Math.round(value * 10) / 10;
  if (rounded < 0) return `· steal risk ${Math.abs(rounded).toFixed(1)}`;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(1)} pts`;
}
