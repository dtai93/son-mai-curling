/* FIX6 PART4: brass vernier caliper MEASURE CAM. Arms pivot from the
 * button pin to the inner rim of the measured pair; distances are the
 * real house-cam measure hypot(x-teeX,y)-stoneR,shown to 0.1 cm. */

import { PALETTE,SHEET,TEAMS } from './config.js';
import { BUTTON,measureHouseStones } from './camera/house-cam.js';

/* FIX7 PART3: 190x190, clear of House Cam above and strip below. */
export const MEASURE_CAM_RECT = Object.freeze({ x: 1078,y: 518,w: 190,h: 190 });

const TEAM_COLOUR = { hong: PALETTE.cinnabar,bach: PALETTE.jade };
const BRASS = '#C9973F';
const BRASS_HI = '#F2D16B';

export function caliperMeasure(state) {
  const ranked = measureHouseStones(state && state.stones);
  // Pair: shot rock vs tight opposing stone,else two closest.
  const first = ranked[0];
  const opp = first && ranked.find((e) => e.inHouse && e.team !== first.team);
  const chosen = opp && Math.abs(opp.distM - first.distM) * 100 <= 15
    ? [first,opp] : ranked.slice(0,2);
  const pair = chosen.map((e) => ({
    ...e,
    cmExact: (e.distM - (e.stone.r > 0 ? e.stone.r : SHEET.stoneR)) * 100,
  }));
  const deltaCm = pair.length === 2 ? Math.abs(pair[1].cmExact - pair[0].cmExact) : null;
  return { pair,ranked,deltaCm };
}

/* M key,replay,or tight opposing measure <=15 cm. */
export function shouldShowMeasureCam(state) {
  if (!state) return false;
  if (state.measure || state.phase === 'replay' || state.shotName === 'replay') return true;
  const { ranked } = caliperMeasure(state);
  const first = ranked.find((e) => e.inHouse);
  if (!first) return false;
  const opp = ranked.find((e) => e.inHouse && e.team !== first.team);
  return !!opp && Math.abs(opp.distM - first.distM) * 100 <= 15;
}

function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}

function fitText(g,text,size,maxW){let s=size;g.font=`bold ${s}px system-ui,sans-serif`;while(s>9&&g.measureText(text).width>maxW){s-=0.5;g.font=`bold ${s}px system-ui,sans-serif`;}}

const fmt = (cm) => `${cm.toFixed(1)} cm`;
const teamShort = (t) => (TEAMS[t] ? TEAMS[t].short : String(t || '').toUpperCase());

