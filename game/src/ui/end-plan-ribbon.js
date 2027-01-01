/** One broadcast strip under the house, same box on shots 1–3. */
export const TACTICAL_RAIL_RECT = Object.freeze({ x: 12, y: 646, w: 1256, h: 82 });

export function createTacticalRail(root) {
  const rail = root && root.nodeType === 1 ? root : document.createElement('div');
  rail.className = 'tactical-rail';
  const rect = TACTICAL_RAIL_RECT;
  rail.style.left = `${rect.x}px`;
  rail.style.top = `${rect.y}px`;
  rail.style.width = `${rect.w}px`;
  rail.style.height = `${rect.h}px`;
  const calls = document.createElement('div');
  calls.className = 'rail-calls';
  const facts = document.createElement('div');
  facts.className = 'rail-facts';
  const tele = document.createElement('div');
  tele.className = 'rail-tele';
  const win = document.createElement('div');
  win.className = 'rail-win';
  const winText = document.createElement('div');
  winText.className = 'rail-win-text';
  const track = document.createElement('div');
  track.className = 'rail-win-track';
  const fill = document.createElement('div');
  fill.className = 'rail-win-fill';
  track.appendChild(fill);
  win.appendChild(winText);
  win.appendChild(track);
  const read = document.createElement('div');
  read.className = 'rail-read';
  facts.appendChild(tele);
  facts.appendChild(win);
  facts.appendChild(read);
  rail.appendChild(calls);
  rail.appendChild(facts);

  const api = {
    element: rail,
    rect,
    text: '',
    update(model) {
      const m = model || {};
      const list = Array.isArray(m.calls) ? m.calls : [];
      calls.textContent = '';
      for (let i = 0; i < list.length; i++) {
        const call = list[i];
        const chip = document.createElement('div');
        chip.className = 'rail-chip' + (call.id === m.selected ? ' is-selected' : '');
        chip.dataset.call = call.id;
        chip.textContent = `${call.label} ${call.pct}%`;
        calls.appendChild(chip);
      }
      const bits = m.bits || {};
      tele.textContent = '';
      const cells = [
        ['speed', bits.speed || ''],
        ['split', bits.hog || ''],
        ['curl', bits.curl || ''],
        ['sweep', bits.delta || ''],
        ['button', bits.button || ''],
      ];
      for (let i = 0; i < cells.length; i++) {
        const cell = document.createElement('div');
        cell.className = 'rail-cell';
        cell.dataset.kind = cells[i][0];
        cell.textContent = cells[i][1];
        tele.appendChild(cell);
      }
      winText.textContent = bits.win || '';
      const pct = Math.max(0, Math.min(100, Math.round(m.winPct || 0)));
      fill.style.width = `${pct}%`;
      read.textContent = m.read || '';
      api.text = m.text || '';
      rail.dataset.text = api.text;
      rail.dataset.win = String(pct);
      return api;
    },
    setHidden(hidden) {
      rail.hidden = !!hidden;
    },
  };
  return api;
}

export function createEndPlanRibbon(root) {
  ensureStyle();
  const ribbon = document.createElement('div');
  ribbon.id = 'end-plan-ribbon';
  if (root && root.appendChild) root.appendChild(ribbon);
  const api = {
    element: ribbon,
    update(plan) {
      const steps = stepsFrom(plan).slice(0, 3);
      ribbon.textContent = steps.length ? `PLAN: ${steps.join(' -> ')}` : 'PLAN:';
      ribbon.dataset.steps = String(steps.length);
      api.steps = steps;
      return steps;
    },
    steps: [],
  };
  return api;
}

const CSS = [
  '#end-plan-ribbon{box-sizing:border-box;display:inline-block;max-width:100%;',
  'background:#6A100E;color:#FFF8EC;border:2px solid #F2D16B;padding:4px 10px;',
  'font-family:"Segoe UI","Segoe UI Variable",Candara,"Trebuchet MS",sans-serif;font-size:16px;font-weight:700;',
  'letter-spacing:0;white-space:nowrap;}',
].join('');

function ensureStyle() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  if (document.getElementById('end-plan-ribbon-style')) return;
  const style = document.createElement('style');
  style.id = 'end-plan-ribbon-style';
  style.textContent = CSS;
  const parent = document.head || document.body || document.documentElement;
  if (parent && parent.appendChild) parent.appendChild(style);
}

function stepsFrom(plan) {
  if (!plan) return [];
  if (Array.isArray(plan)) return plan.map(stepText).filter(Boolean);
  if (Array.isArray(plan.steps)) return plan.steps.map(stepText).filter(Boolean);
  if (typeof plan.text === 'string') {
    const body = plan.text.replace(/^PLAN:\s*/i, '');
    return body.split('->').map((part) => part.trim()).filter(Boolean);
  }
  if (typeof plan === 'string') return stepsFrom({ text: plan });
  return [];
}

function stepText(step) {
  if (typeof step === 'string') return step.trim();
  if (step && typeof step.label === 'string') return step.label.trim();
  if (step && typeof step.kind === 'string') return step.kind.trim();
  return '';
}
