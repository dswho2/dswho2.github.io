// Shared by the scripts that bake map data.

/** Douglas-Peucker, with longitude squeezed to match the distance it covers at that latitude. */
export function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const pending = [[0, points.length - 1]];
  while (pending.length) {
    const [from, to] = pending.pop();
    const [x0, y0] = points[from];
    const squeeze = Math.cos((y0 * Math.PI) / 180) || 0.01;
    const dx = (points[to][0] - x0) * squeeze;
    const dy = points[to][1] - y0;
    const length = Math.hypot(dx, dy);
    let farthest = 0;
    let index = 0;
    for (let i = from + 1; i < to; i++) {
      const u = (points[i][0] - x0) * squeeze;
      const v = points[i][1] - y0;
      const distance = length < 1e-9 ? Math.hypot(u, v) : Math.abs(u * dy - v * dx) / length;
      if (distance > farthest) [farthest, index] = [distance, i];
    }
    if (farthest > tolerance) {
      keep[index] = 1;
      pending.push([from, index], [index, to]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Drops the artificial segments along the date line and the south pole. */
export function splitAtSeams(line) {
  const parts = [[line[0]]];
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1];
    const [x1, y1] = line[i];
    const onDateLine = Math.abs(x0) > 179.95 && Math.abs(x1) > 179.95;
    const onPole = y0 < -89 && y1 < -89;
    if (onDateLine || onPole || Math.abs(x0 - x1) > 180) parts.push([]);
    parts.at(-1).push(line[i]);
  }
  return parts.filter((part) => part.length > 1);
}

export const isInside = (x, y, ring) =>
  ring.reduce((inside, [x1, y1], i) => {
    const [x0, y0] = ring.at(i - 1);
    return y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0 ? !inside : inside;
  }, false);

/** West, south, east and north. */
export const boundsOf = (ring) => {
  const [xs, ys] = [ring.map(([x]) => x), ring.map(([, y]) => y)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

export const polygonsOf = ({ type, coordinates }) => (type === 'Polygon' ? [coordinates] : coordinates);

const KM_PER_DEGREE = 111.2;
/** The area inside a ring, good enough for the size of lakes and islands. */
export function squareKilometers(ring) {
  const [x0, y0] = ring[0];
  const doubled = ring.reduce((sum, [x, y], i) => {
    const [previousX, previousY] = ring.at(i - 1);
    return sum + (previousX - x0) * (y - y0) - (x - x0) * (previousY - y0);
  }, 0);
  return (Math.abs(doubled) / 2) * Math.cos((y0 * Math.PI) / 180) * KM_PER_DEGREE ** 2;
}
