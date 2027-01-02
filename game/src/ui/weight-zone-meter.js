export function createWeightZoneMeter(root, physics) {
  ensureStyle();
  const predict = physics && physics.predictShotTrajectory;
  if (typeof predict !== 'function') {
    throw new Error('createWeightZoneMeter: physics.predictShotTrajectory is required');
  }
  const host = document.createElement('div');
  host.id = 'weight-zone-meter';
  const bar = document.createElement('div');
  bar.className = 'zone-bar';
  const marker = document.createElement('div');
  marker.className = 'zone-marker';
  bar.appendChild(marker);
  const label = document.createElement('div');
  label.className = 'zone-label';
  host.appendChild(bar);
  host.appendChild(label);
  if (root && root.appendChild) root.appendChild(host);

  let envKey = '';
  let zones = computeZones(predict, {});
  paintZones(bar, marker, zones);

  const api = {
    element: host,
    zones,
    update(state) {
      const env = envFrom(state);
      const key = `${env.hallId || ''}|${env.end || ''}|${env.stonesThrown || ''}`;
      if (key !== envKey) {
        envKey = key;
        zones = computeZones(predict, env);
        api.zones = zones;
        paintZones(bar, marker, zones);
      }
      const weight = clamp(num(state && state.weight, 0.39), WEIGHT_MIN, WEIGHT_MAX);
      // One release, one rest. The zone name, the marker and the
      // centimetre line all read this sample. A centre-line weight
      // band would park a button draw on the GUARD/DRAW border.
      const stop = sampleRest(predict, weight, {
        ...env,
        aimY: num(state && state.aimY, 0),
        spin: state && state.spin < 0 ? -1 : 1,
        lanes: state && state.lanes,
        seed: state && state.seed,
        iceWear: state && state.iceWear,
      });
      const zone = zoneFromRest(zones, stop);
      const cm = Math.round(Math.hypot(stop.x - SHEET.teeX, stop.y) * 100);
      const text = labelFor(zone, stop, cm);
      const pct = markerFromRest(zones, stop);
      label.textContent = text;
      marker.style.left = `${pct}%`;
      host.dataset.zone = zone.id;
      host.dataset.weight = String(weight);
      host.dataset.stopCm = String(cm);
      host.dataset.markerPct = String(Math.round(pct * 10) / 10);
      api.labelText = text;
      api.stopCm = cm;
      api.weight = weight;
      api.markerPct = pct;
      api.zoneId = zone.id;
      return api;
    },
    labelText: '',
    stopCm: 0,
    weight: 0.39,
  };
  api.update(null);
  return api;
}

const WEIGHT_MIN = 0.06;
const WEIGHT_MAX = 0.98;
const SHEET = {
  hackX: 1.22,
  teeX: 36.02,
  backX: 37.85,
  backBoard: 38.62,
  houseR: 1.829,
};

const CSS = [
  '#weight-zone-meter{box-sizing:border-box;width:460px;background:#2B1B12;color:#FFF8EC;',
  'border:2px solid #F2D16B;padding:6px 8px 7px;',
  'font-family:"Segoe UI","Segoe UI Variable",Candara,"Trebuchet MS",sans-serif;}',
  '#weight-zone-meter .zone-bar{position:relative;display:flex;height:28px;border:1px solid #F2D16B;}',
  '#weight-zone-meter .zone-seg{flex:1;display:flex;align-items:center;justify-content:center;',
  'font-size:11px;font-weight:700;letter-spacing:0.04em;color:#1A120C;}',
  '#weight-zone-meter .zone-marker{position:absolute;top:-9px;width:0;height:0;background:transparent;',
  'border-left:8px solid transparent;border-right:8px solid transparent;border-top:11px solid #FFFFFF;',
  'filter:drop-shadow(0 0 1px #2B1B12);transform:translateX(-8px);}',
  '#weight-zone-meter .zone-label{margin-top:4px;font-size:14px;font-weight:700;letter-spacing:0.01em;}',
].join('');

const ZONE_COLORS = {
  GUARD: '#7EBAFF',
  DRAW: '#FFD15A',
  TAP: '#FF9A3C',
  TAKEOUT: '#FF5A6A',
  PEEL: '#E86AD4',
};

function ensureStyle() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  if (document.getElementById('weight-zone-meter-style')) return;
  const style = document.createElement('style');
  style.id = 'weight-zone-meter-style';
  style.textContent = CSS;
  const parent = document.head || document.body || document.documentElement;
  if (parent && parent.appendChild) parent.appendChild(style);
}

