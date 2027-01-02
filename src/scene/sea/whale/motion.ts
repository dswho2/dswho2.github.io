import { lerp } from '../../../lib/math';

/** The whale is one unit long here, and seconds start when its nose breaks the surface. */
export const STEPS = 48;
/** When its back hits the water. */
export const LANDS = 3.3;

/** A curve through all its points without a kink anywhere, not even in how fast it turns (a natural cubic spline). */
function smooth(points: [x: number, y: number][]): (x: number) => number {
  const n = points.length;
  const bend = new Array<number>(n).fill(0);
  const share = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const [x0, y0] = points[i - 1]!;
    const [x1, y1] = points[i]!;
    const [x2, y2] = points[i + 1]!;
    const part = (x1 - x0) / (x2 - x0);
    const p = part * share[i - 1]! + 2;
    share[i] = (part - 1) / p;
    bend[i] = ((6 * ((y2 - y1) / (x2 - x1) - (y1 - y0) / (x1 - x0))) / (x2 - x0) - part * bend[i - 1]!) / p;
  }
  for (let i = n - 2; i >= 0; i--) bend[i] = share[i]! * bend[i + 1]! + bend[i]!;
  return (x) => {
    if (x <= points[0]![0]) return points[0]![1];
    if (x >= points[n - 1]![0]) return points[n - 1]![1];
    let i = 1;
    while (points[i]![0] < x) i++;
    const [x0, y0] = points[i - 1]!;
    const [x1, y1] = points[i]!;
    const h = x1 - x0;
    const a = (x1 - x) / h;
    const b = (x - x0) / h;
    return a * y0 + b * y1 + (((a ** 3 - a) * bend[i - 1]! + (b ** 3 - b) * bend[i]!) * h * h) / 6;
  };
}

/** How much of it is out of the water, along the body. */
const out = smooth([[-0.5, -0.12], [0, 0.03], [0.5, 0.3], [1, 0.53], [1.5, 0.67], [2, 0.72], [2.6, 0.71], [3.2, 0.68], [3.8, 0.7], [5, 0.74]]);
/** The angles of the body where it leaves the water, and of its head. It rises steeply, then hangs over and falls. */
const foot = smooth([[-0.5, 66], [0.5, 70], [1.2, 73], [1.8, 69], [2.4, 55], [2.9, 33], [3.3, 13], [3.8, 4], [5, 2]]);
const head = smooth([[-0.5, 64], [0.5, 61], [1.1, 45], [1.7, 20], [2.3, -6], [2.8, -20], [3.3, -18], [3.8, -8], [5, 0]]);
/** It turns around its own length, and lands on its back. */
const roll = smooth([[-0.5, 12], [0.6, 24], [1.4, 42], [2.1, 66], [2.8, 102], [3.4, 134], [4.2, 150], [5, 155]]);
/** It slides forward a little, and goes under after the landing. */
const ahead = smooth([[-0.5, -0.05], [1, 0], [2, 0.05], [3.3, 0.14], [5, 0.24]]);
const depth = smooth([[-0.5, 0], [2.4, 0], [3.1, 0.01], [3.5, -0.03], [4.2, -0.13], [5, -0.3]]);
/** How far the fins stand out from the body, and how far they are lifted toward its back. They lag behind the body. */
const nearFin = smooth([[-0.5, 12], [0.5, 22], [1.2, 27], [1.9, 31], [2.6, 35], [3.3, 36], [4, 30], [5, 20]]);
const farFin = smooth([[-0.5, 12], [0.6, 20], [1.4, 26], [2.1, 31], [2.8, 38], [3.4, 40], [4.2, 34], [5, 24]]);
const lift = smooth([[-0.5, 0], [0.6, -8], [1.4, -4], [2.2, 8], [3, 14], [3.4, 10], [4, 0], [5, 0]]);

const RADIANS = Math.PI / 180;

export interface Pose {
  /** For each step from nose to tail: ahead, up, and the angle of the body. */
  spine: Float32Array<ArrayBuffer>;
  roll: number;
  nearFin: number;
  farFin: number;
  lift: number;
  out: number;
}

export function poseAt(t: number, pose: Pose = { spine: new Float32Array((STEPS + 1) * 4), roll: 0, nearFin: 0, farFin: 0, lift: 0, out: 0 }): Pose {
  const { spine } = pose;
  const wet = out(t);
  const from = foot(t) * RADIANS;
  const to = head(t) * RADIANS;
  // The bend is soft at both ends. Below the water the body keeps straightening out.
  const angleAt = (s: number) => {
    const q = (wet - s) / Math.max(0.35, wet);
    if (q < 0) return from + 0.25 * (1 - Math.exp(q * 2)) * Math.max(0, Math.cos(from));
    return lerp(from, to, q * q * (1.9 - 0.9 * q));
  };
  const size = 1 / STEPS;
  // From the surface up to the nose, and then from there back along the whole body.
  let x = ahead(t);
  let y = depth(t);
  const fine = 24;
  for (let i = 0; i < fine; i++) {
    const angle = angleAt(wet * (1 - (i + 0.5) / fine));
    x += (Math.cos(angle) * wet) / fine;
    y += (Math.sin(angle) * wet) / fine;
  }
  for (let i = 0; i <= STEPS; i++) {
    spine.set([x, y, angleAt(i * size), 0], i * 4);
    const angle = angleAt((i + 0.5) * size);
    x -= Math.cos(angle) * size;
    y -= Math.sin(angle) * size;
  }
  pose.roll = roll(t) * RADIANS;
  pose.nearFin = nearFin(t) * RADIANS;
  pose.farFin = farFin(t) * RADIANS;
  pose.lift = lift(t) * RADIANS;
  pose.out = wet;
  return pose;
}
