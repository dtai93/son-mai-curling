/** Fails the playthrough when a staged shot breaks the pass-6 layout rules. */

import { SHEET } from '../game/src/config.js';
import { shotPaths, travelReadout, winSeries } from '../game/src/commentary.js';
import { FINAL_HOUSE } from '../game/src/cup.js';
import { analysisLayout } from '../game/src/analysis.js';
import { paintIceLabels } from '../game/src/render-house.js';
import { paintAimLine, paintSkip, paintSweepers, reserveSweepers, sweeperFigureBox, sweeperSpots } from '../game/src/render-players.js';
import { SCENE, paintLaneLabel } from '../game/src/render.js';
import { houseCamera, replayCamera, stripCamera, stripDraw } from '../game/src/render-sheet.js';
import { drawnRadius, flightPolys, paintPathTags, paintPaths, paintReadout, stoneScreenBoxes } from '../game/src/render-stones.js';
import { scoreEnd } from '../game/src/rules.js';
import { buildShotScene } from '../game/src/shots.js';
import { labelWidth } from '../game/src/theme.js';

function stubContext() {
  const store = { font: '700 16px sans-serif' };
  const gradient = { addColorStop() {} };
  return new Proxy(store, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'measureText') return (value) => ({ width: labelWidth(fontSize(target.font), value) });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      return () => {};
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  });
}

function fontSize(font) {
  const match = /([0-9.]+)px/.exec(String(font || ''));
  return match ? Number(match[1]) : 16;
}

function alive(state) {
  return (state.stones || []).filter((stone) => stone.alive);
}

function discs(cam, state, extra) {
  const out = [];
  const list = alive(state);
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    const [x, y] = cam.toScreen(stone.x, stone.y);
    out.push({ id: stone.id, team: stone.team, x, y, r: drawnRadius(cam, stone) });
  }
  if (extra) out.push(extra);
  return out;
}

function pairFail(points, label, fails) {
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const dist = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
      const need = points[i].r + points[j].r + 2;
      if (dist + 0.05 < need) {
        fails.push(`${label} overlap ${points[i].id || i}/${points[j].id || j} ${dist.toFixed(1)}px < ${need.toFixed(1)}px`);
      }
    }
  }
}

function rectHits(a, b) {
  return a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5;
}

function rectHitsDisc(box, disc) {
  const x = Math.max(box.l, Math.min(disc.x, box.r));
  const y = Math.max(box.t, Math.min(disc.y, box.b));
  return (x - disc.x) * (x - disc.x) + (y - disc.y) * (y - disc.y) < (disc.r - 0.4) * (disc.r - 0.4);
}

function sagPx(cam, points) {
  const view = [];
  for (let i = 0; i < points.length; i++) {
    if (points[i].x < cam.xStart - 0.3 || points[i].x > cam.xEnd + 0.3) continue;
    view.push(points[i]);
  }
  if (view.length < 3) return 0;
  const a = cam.toScreen(view[0].x, view[0].y);
  const b = cam.toScreen(view[view.length - 1].x, view[view.length - 1].y);
  let max = 0;
  for (let i = 0; i < view.length; i++) {
    const s = cam.toScreen(view[i].x, view[i].y);
    max = Math.max(max, lineDist(s, a, b));
  }
  return max;
}

function lineDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len;
}

function leavesSheet(x, y) {
  return x >= SHEET.backX + 1.8 - 0.03 || Math.abs(y) >= SHEET.sideLine - 0.03;
}

function thumbPoints(stones, origin, diameter, ppm, r) {
  const cx = origin.x + diameter / 2;
  const cy = origin.y + diameter / 2;
  const out = [];
  const list = stones || [];
  for (let i = 0; i < list.length; i++) {
    const stone = list[i];
    if (stone.alive === false) continue;
    const x = cx + (stone.x - SHEET.teeX) * ppm;
    const y = cy - stone.y * ppm;
    if (x < origin.x - r || x > origin.x + diameter + r || y < origin.y - r || y > origin.y + diameter + r) continue;
    out.push({ id: stone.id, x, y, r });
  }
  return out;
}

