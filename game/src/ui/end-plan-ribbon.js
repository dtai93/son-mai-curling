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
