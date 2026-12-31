/** Clean 3D HUD overlay: lacquer scoreboard bar, cover story banner, right call card with plan win % and rival read, swept-path legend and one-row hint bar, reporting its opaque UI rects and honest ice fraction. */

export { drawHud3D, coveredArea };

export const HUD_LAYOUT = Object.freeze({
  frame: Object.freeze({ w: 1280, h: 800 }),
  grid: 8,
  topBar: Object.freeze({ x: 0, y: 0, w: 1280, h: 52 }),
  banner: Object.freeze({ y: 60, h: 40, minW: 440, maxW: 640 }),
  pip: Object.freeze({ x: 960, y: 64, w: 300, h: 200 }),
  callCard: Object.freeze({ x: 1030, w: 238, alpha: 0.82, yNoPip: 64, yWithPip: 276 }),
  legend: Object.freeze({ x: 12, w: 308, wInlays: 380, h: 40, hInlays: 64, bottomGap: 8 }),
  hintBar: Object.freeze({ x: 0, y: 756, w: 1280, h: 44 }),
  colors: Object.freeze({
    lacquer: '#7A1712',
    lacquerDark: '#3A100C',
    gold: '#C9A227',
    goldBright: '#F2D16B',
    ivory: '#FFF8EC',
    hong: '#FF6B5E',
    bach: '#3ED6B5',
  }),
  fonts: Object.freeze({ label: 20, title: 19, winPct: 24, top: 22, topSmall: 20 }),
});