function collectLabels(kind, cam, state, iceRect) {
  const ctx = stubContext();
  const boxes = stoneScreenBoxes(cam, state);
  const comment = kind === 'replay' ? SCENE.replayComment : SCENE.comment;
  if (kind !== 'aim') boxes.push({ l: comment.x, t: comment.y, r: comment.x + comment.w, b: comment.y + comment.h });
  const paths = shotPaths(state);
  if (kind === 'aim') paintAimLine(ctx, cam, paths, state, boxes);
  else if (kind !== 'replay') paintPaths(ctx, cam, state, paths, boxes);
  if (kind !== 'aim' && kind !== 'replay') reserveSweepers(cam, state, boxes);
  if (kind !== 'aim' && kind !== 'replay') paintReadout(ctx, cam, state, travelReadout(state), boxes);
  if (kind !== 'aim') paintSweepers(ctx, cam, state, boxes);
  if (kind !== 'aim' && kind !== 'replay') paintPathTags(ctx, cam, state, paths, boxes);
  paintIceLabels(ctx, cam, boxes);
  if (kind !== 'aim' && state.lanes && state.lanes.length) paintLaneLabel(ctx, iceRect, boxes);
  if (kind !== 'aim' && state.lastStone) paintSkip(ctx, cam, state, boxes);
  return boxes;
}

function uniqueBoxes(boxes) {
  const out = [];
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    let same = false;
    for (let j = 0; j < out.length; j++) {
      const prev = out[j];
      if (Math.abs(prev.l - box.l) < 0.6 && Math.abs(prev.t - box.t) < 0.6 && Math.abs(prev.r - box.r) < 0.6 && Math.abs(prev.b - box.b) < 0.6) same = true;
    }
    if (!same) out.push(box);
  }
  return out;
}

function isGhostBox(box, ghost) {
  if (!ghost) return false;
  const cx = (box.l + box.r) / 2;
  const cy = (box.t + box.b) / 2;
  return Math.abs(cx - ghost.x) < 1.5 && Math.abs(cy - ghost.y) < 1.5;
}

function checkLabels(kind, cam, state, iceRect, fails) {
  const boxes = uniqueBoxes(collectLabels(kind, cam, state, iceRect));
  const stones = discs(cam, state);
  const ghost = kind === 'replay' ? null : ghostDisc(cam, state);
  const stoneN = stoneScreenBoxes(cam, state).length;
  const labels = [];
  for (let i = stoneN; i < boxes.length; i++) {
    if (isGhostBox(boxes[i], ghost)) continue;
    if (boxes[i].b - boxes[i].t > 80) continue;
    labels.push(boxes[i]);
  }
  for (let i = 0; i < labels.length; i++) {
    for (let s = 0; s < stones.length; s++) {
      if (rectHitsDisc(labels[i], stones[s])) {
        fails.push(`${kind} label ${Math.round(labels[i].r - labels[i].l)}x${Math.round(labels[i].b - labels[i].t)} @(${Math.round(labels[i].l)},${Math.round(labels[i].t)}) overlaps stone ${stones[s].id}`);
      }
    }
    if (ghost && rectHitsDisc(labels[i], ghost)) {
      fails.push(`${kind} label overlaps ghost @(${Math.round(labels[i].l)},${Math.round(labels[i].t)})`);
    }
    for (let j = i + 1; j < labels.length; j++) {
      if (rectHits(labels[i], labels[j])) {
        fails.push(`${kind} labels ${Math.round(labels[i].r - labels[i].l)}x${Math.round(labels[i].b - labels[i].t)} @(${Math.round(labels[i].l)},${Math.round(labels[i].t)}) and ${Math.round(labels[j].r - labels[j].l)}x${Math.round(labels[j].b - labels[j].t)} @(${Math.round(labels[j].l)},${Math.round(labels[j].t)})`);
      }
    }
  }
}

function checkStrip(name, state, fails) {
  const drawn = stripDraw(stripCamera(SCENE.strip), state);
  const count = alive(state).length;
  if (drawn.stones.length !== count) fails.push(`${name} strip count ${drawn.stones.length} != main ${count}`);
  const pts = [];
  for (let i = 0; i < drawn.pts.length; i++) {
    pts.push({ id: drawn.stones[i].id, x: drawn.pts[i][0], y: drawn.pts[i][1], r: drawn.radius });
  }
  pairFail(pts, `${name} strip`, fails);
}

