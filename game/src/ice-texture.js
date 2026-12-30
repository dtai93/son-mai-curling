/** Pebble and the soft edge vignette. Deterministic, no images. */

export function paintPebble(ctx, x, y, w, h, seed) {
  let n = (seed || 1) >>> 0;
  const rnd = () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = 'rgba(43, 27, 18, 0.035)';
  for (let i = 0; i < 320; i++) ctx.fillRect(x + rnd() * w, y + rnd() * h, 1.4, 1.4);
  ctx.strokeStyle = 'rgba(43, 27, 18, 0.03)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    const x0 = x + rnd() * w;
    const y0 = y + rnd() * h;
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + (rnd() - 0.5) * 80, y0 + (rnd() - 0.5) * 10);
    ctx.stroke();
  }
  ctx.restore();
}

export function paintVignette(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(43, 27, 18, 0.04)';
  ctx.fillRect(x, y, w, 18);
  ctx.fillRect(x, y + h - 18, w, 18);
  ctx.fillRect(x, y, 18, h);
  ctx.fillRect(x + w - 18, y, 18, h);
  ctx.restore();
}