const SANS = 'system-ui, Arial, Helvetica, sans-serif';
const PLAN_NAMES = {
  come: 'COME-AROUND', 'come-around': 'COME-AROUND', draw: 'DRAW',
  freeze: 'FREEZE', takeout: 'TAKEOUT', guard: 'GUARD',
  hitroll: 'HIT & ROLL', double: 'DOUBLE', raise: 'RAISE',
};
const HALL_IDS = {
  'đà lạt': 'da-lat', 'da lat': 'da-lat', 'hà nội': 'ha-noi', 'ha noi': 'ha-noi',
  'huế': 'hue', hue: 'hue', 'hội an': 'hoi-an', 'cửu long': 'cuu-long',
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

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

function setFont(g, size, weight = 700) {
  g.font = `${weight} ${size}px ${SANS}`;
}

/** Truncate with an ellipsis at the current font; never shrink below the readable size. */
function fit(g, text, maxW) {
  const s = String(text == null ? '' : text);
  if (!g || g.measureText(s).width <= maxW) return s;
  let out = s;
  while (out.length > 1 && g.measureText(`${out}…`).width > maxW) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

function text(g, s, x, y, size, color, align = 'left', weight = 700, maxW = Infinity) {
  setFont(g, size, weight);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(maxW === Infinity ? String(s) : fit(g, s, maxW), x, y);
}

/** Per-end rows as [{hong, bach}] from endScores or scoreByEnd in any of their shapes. */
function endRows(state) {
  const raw = state.endScores || state.scoreByEnd;
  if (!raw) return null;
  let rows = null;
  if (Array.isArray(raw)) {
    rows = raw.map((r) => {
      if (!r) return null;
      if (Array.isArray(r)) return { hong: num(r[0], 0), bach: num(r[1], 0) };
      return { hong: num(r.hong, 0), bach: num(r.bach, 0) };
    });
  } else if (Array.isArray(raw.hong) || Array.isArray(raw.bach)) {
    const n = Math.max((raw.hong || []).length, (raw.bach || []).length);
    rows = Array.from({ length: n }, (_, i) => ({
      hong: num((raw.hong || [])[i], 0),
      bach: num((raw.bach || [])[i], 0),
    }));
  }
  return rows && rows.some(Boolean) ? rows : null;
}

function totalsOf(state, rows) {
  const t = state.totals || state.score || {};
  if (typeof t.hong === 'number' || typeof t.bach === 'number') {
    return { hong: num(t.hong, 0), bach: num(t.bach, 0) };
  }
  if (rows) {
    return rows.reduce(
      (acc, r) => (r ? { hong: acc.hong + r.hong, bach: acc.bach + r.bach } : acc),
      { hong: 0, bach: 0 },
    );
  }
  return { hong: num(state.hongScore, 0), bach: num(state.bachScore, 0) };
}

function clockText(state, opts) {
  const raw = state.shotClock != null ? state.shotClock : opts.shotClock;
  if (typeof raw === 'string' && raw) return raw;
  const secs = Math.max(0, Math.round(num(raw, 73)));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

function hallOf(state, opts) {
  const panel = state.panelProgress || {};
  const hallObj = state.hall && typeof state.hall === 'object' ? state.hall : null;
  const name = opts.hallName || state.hallName || panel.hall
    || (hallObj && hallObj.name) || (typeof state.hall === 'string' ? state.hall : null) || '';
  let id = opts.hallId || state.hallId || panel.hallId || (hallObj && hallObj.id) || null;
  if (!id && name) {
    const key = String(name).toLowerCase()
      .replace(/ ice hall| pine sheet| red pavilion| imperial rink/g, '').trim();
    id = HALL_IDS[key] || null;
  }
  return { name: String(name || ''), id };
}

function plansOf(state, winPct) {
  const fallback = [
    { id: 'come', name: 'COME-AROUND', win: winPct, summary: 'curl behind cover · shot rock' },
    { id: 'takeout', name: 'TAKEOUT', win: clamp(winPct - 9, 1, 99), summary: 'remove the shot rock · open house' },
    { id: 'freeze', name: 'FREEZE', win: clamp(winPct - 17, 1, 99), summary: 'sit on the shot rock · steal stays' },
  ];
  const supplied = Array.isArray(state.planOutcomes) ? state.planOutcomes : [];
  const plans = supplied.slice(0, 3).map((p) => {
    const id = p.id || p.callId || '';
    const win = p.winPct != null ? p.winPct : p.win != null ? p.win : winPct;
    let summary = p.summary || p.detail || p.line || '';
    if (!summary && p.stopCm != null) {
      summary = id === 'takeout'
        ? `removes ${p.removes == null ? 1 : p.removes} · ${p.stopCm} cm from tee`
        : `${p.stopCm} cm from tee · lying ${p.lying == null ? 0 : p.lying}`;
    }
    return {
      id,
      name: PLAN_NAMES[id] || String(p.name || id || 'CALL').toUpperCase(),
      win: clamp(Math.round(num(win, winPct)), 0, 100),
      summary: summary || (fallback.find((f) => f.id === id) || {}).summary || '',
      selected: !!p.selected || id === state.callId || id === state.selectedPlanId,
    };
  });
  for (const f of fallback) {
    if (plans.length >= 3) break;
    if (!plans.some((p) => p.id === f.id || p.name === f.name)) plans.push({ ...f, selected: false });
  }
  if (!plans.some((p) => p.selected) && plans[0]) plans[0].selected = true;
  return plans;
}

function rivalLineOf(state) {
  if (typeof state.readText === 'string' && state.readText) return state.readText;
  const r = state.rivalRead;
  if (typeof r === 'string' && r) return r;
  if (r && typeof r === 'object') {
    if (r.text || r.line) return r.text || r.line;
    if (r.pct != null || r.dominantTurn || r.turn || r.counterPlan) {
      const pct = Math.round(num(r.pct, 72));
      const turn = r.dominantTurn || r.turn || 'out-turn';
      return `${pct}% ${turn} · ${r.counterPlan || 'guards right lane'}`;
    }
  }
  return '72% out-turn · guards right lane';
}

/** Win % by end E1..E8: supplied series wins; otherwise priced from the running score diff. */
function winSeriesOf(state, rows, winPct) {
  const supplied = state.winByEnd || state.winHistory || state.winPctByEnd;
  if (Array.isArray(supplied) && supplied.length) {
    const values = supplied.slice(0, 8).map((v) => clamp(Math.round(num(
      v && typeof v === 'object' ? (v.winPct != null ? v.winPct : v.win) : v, winPct,
    )), 0, 100));
    while (values.length < 8) values.push(winPct);
    values[7] = winPct;
    return values;
  }
  const currentEnd = clamp(Math.round(num(state.end, (rows ? rows.length : 0) + 1)), 1, 8);
  const values = [];
  let diff = 0;
  for (let end = 1; end <= 8; end++) {
    if (end >= currentEnd || !rows || !rows[end - 1]) {
      values.push(winPct);
    } else {
      diff += rows[end - 1].hong - rows[end - 1].bach;
      values.push(clamp(Math.round(50 + diff * (4 + end * 0.8)), 15, 85));
    }
  }
  return values;
}

function progressTextOf(state) {
  const p = state.panelProgress;
  if (!p || typeof p !== 'object') return null;
  const parts = [];
  if (p.cup != null) parts.push(`CUP ${p.cup}/${p.cupTotal == null ? 8 : p.cupTotal}`);
  if (p.trials != null) parts.push(`TRIALS ${p.trials}/${p.trialsTotal == null ? 36 : p.trialsTotal}★`);
  // Feats count lives on the cup banner; the call-card progress line
  // keeps CUP + TRIALS so it never truncates at readable size.
  return parts.length ? parts.join(' · ') : null;
}

function featureChipsOf(state, opts) {
  const raw = opts.features || opts.featureChips || state.features || state.featureChips;
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 4)
    .map((f) => String((f && typeof f === 'object' ? f.label || f.name || f.id : f) || '').toUpperCase())
    .filter(Boolean);
}

/** Weighted union area of the UI rects (coordinate compression), so overlaps are never double-counted. */
function coveredArea(rects) {
  const xs = [...new Set(rects.flatMap((r) => [r.x, r.x + r.w]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((r) => [r.y, r.y + r.h]))].sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < ys.length; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      const cy = (ys[j] + ys[j + 1]) / 2;
      let weight = 0;
      for (const r of rects) {
        if (cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h) {
          weight = Math.max(weight, r.opaque);
        }
      }
      area += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]) * weight;
    }
  }
  return area;
}

