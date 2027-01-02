import { Random } from '../models/random';
import { TILT } from './constants';
import { bendLight, createInverseLens, type LensTable } from './lens';

export interface HoleParts {
  lens: LensTable;
  dots: Record<'position' | 'color' | 'orbit', Float32Array>;
}

const RING_DOTS = 1500;
/** Where the hole is in the picture, and how wide its thin ring of light. In pixels. */
const MIDDLE = { x: 530.5, y: 315 };
const RING = 81;
/** The same ring in masses of the hole. */
const RING_WIDTH = 5.25;
/** The edges of the disc, in masses. */
const NEAREST = 5.3;
const FARTHEST = 32.5;
/** Darker pixels than this are sky. */
const DARK = 0.045;

/** Puts dots where there is light in the picture: more where there is more, and never two on one spot. */
export function buildHole({ picture, count }: { picture: ImageData; count: number }): HoleParts {
  const { data, width, height } = picture;
  const random = new Random(11);
  const distanceOf = createInverseLens();
  const position: number[] = [];
  const color: number[] = [];
  const orbit: number[] = [];
  const add = (x: number, y: number, rgb: readonly number[], isOnDisc: boolean) => {
    const b = Math.hypot(x, y);
    // A ray meets the disc where it is level with it: once on the way in, and again half a turn on.
    let gamma = Math.atan2(Math.sin(TILT), (-y / b) * Math.cos(TILT));
    let r = isOnDisc ? distanceOf(b, gamma) : 0;
    let echo = 0;
    if (isOnDisc && !(r > NEAREST && r < FARTHEST)) {
      gamma += Math.PI;
      r = distanceOf(b, gamma);
      echo = 1;
    }
    const isMoving = r > NEAREST && r < FARTHEST;
    // Around the disc, 0 on the right and a quarter turn on the far side.
    const angle = Math.atan2(-Math.cos(gamma), (Math.sin(gamma) * x) / b);
    position.push(x, y, random.next());
    color.push(...rgb);
    orbit.push(isMoving ? r : 0, angle, echo);
  };

  // Light that went around more than once: a ring as thin as a hair. The disc covers part of it.
  for (let i = 0; i < RING_DOTS; i++) {
    const angle = (i / RING_DOTS) * Math.PI * 2;
    const [x, y] = [Math.cos(angle) * RING_WIDTH, Math.sin(angle) * RING_WIDTH];
    if (y > 0.3 || y < -3.35) add(x, y, [0.95, 0.42, 0.12], false);
  }
  const pixel = (share: number, size: number) => Math.min(size - 1, Math.max(0, Math.floor(share * size)));
  // Two steps that never line up, which fills the picture without clumps. So any number of dots covers all of it.
  for (let i = 0; position.length < count * 3 && i < count * 12; i++) {
    const px = ((i * 0.7548776662) % 1) + 0.0004 * (random.next() - 0.5);
    const py = ((i * 0.5698402911) % 1) + 0.0004 * (random.next() - 0.5);
    const at = (pixel(py, height) * width + pixel(px, width)) * 4;
    const [red, green, blue] = [data[at]! / 255, data[at + 1]! / 255, data[at + 2]! / 255];
    const light = Math.max(red, green, blue);
    if (light < DARK) continue;
    const x = ((px * width - MIDDLE.x) / RING) * RING_WIDTH;
    const y = ((MIDDLE.y - py * height) / RING) * RING_WIDTH;
    // The ring has its own dots.
    if (Math.abs(Math.hypot(x, y) - RING_WIDTH) < 0.14 && (y > 0.8 || y < -3.4)) continue;
    // The flat ends of the disc are dim in the picture. Here they glow nearly like the rest.
    const wing = Math.min(1, Math.max(0, (Math.abs(x) - 9) / 8));
    const glow = light ** (1 - 0.42 * wing);
    // A little more contrast, so the threads hold up in dots.
    const gain = (glow / light) * (0.45 + 0.9 * glow) * 1.2;
    // Orange all the way down, where the picture goes dark red.
    add(x, y, [red * gain, Math.max(green, red * 0.34) * gain, Math.max(blue, red * 0.07) * gain], true);
  }
  return {
    lens: bendLight(),
    dots: { position: new Float32Array(position), color: new Float32Array(color), orbit: new Float32Array(orbit) },
  };
}
