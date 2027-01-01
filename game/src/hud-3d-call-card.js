/** Call card: the three simulated plans (name, win %, real detail
 * and forecast lines), the rival read and the win-%-by-end graph. */
import { simulatePlanOutcomes } from './landing-forecast-monte-carlo.js';
import {
  HUD_LAYOUT, clamp, num, roundRectPath, setFont, text, fitSize,
} from './hud-3d-scoreboard.js';

const PLAN_NAMES = {
  come: 'COME-AROUND', 'come-around': 'COME-AROUND', draw: 'DRAW',
  freeze: 'FREEZE', takeout: 'TAKEOUT', guard: 'GUARD',
  hitroll: 'HIT & ROLL', double: 'DOUBLE', raise: 'RAISE',
};
export function wrapLines(g, s, size, weight, maxW, maxLines = 2) {
  const words = String(s == null ? '' : s).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  setFont(g, size, weight);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (line && g.measureText(trial).width > maxW && lines.length < maxLines - 1) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function planDetailOf(plan, id) {
  let detail = plan.summary || plan.detail || plan.line || '';
  if (!detail && plan.stopCm != null) {
    detail = id === 'takeout' || id === 'double'
      ? plan.removes > 0
        ? `removes ${plan.removes} Bạch · ${plan.stopCm} cm`
        : `no removal · ${plan.stopCm} cm`
      : plan.lying > 0
        ? `${plan.stopCm} cm · lying ${plan.lying}`
        : `${plan.stopCm} cm · steal ${plan.stealPct == null ? 0 : plan.stealPct}%`;
  }
  if (!detail && plan.biteCm != null) {
    detail = `bite ${plan.biteCm} cm · steal ${plan.stealPct == null ? 0 : plan.stealPct}%`;
  }
  if (!detail && plan.removes != null) {
    detail = `removes ${plan.removes} Bạch · shot rock`;
  }
  return detail.replace(/ cm from tee/g, ' cm');
}

/** Forecast line under the detail: "90% IN HOUSE · 73% SHOT ROCK". */
function planForecastOf(plan) {
  const fc = plan.forecast && typeof plan.forecast === 'object' ? plan.forecast : null;
  const pct = (v) => (v == null ? null : Math.round(v <= 1 ? v * 100 : v));
  const inHouse = pct(plan.inHousePct != null ? plan.inHousePct
    : fc && fc.inHousePct != null ? fc.inHousePct : null);
  const shotRock = pct(plan.shotRockPct != null ? plan.shotRockPct
    : fc && fc.shotRockPct != null ? fc.shotRockPct : null);
  if (inHouse == null) return '';
  return shotRock == null
    ? `${inHouse}% IN HOUSE`
    : `${inHouse}% IN HOUSE · ${shotRock}% SHOT ROCK`;
}

export function plansOf(state, winPct, shot) {
  const fallback = [
    { id: 'come', name: 'COME-AROUND', win: winPct, summary: 'curl behind cover' },
    { id: 'takeout', name: 'TAKEOUT', win: clamp(winPct - 9, 1, 99), summary: 'remove the shot rock' },
    { id: 'freeze', name: 'FREEZE', win: clamp(winPct - 17, 1, 99), summary: 'sit on the shot rock' },
  ];
  let supplied = Array.isArray(state.planOutcomes) ? state.planOutcomes : [];
  let simulated = false;
  // FIX4 item 1: the replay state carries no planOutcomes, so price
  // the three calls on the real house with the same simulation the
  // cover cards use (cached in the forecast module; replay is frozen,
  // so this never runs per frame on a moving stone). The strip then
  // shows real detail/forecast lines on replay too, not filler.
  if (!supplied.length && (shot === 'replay' || state.phase === 'replay')
    && Array.isArray(state.stones) && state.stones.length) {
    try {
      supplied = simulatePlanOutcomes(state);
      simulated = supplied.length > 0;
    } catch (err) {
      supplied = [];
    }
  }
  const plans = supplied.slice(0, 3).map((plan) => {
    const id = plan.id || plan.callId || '';
    const win = plan.winPct != null ? plan.winPct : plan.win != null ? plan.win : winPct;
    return {
      id,
      name: PLAN_NAMES[id] || String(plan.name || id || 'CALL').toUpperCase(),
      win: clamp(Math.round(num(win, winPct)), 0, 100),
      summary: planDetailOf(plan, id)
        || (fallback.find((f) => f.id === id) || {}).summary || '',
      forecast: planForecastOf(plan),
      stopCm: plan.stopCm == null ? null : plan.stopCm,
      stopX: Number.isFinite(plan.stopX) ? plan.stopX : null,
      stopY: Number.isFinite(plan.stopY) ? plan.stopY : null,
      aimY: Number.isFinite(plan.aimY) ? plan.aimY : null,
      spin: Number.isFinite(plan.spin) ? plan.spin : null,
      selected: !!plan.selected || id === state.callId || id === state.selectedPlanId,
    };
  });
  for (const f of fallback) {
    if (plans.length >= 3) break;
    if (!plans.some((plan) => plan.id === f.id || plan.name === f.name)) {
      plans.push({ ...f, forecast: '', selected: false });
    }
  }
  if (!plans.some((plan) => plan.selected) && plans[0]) plans[0].selected = true;
  plans.simulated = simulated;
  return plans;
}

/**
 * FIX4 item 1 aim detail pill: the selected call's real detail line
 * under the "% IN HOUSE" forecast tag. drawHud3D draws it under
 * opts.forecastTagRect (default: the staged tag geometry); exported
 * so the staging/forecast owner can call it with the tag's real rect
 * if the tag moves beside the oval. `record` optionally receives the
 * drawn-text entry in the HUD text() shape.
 */
export function drawAimCallDetail(g, detail, tagRect, record) {
  if (!g || !detail || !tagRect) return null;
  // Pill hugs the measured detail text (centred under the tag) so it
  // never reaches the far house / counting stones on the aim shot.
  setFont(g, 15, 700);
  const w = Math.min(tagRect.w + 24, Math.ceil(g.measureText(detail).width) + 36);
  const rect = {
    name: 'aim-call-detail',
    x: Math.round(tagRect.x + tagRect.w / 2 - w / 2),
    y: Math.round(tagRect.y + tagRect.h + 4),
    w, h: 28, opaque: 0.94, label: detail,
  };
  roundRectPath(g, rect.x, rect.y, rect.w, rect.h, 8);
  g.fillStyle = 'rgba(58,16,12,0.94)';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = HUD_LAYOUT.colors.gold;
  g.stroke();
  const cx = rect.x + rect.w / 2;
  const baseline = rect.y + 19;
  if (record) {
    text(g, detail, cx, baseline, 15, HUD_LAYOUT.colors.ivory, 'center', 700, rect.w - 16);
  } else {
    setFont(g, fitSize(g, detail, 15, 700, rect.w - 16), 700);
    g.fillStyle = HUD_LAYOUT.colors.ivory;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(detail, cx, baseline);
  }
  return rect;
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


export function drawCallStrip(h) {
  const { g, state, C, callRect, plans, winPct, rows } = h;
  // --- Horizontal call strip: three plans, KHÓI read, win graph ---
  if (callRect) {
    const { x, y, w, h } = callRect;
    roundRectPath(g, x, y, w, h, 10);
    g.fillStyle = `rgba(58,16,12,${HUD_LAYOUT.callCard.alpha})`;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = C.gold;
    g.stroke();

    // FIX4 item 1: plan name + big %, then the real detail line
    // (15 px, never truncated) and the forecast line under it.
    const planW = 240;
    plans.forEach((plan, i) => {
      const px = x + 8 + i * (planW + 8);
      if (plan.selected) {
        roundRectPath(g, px, y + 5, planW, h - 10, 8);
        g.fillStyle = 'rgba(201,162,39,0.22)';
        g.fill();
        g.fillStyle = C.goldBright;
        g.fillRect(px, y + 5, 5, h - 10);
      }
      text(g, plan.name, px + 14, y + 27, 20,
        plan.selected ? C.goldBright : C.ivory, 'left', 800, planW - 100);
      text(g, `${plan.win}%`, px + planW - 10, y + 30, 30,
        plan.selected ? C.goldBright : C.ivory, 'right', 800);
      if (plan.summary) {
        text(g, plan.summary, px + 14, y + 52, 17,
          plan.selected ? C.ivory : 'rgba(255,248,236,0.88)',
          'left', 700, planW - 24);
      }
      if (plan.forecast) {
        text(g, plan.forecast, px + 14, y + 72, 15,
          C.goldBright, 'left', 700, planW - 24);
      }
    });

    const divider = (dx) => {
      g.strokeStyle = 'rgba(201,162,39,0.55)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(dx, y + 8);
      g.lineTo(dx, y + h - 8);
      g.stroke();
    };
    divider(x + 756);
    divider(x + 1016);

    const rivalName = String(state.rivalName || 'KHÓI').toUpperCase();
    text(g, `${rivalName} READS YOU`, x + 768, y + 24, 19, C.goldBright, 'left', 800, 236);
    wrapLines(g, rivalLineOf(state), 16, 600, 236, 2).forEach((line, li) => {
      text(g, line, x + 768, y + 48 + li * 20, 16, C.ivory, 'left', 600, 236);
    });

    text(g, 'WIN % BY END', x + 1028, y + 24, 18, C.goldBright, 'left', 800, 150);
    text(g, `${winPct}%`, x + w - 12, y + 25, 20, C.goldBright, 'right', 800);
    const values = winSeriesOf(state, rows, winPct);
    const plotX = x + 1032;
    const plotY = y + 34;
    const plotW = 216;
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
  }

}