function num(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function envFrom(state) {
  if (!state) return {};
  return {
    hallId: state.hallId || (typeof state.hall === 'string' ? state.hall : null),
    end: state.end,
    stonesThrown: state.stonesThrown,
  };
}

/**
 * Five weights from one centre-line release, spin 0, no sweep:
 * guard ends when the stone reaches the 12-ft (hog-to-house),
 * draw ends at the back line, tap ends at the back board,
 * peel starts at the midpoint of the speed the sim still has
 * when it crosses the back line (lightest through-stone to full gauge).
 */
function computeZones(predict, env) {
  const cache = new Map();
  const rest = (weight) => {
    const key = Math.round(weight * 1e5) / 1e5;
    const hit = cache.get(key);
    if (hit) return hit;
    const sample = sampleRest(predict, weight, env);
    cache.set(key, sample);
    return sample;
  };
  const front = SHEET.teeX - SHEET.houseR;
  const wFront = searchWeight((w) => rest(w).x >= front);
  const wBack = searchWeight((w) => rest(w).x >= SHEET.backX);
  const wBoard = searchWeight((w) => rest(w).x >= SHEET.backBoard);
  const slow = rest(wBoard).speedAtBack;
  const fast = rest(WEIGHT_MAX).speedAtBack;
  const peelSpeed = slow + Math.max(0, fast - slow) * 0.5;
  const wPeel = searchWeight((w) => rest(w).speedAtBack >= peelSpeed);
  const edges = [WEIGHT_MIN, wFront, wBack, wBoard, wPeel, WEIGHT_MAX];
  const specs = [
    ['guard', 'GUARD', front],
    ['draw', 'DRAW', SHEET.backX],
    ['tap', 'TAP', SHEET.backBoard],
    ['takeout', 'TAKEOUT', null],
    ['peel', 'PEEL', null],
  ];
  const zones = [];
  for (let i = 0; i < specs.length; i++) {
    zones.push({
      id: specs[i][0],
      label: specs[i][1],
      lo: edges[i],
      hi: edges[i + 1],
      landmarkX: specs[i][2],
      color: ZONE_COLORS[specs[i][1]],
    });
  }
  zones.peelSpeed = peelSpeed;
  return zones;
}

function searchWeight(pred) {
  let lo = WEIGHT_MIN;
  let hi = WEIGHT_MAX;
  if (!pred(hi)) return hi;
  if (pred(lo)) return lo;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (pred(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

function releaseSpin(env) {
  if (!env || env.spin == null || env.spin === 0) return 0;
  return env.spin < 0 ? -1 : 1;
}

function sampleRest(predict, weight, env) {
  const shot = {
    x: SHEET.hackX,
    y: 0,
    aimY: num(env && env.aimY, 0),
    weight,
    spin: releaseSpin(env),
    sweep: 0,
  };
  if (env && env.hallId != null) shot.hallId = env.hallId;
  if (env && env.end != null) shot.end = env.end;
  if (env && env.stonesThrown != null) shot.stonesThrown = env.stonesThrown;
  if (env && env.seed != null) shot.seed = env.seed;
  if (env && env.lanes) shot.lanes = env.lanes;
  if (env && env.iceWear) shot.iceWear = env.iceWear;
  const pts = predict(shot) || [];
  const last = pts[pts.length - 1] || { x: SHEET.hackX, y: 0, speed: 0 };
  let speedAtBack = 0;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x >= SHEET.backX) {
      speedAtBack = pts[i].speed || 0;
      break;
    }
  }
  return { x: last.x, y: last.y || 0, speed: last.speed || 0, speedAtBack };
}

function zoneById(zones, id) {
  for (let i = 0; i < zones.length; i++) if (zones[i].id === id) return zones[i];
  return zones[zones.length - 1];
}

/** Where this rest sits. Landmarks match the coloured bands. */
function zoneFromRest(zones, stop) {
  const front = SHEET.teeX - SHEET.houseR;
  const through = stop.speedAtBack || 0;
  let id = 'guard';
  if (through >= (zones.peelSpeed || 1) && stop.x >= SHEET.backX) id = 'peel';
  else if (stop.x >= SHEET.backBoard || (through > 0.2 && stop.x >= SHEET.backX)) id = 'takeout';
  else if (stop.x >= SHEET.backX) id = 'tap';
  else if (stop.x >= front) id = 'draw';
  return zoneById(zones, id);
}

function labelFor(zone, stop, cm) {
  if (zone.id === 'takeout' || zone.id === 'peel') {
    const speed = stop.speedAtBack > 0 ? stop.speedAtBack : stop.speed || 0;
    const shown = Math.round(speed * 10) / 10;
    return `${zone.label} · hits shot rock at ${shown.toFixed(1)} m/s`;
  }
  return `${zone.label} · stops ${cm} cm from button`;
}

/**
 * Equal visual bands. The marker crosses the band that this rest
 * landed in, from the near landmark to the far one.
 */
function markerFromRest(zones, stop) {
  const zone = zoneFromRest(zones, stop);
  const index = zones.indexOf(zone);
  const front = SHEET.teeX - SHEET.houseR;
  let within = 0.5;
  if (zone.id === 'guard') {
    within = clamp((stop.x - SHEET.hackX) / Math.max(0.2, front - SHEET.hackX), 0, 1);
  } else if (zone.id === 'draw') {
    within = clamp((stop.x - front) / Math.max(0.2, SHEET.backX - front), 0, 1);
  } else if (zone.id === 'tap') {
    within = clamp((stop.x - SHEET.backX) / Math.max(0.2, SHEET.backBoard - SHEET.backX), 0, 1);
  } else if (zone.id === 'takeout') {
    const peel = Math.max(0.05, zones.peelSpeed || 1);
    within = clamp((stop.speedAtBack || 0) / peel, 0, 1);
  } else {
    within = 0.72;
  }
  return ((index + within) / zones.length) * 100;
}

function paintZones(bar, marker, zones) {
  const kids = Array.from ? Array.from(bar.children) : bar.children;
  for (let i = kids.length - 1; i >= 0; i--) {
    if (kids[i] !== marker && bar.removeChild) bar.removeChild(kids[i]);
  }
  for (let i = 0; i < zones.length; i++) {
    const seg = document.createElement('div');
    seg.className = 'zone-seg';
    seg.textContent = zones[i].label;
    seg.style.background = zones[i].color;
    seg.dataset.zone = zones[i].id;
    seg.dataset.lo = String(zones[i].lo);
    seg.dataset.hi = String(zones[i].hi);
    bar.insertBefore(seg, marker);
  }
}
