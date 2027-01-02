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
  const read = document.createElement('div');
  read.className = 'rail-read';
  const content = document.createElement('div');
  content.className = 'rail-content';
  facts.appendChild(read);
  facts.appendChild(content);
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
      read.textContent = m.read || '';
      read.hidden = !read.textContent;
      content.textContent = contentStripFrom(m);
      content.hidden = !content.textContent;
      const visible = [];
      for (let i = 0; i < list.length; i++) {
        visible.push(`${list[i].label} ${list[i].pct}%`);
      }
      if (read.textContent) visible.push(read.textContent);
      if (content.textContent) visible.push(content.textContent);
      api.text = visible.join(' · ');
      rail.dataset.text = api.text;
      return api;
    },
    setHidden(hidden) {
      rail.hidden = !!hidden;
    },
  };
  return api;
}

/** Truthful content summary only (formatContentStrip); never telemetry text. */
function contentStripFrom(model) {
  const bits = model.bits || {};
  const candidates = [
    model.contentStrip, model.content, model.strip, model.summaryStrip,
    bits.contentStrip, bits.content, bits.strip,
  ];
  for (let i = 0; i < candidates.length; i++) {
    if (typeof candidates[i] === 'string' && candidates[i].trim()) {
      return candidates[i].trim();
    }
  }
  const text = typeof model.text === 'string' ? model.text.trim() : '';
  const isContentStrip = /SKIPS|HALLS|PUZZLES/i.test(text);
  const hasTelemetry = /m\/s|curl\s*\d|btn\s*\d|Δ\s*\d|\d+(?:\.\d+)?s\b/i.test(text);
  return isContentStrip && !hasTelemetry ? text : '';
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
