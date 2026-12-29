/** Ice spray shaken off the brooms. */

export function paintSpray(ctx, cam, state) {
  const list = (state && state.particles) || [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    const alpha = Math.max(0, 1 - (p.age || 0) / (p.life || 1));
    if (alpha <= 0) continue;
    const [sx, sy] = cam.toScreen(p.x, p.y);
    ctx.beginPath();
    ctx.fillStyle = `rgba(255,255,255,${(0.9 * alpha).toFixed(3)})`;
    ctx.arc(sx, sy, Math.max(1.5, (p.r || 0.02) * cam.ppm), 0, Math.PI * 2);
    ctx.fill();
  }
}
