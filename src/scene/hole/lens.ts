import { LENS } from './constants';

const DISTANCES = 64;
const ANGLES = 192;
const RAYS = 900;
const STEPS_PER_ANGLE = 6;
/** The widest ray: one this far out is hardly bent. */
const WIDEST = 42;

/** A row of distances for each angle. */
export interface LensTable {
  data: Float32Array;
  distances: number;
  angles: number;
}

/**
 * How a black hole that does not spin bends light. For a lamp at some distance from the hole, and at some angle to the
 * line of sight, it holds how far from the middle the lamp appears. Angles beyond half a turn are for light that took the
 * other way around. Found by following rays back from the camera: u'' = 3u² - u, where u is 1 / distance.
 */
export function bendLight(): LensTable {
  // Distance as 1/r along each ray, for each angle. Rays run from the widest to the one straight at the hole.
  const rays = Array.from({ length: RAYS }, (_, i) => traceRay(widthOf(i)));
  const data = new Float32Array(DISTANCES * ANGLES);
  for (let a = 0; a < ANGLES; a++) {
    // Nearer lamps lie on narrower rays, so one pass over the rays finds them all.
    let ray = 1;
    for (let d = DISTANCES - 1; d >= 0; d--) {
      const u = 1 / (LENS.nearest + ((LENS.farthest - LENS.nearest) * (d + 0.5)) / DISTANCES);
      while (ray < RAYS - 1 && rays[ray]![a]! < u) ray++;
      const before = rays[ray - 1]![a]!;
      const after = rays[ray]![a]!;
      const share = Number.isFinite(after) && after > before ? Math.min(1, Math.max(0, (u - before) / (after - before))) : 0.5;
      data[a * DISTANCES + d] = widthOf(ray - 1) + (widthOf(ray) - widthOf(ray - 1)) * share;
    }
  }
  return { data, distances: DISTANCES, angles: ANGLES };
}

/** The other way around: how far from the hole the lamp is that appears `width` from the middle, at an angle to the line of sight. */
export function createInverseLens(): (width: number, angle: number) => number {
  const rays = Array.from({ length: RAYS }, (_, i) => traceRay(widthOf(i)));
  return (width, angle) => {
    const t = width > CRITICAL ? Math.cbrt((width - CRITICAL) / (WIDEST - CRITICAL)) : -Math.cbrt((CRITICAL - width) / (CRITICAL * 0.999));
    const ray = Math.min(RAYS - 1, Math.max(0, Math.round(((1 - t) / 2) * (RAYS - 1))));
    const step = (angle / (Math.PI * 2)) * ANGLES - 0.5;
    const low = Math.min(ANGLES - 2, Math.max(0, Math.floor(step)));
    const near = rays[ray]![low]!;
    return 1 / (near + (rays[ray]![low + 1]! - near) * (step - low));
  };
}

/** Closer together where rays graze the hole, because there a little makes a big difference. */
const CRITICAL = Math.sqrt(27);
function widthOf(ray: number): number {
  const t = 1 - (2 * ray) / (RAYS - 1); // 1 to -1
  return t > 0 ? CRITICAL + (WIDEST - CRITICAL) * t ** 3 : CRITICAL * (1 - 0.999 * (-t) ** 3);
}

function traceRay(width: number): Float64Array {
  const along = new Float64Array(ANGLES);
  const step = (Math.PI * 2) / (ANGLES * STEPS_PER_ANGLE);
  let u = 0;
  let speed = 1 / width;
  let fate = NaN; // 0 once it got away, infinite once it fell in
  const pull = (x: number) => 3 * x * x - x;
  for (let i = 0; i < ANGLES; i++) {
    // Half the steps for the first one, so that samples sit in the middle of their texels.
    for (let j = i ? 0 : STEPS_PER_ANGLE / 2; j < STEPS_PER_ANGLE; j++) {
      if (!Number.isNaN(fate)) break;
      const middle = speed + (pull(u) * step) / 2;
      const next = u + middle * step;
      speed = middle + (pull(next) * step) / 2;
      u = next;
      if (u > 0.5) fate = Infinity;
      else if (u < 0 && i > 2) fate = 0;
    }
    along[i] = Number.isNaN(fate) ? u : fate;
  }
  return along;
}