/**
 * Draw the clean HUD on the 2D overlay canvas `g` (1280x800).
 * opts: { cover|shot, hallName, hallId, pip, pipRect, banner, features, shotClock }
 * Returns { uiRects: [{name,x,y,w,h,opaque}], iceFraction, hallId, winPct },
 * where opaque is the coverage weight (call card 0.82, everything else 1)
 * and iceFraction = 1 - weighted covered area / frame area.
 */
function drawHud3D(g, state = {}, opts = {}) {
  const C = HUD_LAYOUT.colors;
  const rows = endRows(state);
  const totals = totalsOf(state, rows);
  const end = clamp(Math.round(num(state.end, 1)), 1, 99);
  const hall = hallOf(state, opts);
  const suppliedPlans = Array.isArray(state.planOutcomes) ? state.planOutcomes : [];
  const selected = suppliedPlans.find((p) => p.selected || (p.id || p.callId) === state.callId)
    || suppliedPlans[0];
  const winPct = clamp(Math.round(num(
    state.winPct != null ? state.winPct
      : selected ? (selected.winPct != null ? selected.winPct : selected.win) : null,
    50,
  )), 0, 100);
  const plans = plansOf(state, winPct);
  const isCover = opts.cover != null ? !!opts.cover
    : opts.shot === 'cover' || state.shot === 'cover' || state.scene === 'cover';
  const showBanner = isCover && opts.banner !== false;
  const pipRect = opts.pipRect || (opts.pip ? { ...HUD_LAYOUT.pip } : null);
  const chips = featureChipsOf(state, opts);
  const progress = progressTextOf(state);
  const hasInlays = !!(state.inlays && (!Array.isArray(state.inlays) || state.inlays.length));
  const showLegend = opts.legend !== false;
  const showCall = opts.callCard !== false;

  // --- Geometry first, so the returned rects are exactly what is drawn. ---
  const uiRects = [{ name: 'scoreboard', ...HUD_LAYOUT.topBar, opaque: 1 }];

  let bannerRect = null;
  if (showBanner) {
    const label = typeof opts.banner === 'string' ? opts.banner
      : 'LAST STONE · COME-AROUND FOR THE CUP';
    let w = 512;
    if (g) {
      setFont(g, 22, 800);
      w = clamp(Math.ceil((g.measureText(label).width + 56) / 8) * 8,
        HUD_LAYOUT.banner.minW, HUD_LAYOUT.banner.maxW);
    }
    bannerRect = {
      name: 'banner', x: Math.round((1280 - w) / 2), y: HUD_LAYOUT.banner.y,
      w, h: HUD_LAYOUT.banner.h, opaque: 1, label,
    };
    uiRects.push(bannerRect);
  }

  if (pipRect) {
    uiRects.push({
      name: 'house-cam-pip', x: pipRect.x, y: pipRect.y, w: pipRect.w, h: pipRect.h, opaque: 1,
    });
  }

  let callRect = null;
  if (showCall) {
    const h = 12 + 34
      + (chips.length ? 36 : 0)
      + 3 * 52 + 8 + 50 + 8 + 62
      + (progress ? 8 + 26 : 0)
      + 12;
    let y = pipRect
      ? Math.max(HUD_LAYOUT.callCard.yWithPip, pipRect.y + pipRect.h + 12)
      : HUD_LAYOUT.callCard.yNoPip;
    y = Math.min(y, HUD_LAYOUT.hintBar.y - 8 - h);
    callRect = {
      name: 'call-card', x: HUD_LAYOUT.callCard.x, y,
      w: HUD_LAYOUT.callCard.w, h, opaque: HUD_LAYOUT.callCard.alpha,
    };
    uiRects.push(callRect);
  }

  let legendRect = null;
  if (showLegend) {
    const w = hasInlays ? HUD_LAYOUT.legend.wInlays : HUD_LAYOUT.legend.w;
    const h = hasInlays ? HUD_LAYOUT.legend.hInlays : HUD_LAYOUT.legend.h;
    legendRect = {
      name: 'legend', x: HUD_LAYOUT.legend.x,
      y: HUD_LAYOUT.hintBar.y - HUD_LAYOUT.legend.bottomGap - h,
      w, h, opaque: 1,
    };
    uiRects.push(legendRect);
  }

  uiRects.push({ name: 'hint-bar', ...HUD_LAYOUT.hintBar, opaque: 1 });

  const iceFraction = 1 - coveredArea(uiRects) / (HUD_LAYOUT.frame.w * HUD_LAYOUT.frame.h);
  const result = {
    uiRects: uiRects.map(({ name, x, y, w, h, opaque }) => ({ name, x, y, w, h, opaque })),
    iceFraction,
    hallId: hall.id,
    winPct,
  };
  if (!g) return result;

  g.save();
  try {
    // --- Top scoreboard bar ---
    g.fillStyle = C.lacquer;
    g.fillRect(0, 0, 1280, 52);
    g.fillStyle = C.gold;
    g.fillRect(0, 50, 1280, 2);

    text(g, 'SƠN MÀI CURLING', 16, 26, HUD_LAYOUT.fonts.top, C.goldBright, 'left', 800);
    if (hall.name) {
      const label = hall.name.toUpperCase();
      setFont(g, 16, 800);
      const bw = Math.min(300, g.measureText(label).width + 20);
      roundRectPath(g, 16, 31, bw, 18, 9);
      g.fillStyle = 'rgba(201,162,39,0.22)';
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = C.gold;
      g.stroke();
      text(g, label, 26, 45, 16, C.ivory, 'left', 800, bw - 16);
    }

    const lead = totals.hong === totals.bach
      ? `TIED ${totals.hong}–${totals.bach}`
      : totals.hong > totals.bach ? `HỒNG +${totals.hong - totals.bach}` : `BẠCH +${totals.bach - totals.hong}`;
    text(g, `HỒNG HẠC ${totals.hong} — ${totals.bach} BẠCH NGỌC`, 640, 25, 22, C.ivory, 'center', 800);
    const endLabel = `END ${end} · ${lead}`;
    if (rows) {
      setFont(g, 16, 800);
      const labelW = g.measureText(endLabel).width;
      const cellW = 44;
      const startX = 640 - (labelW + 16 + cellW * 8) / 2;
      text(g, endLabel, startX, 46, 16, C.goldBright, 'left', 800);
      for (let i = 0; i < 8; i++) {
        const cx = startX + labelW + 16 + i * cellW + cellW / 2;
        const r = rows[i];
        text(g, r ? `${r.hong}–${r.bach}` : '·', cx, 46, 16,
          i + 1 === end ? C.goldBright : 'rgba(255,248,236,0.75)', 'center', 700);
        if (i + 1 === end) {
          g.fillStyle = C.gold;
          g.fillRect(cx - 14, 48, 28, 2);
        }
      }
    } else {
      text(g, endLabel, 640, 46, 16, C.goldBright, 'center', 800);
    }

    const hammerName = String(state.hammer || 'hong').toLowerCase().startsWith('b') ? 'BẠCH' : 'HỒNG';
    text(g, `HAMMER: ${hammerName}`, 1264, 25, HUD_LAYOUT.fonts.topSmall, C.goldBright, 'right', 800);
    text(g, `SHOT CLOCK ${clockText(state, opts)}`, 1264, 46, 16, C.ivory, 'right', 700);

    // --- Cover story banner ---
    if (bannerRect) {
      roundRectPath(g, bannerRect.x, bannerRect.y, bannerRect.w, bannerRect.h, 8);
      g.fillStyle = C.lacquer;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = C.gold;
      g.stroke();
      text(g, bannerRect.label, 640, bannerRect.y + 28, 22, C.ivory, 'center', 800, bannerRect.w - 32);
    }

    // --- Right call card ---
    if (callRect) {
      const { x, y, w } = callRect;
      const innerX = x + 10;
      const innerW = w - 20;
      roundRectPath(g, x, y, w, callRect.h, 10);
      g.fillStyle = `rgba(58,16,12,${HUD_LAYOUT.callCard.alpha})`;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = C.gold;
      g.stroke();

      let cy = y + 12;
      text(g, 'THE CALL', innerX, cy + 20, HUD_LAYOUT.fonts.title, C.goldBright, 'left', 800);
      text(g, `WIN ${winPct}%`, x + w - 12, cy + 22, HUD_LAYOUT.fonts.winPct, C.ivory, 'right', 800);
      cy += 34;

      if (chips.length) {
        let chipX = innerX;
        for (const chip of chips) {
          setFont(g, 16, 800);
          const chipW = Math.min(g.measureText(chip).width + 16, innerX + innerW - chipX);
          if (chipW < 32) break;
          roundRectPath(g, chipX, cy, chipW, 26, 13);
          g.fillStyle = 'rgba(201,162,39,0.25)';
          g.fill();
          g.lineWidth = 1;
          g.strokeStyle = C.gold;
          g.stroke();
          text(g, chip, chipX + chipW / 2, cy + 19, 16, C.ivory, 'center', 800, chipW - 10);
          chipX += chipW + 6;
          if (chipX >= innerX + innerW) break;
        }
        cy += 36;
      }

      for (const plan of plans) {
        if (plan.selected) {
          roundRectPath(g, x + 6, cy - 2, w - 12, 50, 8);
          g.fillStyle = 'rgba(201,162,39,0.20)';
          g.fill();
          g.fillStyle = C.gold;
          g.fillRect(x + 6, cy - 2, 4, 50);
        }
        text(g, plan.name, innerX + 4, cy + 24, plan.name.length > 9 ? 19 : 20,
          plan.selected ? C.goldBright : C.ivory, 'left', 800, innerW - 70);
        text(g, `${plan.win}%`, x + w - 12, cy + 25, HUD_LAYOUT.fonts.winPct,
          plan.selected ? C.goldBright : C.ivory, 'right', 800);
        if (plan.summary) {
          text(g, plan.summary, innerX + 4, cy + 47, 18,
            'rgba(255,248,236,0.82)', 'left', 600, innerW - 8);
        }
        cy += 52;
      }
      cy += 8;

      const rivalName = String(state.rivalName || 'KHÓI').toUpperCase();
      text(g, `${rivalName} READS YOU`, innerX, cy + 18, 18, C.goldBright, 'left', 800, innerW);
      text(g, rivalLineOf(state), innerX, cy + 42, 18, C.ivory, 'left', 600, innerW);
      cy += 50 + 8;

      text(g, 'WIN % BY END', innerX, cy + 16, 17, C.goldBright, 'left', 800);
      const values = winSeriesOf(state, rows, winPct);
      const plotX = innerX + 4;
      const plotY = cy + 22;
      const plotW = innerW - 8;
      const plotH = 32;
      g.strokeStyle = 'rgba(255,248,236,0.35)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(plotX, plotY + plotH / 2);
      g.lineTo(plotX + plotW, plotY + plotH / 2);
      g.stroke();
      const pts = values.map((v, i) => [
        plotX + (i / 7) * plotW,
        plotY + plotH - (v / 100) * plotH,
      ]);
      g.strokeStyle = C.goldBright;
      g.lineWidth = 3;
      g.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
      g.stroke();
      pts.forEach(([px, py], i) => {
        g.beginPath();
        g.arc(px, py, i === 7 ? 5 : 3, 0, Math.PI * 2);
        g.fillStyle = i === 7 ? C.goldBright : C.ivory;
        g.fill();
      });
      text(g, `${winPct}%`, plotX + plotW, plotY + 2, 17, C.goldBright, 'right', 800);
      cy += 62;

      if (progress) {
        cy += 8;
        text(g, progress, innerX, cy + 18, 17, C.ivory, 'left', 800, innerW);
      }
    }

    // --- Legend chip, bottom-left above the hint bar ---
    if (legendRect) {
      const { x, y, w, h } = legendRect;
      roundRectPath(g, x, y, w, h, 8);
      g.fillStyle = 'rgba(58,16,12,0.94)';
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = C.gold;
      g.stroke();
      const ly = y + 27;
      g.strokeStyle = C.goldBright;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x + 12, ly - 6);
      g.lineTo(x + 46, ly - 6);
      g.stroke();
      text(g, 'SWEPT', x + 54, ly, 20, C.ivory, 'left', 800);
      g.strokeStyle = C.ivory;
      g.lineWidth = 3;
      g.setLineDash([6, 5]);
      g.beginPath();
      g.moveTo(x + 150, ly - 6);
      g.lineTo(x + 184, ly - 6);
      g.stroke();
      g.setLineDash([]);
      text(g, 'UNSWEPT', x + 192, ly, 20, C.ivory, 'left', 800);
      if (hasInlays) {
        text(g, 'XÀ CỪ +GLIDE · VỎ TRỨNG +CURL', x + 12, y + 54, 18, C.goldBright, 'left', 700, w - 24);
      }
    }

    // --- Bottom hint bar: one row ---
    const hy = HUD_LAYOUT.hintBar.y;
    g.fillStyle = C.lacquerDark;
    g.fillRect(0, hy, 1280, 44);
    g.fillStyle = C.gold;
    g.fillRect(0, hy, 1280, 2);
    text(g, 'AIM mouse · THROW hold · CURL A/D · SWEEP Space · RESURFACE R',
      16, hy + 30, 20, C.ivory, 'left', 700, 660);

    const heatRaw = num(state.sweepHeat, 0);
    const heat = clamp(heatRaw > 1 ? heatRaw / 100 : heatRaw, 0, 1);
    text(g, 'SWEEP', 692, hy + 30, 20, C.goldBright, 'left', 800);
    const meterX = 768;
    const meterW = 120;
    roundRectPath(g, meterX, hy + 14, meterW, 16, 8);
    g.fillStyle = 'rgba(255,248,236,0.18)';
    g.fill();
    if (heat > 0) {
      roundRectPath(g, meterX, hy + 14, Math.max(16, meterW * heat), 16, 8);
      g.fillStyle = heat > 0.75 ? C.hong : C.goldBright;
      g.fill();
    }
    text(g, `${Math.round(heat * 100)}%`, meterX + meterW + 10, hy + 30, 20, C.ivory, 'left', 800);

    const resurfaces = num(
      state.resurfacesLeft != null ? state.resurfacesLeft
        : state.resurfaceCount != null ? state.resurfaceCount : state.resurfaces,
      2,
    );
    const pillW = 176;
    roundRectPath(g, 1280 - 16 - pillW, hy + 8, pillW, 28, 8);
    g.fillStyle = resurfaces > 0 ? C.goldBright : 'rgba(255,248,236,0.25)';
    g.fill();
    text(g, `RESURFACE ×${resurfaces}`, 1280 - 16 - pillW / 2, hy + 29, 18,
      resurfaces > 0 ? '#2B1B12' : C.ivory, 'center', 800);
  } finally {
    g.restore();
  }
  return result;
}