function checkThrower(name, state, fails) {
  if (state.thrower !== 'hong' && name !== 'cup') fails.push(`${name} thrower is ${state.thrower}`);
  const delivery = state.delivery;
  if (delivery && delivery.alive && delivery.team !== state.thrower) {
    fails.push(`${name} delivery team ${delivery.team} != thrower ${state.thrower}`);
  }
}

export function assertShotScenes() {
  const fails = [];
  const cover = buildShotScene('cover', 1);
  const aim = buildShotScene('aim', 1);
  const replay = buildShotScene('replay', 1);
  const cup = buildShotScene('cup', 1);
  const coverCam = houseCamera(SCENE.ice, null, 0);
  const aimCam = houseCamera(SCENE.aimIce, null, 0);
  const replayCam = replayCamera(SCENE.replayIce);

  checkThrower('cover', cover, fails);
  checkThrower('aim', aim, fails);
  checkThrower('replay', replay, fails);
  for (const scene of [['cover', cover], ['aim', aim], ['replay', replay], ['cup', cup]]) checkStrip(scene[0], scene[1], fails);

  const coverGhost = ghostDisc(coverCam, cover);
  pairFail(discs(coverCam, cover, coverGhost), 'cover', fails);
  const aimGhost = ghostDisc(aimCam, aim);
  pairFail(discs(aimCam, aim, aimGhost), 'aim', fails);
  pairFail(discs(replayCam, replay), 'replay', fails);
  if (aimGhost && aimGhost.team !== 'hong') fails.push('aim ghost is not hồng');
  if (coverGhost && coverGhost.team !== 'hong') fails.push('cover ghost is not hồng');

  const coverSag = sagPx(coverCam, shotPaths(cover).wet);
  const aimSag = sagPx(aimCam, shotPaths(aim).wet);
  if (coverSag < 5) fails.push(`cover curl sag ${coverSag.toFixed(1)}px`);
  if (aimSag < 5) fails.push(`aim curl sag ${aimSag.toFixed(1)}px`);

  const flights = flightPolys(replayCam, replay.flights);
  let hongFlight = 0;
  let bachFlight = 0;
  let drawnIndex = 0;
  for (let i = 0; i < (replay.flights || []).length; i++) {
    const flight = replay.flights[i];
    if (!flight.points || flight.points.length < 2) continue;
    const drawn = flights[drawnIndex];
    drawnIndex += 1;
    if (!drawn) continue;
    if (flight.team === 'bach') {
      bachFlight += 1;
      if (drawn.width < 5) fails.push(`replay exit width ${drawn.width}`);
      const world = replayCam.toWorld(drawn.tip[0], drawn.tip[1]);
      if (!leavesSheet(world[0], world[1])) fails.push(`replay exit stops inside at ${world[0].toFixed(2)},${world[1].toFixed(2)}`);
    } else if (flight.team === 'hong' && flight.points && flight.points.length > 4) {
      const bow = sagPx(replayCam, flight.points);
      if (bow >= 5) hongFlight += 1;
    }
  }
  if (bachFlight < 2) fails.push(`replay exit arrows ${bachFlight}`);
  if (hongFlight < 1) fails.push('replay delivery path does not curl');

  const series = winSeries(cover);
  if (series.hong.length !== 8) fails.push(`cover spark ends ${series.hong.length}`);
  if (Math.round(series.hong[series.hong.length - 1]) !== 71) fails.push(`cover spark final ${series.hong[series.hong.length - 1]}`);

  const guard = alive(aim).filter((stone) => stone.team === 'bach' && stone.x >= SHEET.hogX && stone.x <= SHEET.teeX - SHEET.houseR);
  if (guard.length < 1) fails.push('aim FGZ guard missing');

  const houseCount = alive(cover).filter((stone) => stone !== cover.delivery && Math.hypot(stone.x - SHEET.teeX, stone.y) <= SHEET.houseR).length;
  if (houseCount < 6) fails.push(`cover house stones ${houseCount}`);

  const spots = sweeperSpots(coverCam, cover);
  if (!spots) fails.push('cover sweepers missing');
  else {
    const lead = spots.upper.broom[0] - (spots.sx + spots.r);
    const leadB = spots.lower.broom[0] - (spots.sx + spots.r);
    if (lead < 20 || lead > 40 || leadB < 20 || leadB > 40) fails.push(`cover broom lead ${lead.toFixed(1)}/${leadB.toFixed(1)}`);
    if (!(spots.upper.y < spots.sy && spots.lower.y > spots.sy)) fails.push('cover sweepers are not above and below');
    if (spots.upper.face !== 1 || spots.lower.face !== 1) fails.push('cover sweepers face the wrong way');
    const upper = sweeperFigureBox(spots.upper);
    const hw = labelWidth(26, 'HURRY HARD!') + 20;
    const boxes = collectLabels('cover', coverCam, cover, SCENE.ice);
    const hurry = boxes.find((box) => Math.abs(box.r - box.l - hw) < 1 && box.b - box.t === 44);
    if (!hurry) fails.push('cover HURRY HARD missing');
    else if (hurry.b > upper.t + 1 || hurry.l > spots.upper.x + 40 || hurry.r < spots.upper.x - 20) {
      fails.push(`cover HURRY HARD not above the sweeper @(${Math.round(hurry.l)},${Math.round(hurry.t)})`);
    }
  }

  checkLabels('cover', coverCam, cover, SCENE.ice, fails);
  checkLabels('aim', aimCam, aim, SCENE.aimIce, fails);
  checkLabels('replay', replayCam, replay, SCENE.replayIce, fails);

  const info = replay.analysis;
  if (!info) fails.push('replay analysis missing');
  else {
    const before = scoreEnd(info.beforeStones);
    const after = scoreEnd(info.afterStones);
    if (before.team !== info.beforeTeam || before.points !== info.beforePoints) fails.push('replay before score drifted');
    if (after.team !== info.afterTeam || after.points !== info.afterPoints) fails.push('replay after score drifted');
    if (info.beforeTeam !== 'bach' || info.beforePoints !== 2) fails.push(`replay before ${info.beforeTeam} ${info.beforePoints}`);
    if (info.afterTeam !== 'hong' || info.afterPoints !== 1) fails.push(`replay after ${info.afterTeam} ${info.afterPoints}`);
    if (info.removed !== 2) fails.push(`replay removed ${info.removed}`);
    const layout = analysisLayout(SCENE.replayPanel);
    pairFail(thumbPoints(info.beforeStones, layout.before, layout.diameter, layout.ppm, layout.r), 'replay before', fails);
    pairFail(thumbPoints(info.afterStones, layout.after, layout.diameter, layout.ppm, layout.r), 'replay after', fails);
  }

  const cupPpm = FINAL_HOUSE.diameter / (SHEET.houseR * 2);
  const cupR = Math.max(3, SHEET.stoneR * cupPpm);
  pairFail(thumbPoints(cup.stones, FINAL_HOUSE, FINAL_HOUSE.diameter, cupPpm, cupR), 'cup house', fails);
  if (cup.personality !== 'khoi') fails.push(`cup rival ${cup.personality}`);
  const mai = (cup.cup.results || []).find((row) => row.skip === 'mai');
  const vang = (cup.cup.results || []).find((row) => row.skip === 'vang');
  if (!mai || mai.hong !== 7 || mai.bach !== 4) fails.push('cup R1 is not Mai 7-4');
  if (!vang || vang.hong !== 6 || vang.bach !== 5) fails.push('cup R2 is not Lan 6-5');
  if (!cup.totals || cup.totals.hong !== 6 || cup.totals.bach !== 5) fails.push('cup final is not 6-5');

  if (fails.length) {
    throw new Error(`SHOTS_CHECK_FAIL\n${fails.join('\n')}`);
  }
  console.log('SHOTS_CHECK_OK');
}

function ghostDisc(cam, state) {
  const end = shotPaths(state).wet;
  const last = end[end.length - 1];
  if (!last) return null;
  const [x, y] = cam.toScreen(last.x, last.y);
  return { id: 'ghost', team: state.thrower || 'hong', x, y, r: drawnRadius(cam, { r: SHEET.stoneR }) };
}

const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/shots-check.mjs');
if (isMain) {
  try {
    assertShotScenes();
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    process.exit(1);
  }
}
