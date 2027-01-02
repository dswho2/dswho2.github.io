import { BufferAttribute, BufferGeometry } from 'three';
import { lerp } from '../../lib/math';

export const HALF_WIDTH = 0.85;
export const HALF_HEIGHT = 1.1;
/** How far up the sheet the folds are: the rim of the hull, and where the sail begins. */
const RIM = 0.42;
const SAIL = 0.54;
const TIP = 0.9999; // just inside the edge of the sheet
const EDGE_SPACING = 0.008;

type Spot = [x: number, y: number, z: number];
const mix = (a: Spot, b: Spot, t: number): Spot => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Where a spot on the sheet ends up once it is folded. The same shape as in shaders/fold.glsl. */
export function folded(along: number, upwards: number): Spot {
  const up = Math.abs(upwards);
  const toBow = Math.abs(along);
  const open = 1 - toBow;
  const keel: Spot = [along * 0.7, 0, 0.05 * open];
  const rim: Spot = [along * 1.36, 0.44 + 0.3 * toBow, 0.46 * open];
  const inside: Spot = [along * 0.7, 0.26, 0.2 * open];
  const sail: Spot = [along * 0.012, 1.3, 0];
  const spot =
    up < RIM ? mix(keel, rim, up / RIM) : up < SAIL ? mix(rim, inside, (up - RIM) / (SAIL - RIM)) : mix(inside, sail, (up - SAIL) / (1 - SAIL));
  spot[2] = (spot[2] + 0.004) * (upwards < 0 ? -1 : 1);
  return spot;
}

type Place = [along: number, up: number];

/** Dots along the edges and folds, close enough together to make lines. Their positions are places on the flat sheet. */
export function createBoatEdges(): BufferGeometry {
  const positions: number[] = [];
  const addLine = (from: Place, to: Place) => {
    const a = folded(...from);
    const b = folded(...to);
    const steps = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / EDGE_SPACING);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      positions.push(lerp(from[0], to[0], t) * HALF_WIDTH, lerp(from[1], to[1], t) * HALF_HEIGHT, 0);
    }
  };
  for (const end of [-TIP, TIP]) {
    for (const side of [-1, 1]) addLine([0, side * RIM], [end, side * RIM]);
    addLine([end, 0.002], [end, RIM]);
    addLine([end, SAIL + 0.001], [end, TIP]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}