/* Paint inset; returns {drawn,label,sub,deltaCm}. */
export function drawBrassCaliperMeasureCam(g,state,rect = MEASURE_CAM_RECT) {
  if (!g || !rect) return { drawn: false,label: '',deltaCm: null };
  const { pair,ranked,deltaCm } = caliperMeasure(state);
  const { x,y,w,h } = rect;
  g.save();
  rr(g,x,y,w,h,14);
  g.fillStyle = 'rgba(22,16,14,0.90)';
  g.fill();
  g.strokeStyle = BRASS;
  g.lineWidth = 1.6;
  g.stroke();

  g.textAlign = 'left';
  g.textBaseline = 'middle';
  fitText(g,'MEASURE CAM',15,w - 52);
  g.fillStyle = BRASS_HI;
  g.fillText('MEASURE CAM',x + 12,y + 18);
  g.textAlign = 'right';
  g.font = 'bold 11px system-ui,sans-serif';
  g.fillStyle = 'rgba(244,233,216,0.75)';
  g.fillText('M',x + w - 12,y + 18);

  const cx = x + w / 2;
  const cy = y + 28 + (h - 68) / 2;
  const viewRpx = Math.min(w,h - 68) / 2 - 2;
  const far = pair.length ? pair[pair.length - 1].distM + SHEET.stoneR : SHEET.ring4;
  const viewRm = Math.max(0.55,Math.min(SHEET.houseR + 0.25,far + 0.03));
  const scale = viewRpx / viewRm;
  const px = (sx,sy) => ({ x: cx + (sy - BUTTON.y) * scale,y: cy - (sx - BUTTON.x) * scale });

  g.save();
  g.beginPath();
  g.arc(cx,cy,viewRpx,0,Math.PI * 2);
  g.clip();
  g.fillStyle = PALETTE.ice;
  g.fillRect(cx - viewRpx,cy - viewRpx,viewRpx * 2,viewRpx * 2);
  const rings = [
    [SHEET.houseR,PALETTE.houseBlue],[SHEET.ring8,PALETTE.houseWhite],
    [SHEET.ring4,PALETTE.houseRed],[SHEET.buttonR,PALETTE.houseWhite],
  ];
  for (const [r,colour] of rings) {
    if (r > viewRm + 0.05) continue;
    g.beginPath();
    g.arc(cx,cy,r * scale,0,Math.PI * 2);
    g.fillStyle = colour;
    g.fill();
  }
  for (const e of ranked.slice(2)) {
    if (!e.inHouse) continue;
    const p = px(e.x,e.y);
    g.beginPath();
    g.arc(p.x,p.y,SHEET.stoneR * scale,0,Math.PI * 2);
    g.fillStyle = 'rgba(90,100,112,0.45)';
    g.fill();
  }
  if (pair.length === 2) {
    const a = pair.map((e) => Math.atan2(-(e.x - BUTTON.x),e.y - BUTTON.y));
    g.beginPath();
    g.arc(cx,cy,viewRpx * 0.86,a[0],a[1],false);
    g.strokeStyle = 'rgba(201,151,63,0.55)';
    g.lineWidth = 1.4;
    g.setLineDash([4,3]);
    g.stroke();
    g.setLineDash([]);
  }
  pair.forEach((e,i) => {
    const p = px(e.x,e.y);
    const rPx = (e.stone.r > 0 ? e.stone.r : SHEET.stoneR) * scale;
    g.beginPath();
    g.arc(p.x,p.y,rPx,0,Math.PI * 2);
    g.fillStyle = '#5A646E';
    g.fill();
    g.strokeStyle = BRASS_HI;
    g.lineWidth = 2;
    g.stroke();
    g.beginPath();
    g.arc(p.x,p.y,rPx * 0.58,0,Math.PI * 2);
    g.fillStyle = TEAM_COLOUR[e.team] || '#888';
    g.fill();
    g.font = `bold ${Math.max(10,rPx * 0.62)}px system-ui,sans-serif`;
    g.textAlign = 'center';
    g.fillStyle = '#FFFFFF';
    g.fillText(`#${e.rank}`,p.x,p.y + 0.5);
  });
  for (const e of pair) {
    const rimM = Math.max(0,e.distM - (e.stone.r > 0 ? e.stone.r : SHEET.stoneR));
    const ux = e.distM > 1e-6 ? (e.y - BUTTON.y) / e.distM : 0;
    const uy = e.distM > 1e-6 ? -(e.x - BUTTON.x) / e.distM : -1;
    const tip = { x: cx + ux * rimM * scale,y: cy + uy * rimM * scale };
    const grad = g.createLinearGradient(cx,cy,tip.x,tip.y);
    grad.addColorStop(0,BRASS);
    grad.addColorStop(1,BRASS_HI);
    g.strokeStyle = grad;
    g.lineWidth = 5.5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx,cy);
    g.lineTo(tip.x,tip.y);
    g.stroke();
    g.strokeStyle = 'rgba(60,38,8,0.85)';
    for (let cm = 5; cm < rimM * 100; cm += 5) {
      const t = (cm / 100) * scale;
      const len = cm % 10 === 0 ? 5.5 : 3.5;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx + ux * t - uy * len,cy + uy * t + ux * len);
      g.lineTo(cx + ux * t + uy * len,cy + uy * t - ux * len);
      g.stroke();
    }
    g.strokeStyle = BRASS_HI;
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(tip.x,tip.y,4.2,0,Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.arc(cx,cy,6,0,Math.PI * 2);
  g.fillStyle = BRASS;
  g.fill();
  g.strokeStyle = '#5C3D08';
  g.lineWidth = 1.4;
  g.stroke();
  g.beginPath();
  g.moveTo(cx - 4,cy);
  g.lineTo(cx + 4,cy);
  g.stroke();
  g.restore();

  g.beginPath();
  g.arc(cx,cy,viewRpx,0,Math.PI * 2);
  g.strokeStyle = 'rgba(201,151,63,0.8)';
  g.lineWidth = 1.4;
  g.stroke();

  let label = 'NO MEASURE';
  let sub = 'house empty';
  if (pair.length === 1) {
    label = `#1 ${teamShort(pair[0].team)} ${fmt(pair[0].cmExact)}`;
    sub = `${teamShort(pair[0].team)} LIES 1`;
  } else if (pair.length === 2) {
    label = `#${pair[0].rank} ${teamShort(pair[0].team)} ${fmt(pair[0].cmExact)} · #${pair[1].rank} ${teamShort(pair[1].team)} ${fmt(pair[1].cmExact)}`;
    sub = `Δ ${deltaCm.toFixed(1)} cm · ${teamShort(pair[0].team)} LIES 1`;
  }
  // FIX7 PART3: every text fits with >=10px padding on all sides.
  g.textAlign = 'center';
  fitText(g,label,13.5,w - 20);
  g.fillStyle = PALETTE.ivory;
  g.fillText(label,cx,y + h - 32);
  fitText(g,sub,12.5,w - 20);
  g.fillStyle = BRASS_HI;
  g.fillText(sub,cx,y + h - 16);
  g.restore();
  return { drawn: true,label,sub,deltaCm };
}
