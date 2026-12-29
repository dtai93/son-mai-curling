/** Screen coordinates recorded by the painters during a frame. */

let rec = null;

export function beginLayout(shot) {
  rec = {
    shot,
    thrower: null,
    game: { top: 150, bottom: 748 },
    main: { stones: [], labels: [], paths: {} },
    strip: { stones: [], labels: [] },
  };
}

export function noteThrower(team) {
  if (rec) rec.thrower = team;
}

export function noteGame(top, bottom) {
  if (rec) rec.game = { top, bottom };
}

export function noteStone(view, stone) {
  if (!rec || !stone) return;
  const bucket = view === 'strip' ? rec.strip.stones : rec.main.stones;
  bucket.push({
    team: stone.team === 'bach' ? 'bach' : 'hong',
    x: round(stone.x),
    y: round(stone.y),
    r: round(stone.r),
    moving: !!stone.moving,
    delivered: !!stone.delivered,
  });
}

export function noteLabel(view, box) {
  if (!rec || !box) return;
  const l = round(box.l);
  const t = round(box.t);
  const r = round(box.r);
  const b = round(box.b);
  if (!(r - l >= 2) || !(b - t >= 2)) return;
  const bucket = view === 'strip' ? rec.strip.labels : rec.main.labels;
  bucket.push({ l, t, r, b });
}

export function notePath(name, points) {
  if (!rec || !name || !points || points.length < 2) return;
  rec.main.paths[name] = points.map((p) => [round(p[0]), round(p[1])]);
}

export function finishLayout() {
  const out = rec;
  rec = null;
  return out;
}

function round(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}
