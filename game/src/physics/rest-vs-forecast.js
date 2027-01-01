export function measureRestVsForecast(forecast, restPos) {
  const ghost = pointOf(forecast);
  const rest = pointOf(restPos);
  const dx = rest.x - ghost.x;
  const dy = rest.y - ghost.y;
  const meters = Math.hypot(dx, dy);
  const cm = Math.round(meters * 100);
  return {
    meters,
    cm,
    dx,
    dy,
    ghost,
    rest,
    label: `rest ${cm} cm from forecast`,
  };
}

function pointOf(value) {
  if (!value || typeof value !== 'object') return { x: 0, y: 0 };
  if (value.mean && Number.isFinite(value.mean.x) && Number.isFinite(value.mean.y)) {
    return { x: value.mean.x, y: value.mean.y };
  }
  if (value.ghost && Number.isFinite(value.ghost.x) && Number.isFinite(value.ghost.y)) {
    return { x: value.ghost.x, y: value.ghost.y };
  }
  if (Number.isFinite(value.stopX) && Number.isFinite(value.stopY)) {
    return { x: value.stopX, y: value.stopY };
  }
  if (Number.isFinite(value.x) && Number.isFinite(value.y)) {
    return { x: value.x, y: value.y };
  }
  return { x: 0, y: 0 };
}
