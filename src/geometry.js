export function overlaps([a, b], [c, d]) {
  return a < d && c < b;
}
export function midpoint([a, b]) {
  return (a + b) / 2;
}
export function scale(value, [start, end], [left, right]) {
  return left + ((value - start) * (right - left)) / (end - start);
}
export function domainAt(base, zoom, center) {
  const size = (base[1] - base[0]) / zoom;
  const start = Math.max(base[0], Math.min(base[1] - size, center - size / 2));
  return [start, start + size];
}
export function tickValues([a, b], count) {
  const ideal = (b - a) / count;
  const mag = 10 ** Math.floor(Math.log10(ideal));
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * mag >= ideal) || 10) * mag;
  const ticks = [];
  for (let x = Math.ceil(a / step) * step; x <= b; x += step) ticks.push(x);
  return ticks;
}
export function ribbonPath(source, dest, y1, y2, strand) {
  const [a, b] = source;
  const [c, d] = strand === "-" ? [dest[1], dest[0]] : dest;
  const mid = (y1 + y2) / 2;
  return `M${a},${y1} C${a},${mid} ${c},${mid} ${c},${y2} H${d} C${d},${mid} ${b},${mid} ${b},${y1}Z`;
}
