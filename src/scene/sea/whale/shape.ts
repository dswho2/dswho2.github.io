import { clamp, ramp } from '../../../lib/math';
import { Random } from '../../models/random';

/** Where the fins grow, from the nose. */
export const FIN_ROOT = 0.27;
const Part = { body: 0, near: 1, far: 2 } as const;

/** From nose to tail, against its length: up to the back, down to the belly, and out to the side. */
const PROFILE: [s: number, back: number, belly: number, side: number][] = [
  [0, 0.003, 0.005, 0.005], [0.008, 0.01, 0.018, 0.022], [0.03, 0.019, 0.034, 0.04], [0.07, 0.028, 0.055, 0.054], [0.12, 0.037, 0.078, 0.068],
  [0.18, 0.05, 0.097, 0.083], [0.25, 0.067, 0.107, 0.097], [0.33, 0.081, 0.108, 0.105], [0.42, 0.087, 0.1, 0.103], [0.52, 0.083, 0.086, 0.091],
  [0.62, 0.071, 0.068, 0.072], [0.72, 0.055, 0.05, 0.05], [0.82, 0.039, 0.036, 0.03], [0.92, 0.028, 0.026, 0.017], [1, 0.012, 0.012, 0.009],
];

function profile(s: number): [number, number, number] {
  let i = 1;
  while (i < PROFILE.length - 2 && PROFILE[i]![0] < s) i++;
  const a = PROFILE[Math.max(0, i - 2)]!;
  const b = PROFILE[i - 1]!;
  const c = PROFILE[i]!;
  const d = PROFILE[Math.min(PROFILE.length - 1, i + 1)]!;
  const h = c[0] - b[0];
  const t = clamp((s - b[0]) / h);
  const at = (k: 1 | 2 | 3) => {
    const m0 = i > 1 ? ((c[k]! - a[k]!) / (c[0] - a[0])) * h : (c[k]! - b[k]!) * 1.8;
    const m1 = ((d[k]! - b[k]!) / (d[0] - b[0])) * h;
    return (2 * t ** 3 - 3 * t ** 2 + 1) * b[k]! + (t ** 3 - 2 * t ** 2 + t) * m0 + (3 * t ** 2 - 2 * t ** 3) * c[k]! + (t ** 3 - t ** 2) * m1;
  };
  return [at(1), at(2), at(3)];
}

type Spot = [s: number, up: number, side: number];

/** The line of the mouth: along the side of the head, and down toward the eye at its end. In radians from the back. */
const mouth = (s: number) => 1.32 + 0.1 * Math.sin(s * 18) + 1.1 * ramp(0.12, 0.23, s);
/** The grooves from the chin to the navel, 1 in the bottom of one. */
function groove(s: number, angle: number): number {
  const reach = ramp(0.015, 0.05, s) * (1 - ramp(0.5, 0.62, s)) * ramp(1.9, 2.15, Math.abs(angle));
  return reach * (0.5 - 0.5 * Math.cos(angle * 30)) ** 3;
}
/** The knobs on its head, each with a hair in it. */
const KNOBS: [s: number, angle: number][] = [
  ...[0.02, 0.045, 0.07, 0.095, 0.12].map((s): [number, number] => [s, 0]),
  ...[0.03, 0.055, 0.08, 0.105, 0.13, 0.155].flatMap((s): [number, number][] => [[s, 0.95], [s, -0.95]]),
  ...[0.03, 0.05, 0.072, 0.095].flatMap((s): [number, number][] => [[s, 1.85], [s, -1.85]]),
];

/** The skin at a distance from the nose and an angle around the body, 0 on the back and half a turn on the belly. */
function skin(s: number, angle: number): Spot {
  const [back, belly, side] = profile(s);
  const c = Math.cos(angle);
  const q = Math.sin(angle);
  let r = 1 - 0.035 * groove(s, angle);
  const around = Math.abs(angle) - mouth(s);
  if (s < 0.24) r -= 0.1 * Math.exp(-((around / 0.07) ** 2)) * ramp(0.24, 0.2, s) * ramp(0, 0.02, s);
  if (s < 0.18) for (const [at, turn] of KNOBS) {
    if (Math.abs(s - at) > 0.022) continue;
    const d = ((s - at) / 0.0075) ** 2 + (((angle - turn) * (side + 0.01)) / 0.0075) ** 2;
    if (d < 8) r += (0.005 / (side + 0.006)) * Math.exp(-d);
  }
  // The small fin far back, and the ridge behind it.
  const fin = 0.032 * Math.exp(-(((s - 0.665) / 0.022) ** 2)) + 0.006 * ramp(0.66, 0.7, s) * (1 - ramp(0.85, 0.95, s));
  const up = (c > 0 ? back : belly) * c * r + fin * Math.exp(-((angle / 0.16) ** 2));
  return [s, up, side * q * r];
}

/** One side of a long fin: `f` runs out along it, `c` across it from the front edge to the back one, 0 to 1. */
function fin(f: number, c: number, isTop: boolean): Spot {
  const chord = 0.072 * (1 - 0.42 * f ** 1.3) * Math.sqrt(1 - f ** 7) * (0.72 + 0.28 * ramp(0, 0.25, f));
  const knob = 0.05 * Math.abs(Math.sin(f * 29)) * (1 - f * 0.5);
  const across = (c - 0.42) * chord - knob * chord * (1 - c) ** 3;
  const thick = 0.011 * (1 - 0.7 * f) * Math.sqrt(Math.max(0, 1 - (2 * c - 1) ** 2)) * (1.25 - 0.6 * c);
  return [f, across, isTop ? thick : -thick];
}

const cross = (a: Spot, b: Spot): Spot => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const minus = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

interface Sheet {
  at(u: number, v: number): Spot;
  /** How pale it is. */
  tone(u: number, v: number): number;
  part: number;
  flip: number;
  grid: [number, number];
}

const noise = (x: number, y: number) =>
  0.5 + 0.25 * Math.sin(x * 61 + 3 * Math.sin(y * 4.3)) * Math.sin(y * 5.1 + 2 * Math.sin(x * 37)) + 0.25 * Math.sin(x * 143 + y * 9) * Math.sin(y * 13 - x * 51);

const SHEETS: Sheet[] = [
  {
    part: Part.body,
    flip: 1,
    grid: [150, 90],
    at: (u, v) => skin(u ** 1.35, (v * 2 - 1) * Math.PI),
    tone: (u, v) => {
      const s = u ** 1.35;
      const angle = (v * 2 - 1) * Math.PI;
      const around = Math.abs(angle);
      const pale = ramp(1.95, 2.5, around + 0.5 * (noise(s, angle) - 0.5)) * (1 - ramp(0.5, 0.78, s + 0.16 * (noise(s * 1.7, angle) - 0.5)));
      const line = s < 0.24 ? Math.exp(-(((around - mouth(s)) / 0.05) ** 2)) * ramp(0.24, 0.2, s) : 0;
      const eye = Math.exp(-(((s - 0.215) / 0.006) ** 2) - ((around - 1.95) / 0.07) ** 2);
      return (0.16 + 0.1 * noise(s * 2, angle * 1.3) + 0.74 * pale) * (1 - 0.62 * groove(s, angle)) * (1 - 0.85 * line) * (1 - eye);
    },
  },
  ...([Part.near, Part.far] as const).flatMap((part) =>
    [true, false].map((isTop): Sheet => ({
      part,
      flip: isTop ? 1 : -1,
      grid: [44, 9],
      at: (u, v) => fin(u * 0.999, v, isTop),
      tone: (u, v) => (isTop ? 0.3 + 0.5 * ramp(0.35, 0.8, noise(u * 0.4, v * 5) + 0.3 * u) : 0.95) * (0.85 + 0.15 * v),
    })),
  ),
];

function spotOn(sheet: Sheet, u: number, v: number): { at: Spot; normal: Spot } {
  const e = 0.0025;
  const at = sheet.at(u, v);
  const along = minus(sheet.at(Math.min(1, u + e), v), sheet.at(Math.max(0, u - e), v));
  const around = minus(sheet.at(u, Math.min(1, v + e)), sheet.at(u, Math.max(0, v - e)));
  // A fin is measured against its own length, which is a third of the whale's.
  if (sheet.part !== Part.body) along[0] *= 0.31;
  const n = cross(around, along).map((x) => x * sheet.flip) as Spot;
  const length = Math.hypot(...n) || 1;
  return { at, normal: [n[0] / length, n[1] / length, n[2] / length] };
}

/** Three numbers for every point, and the corners of the triangles between them, if there are any. */
export interface Surface {
  position: Float32Array;
  normal: Float32Array;
  /** Which part it belongs to, how pale it is, and a random number. */
  look: Float32Array;
  index: Uint32Array;
}

export const buildWhale = ({ count }: { count: number }) => ({ skin: buildSkin(), dots: buildDots(count) });

class Builder {
  private readonly data: Record<'position' | 'normal' | 'look', number[]> = { position: [], normal: [], look: [] };
  readonly index: number[] = [];
  count = 0;

  add(sheet: Sheet, u: number, v: number, luck: number): void {
    const { at, normal } = spotOn(sheet, u, v);
    this.data.position.push(...at);
    this.data.normal.push(...normal);
    this.data.look.push(sheet.part, sheet.tone(u, v), luck);
    this.count++;
  }

  build(): Surface {
    const { position, normal, look } = this.data;
    return {
      position: new Float32Array(position),
      normal: new Float32Array(normal),
      look: new Float32Array(look),
      index: new Uint32Array(this.index),
    };
  }
}

/** The body as a surface. */
function buildSkin(): Surface {
  const builder = new Builder();
  for (const sheet of SHEETS) {
    const [columns, rows] = sheet.grid;
    const first = builder.count;
    for (let i = 0; i <= columns; i++) for (let j = 0; j <= rows; j++) builder.add(sheet, i / columns, j / rows, 0);
    for (let i = 0; i < columns; i++) {
      for (let j = 0; j < rows; j++) {
        const a = first + i * (rows + 1) + j;
        const b = a + rows + 1;
        builder.index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  return builder.build();
}

/** The same as dots, spread so evenly that it looks smooth. */
function buildDots(count: number): Surface {
  const builder = new Builder();
  const random = new Random(5);
  const sizes = SHEETS.map((sheet) => {
    // How much skin there is at each distance, so that every bit of it gets as many dots.
    const bins = 200;
    const sums = [0];
    for (let i = 0; i < bins; i++) {
      const u = (i + 0.5) / bins;
      const across = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].reduce((sum, v) => {
        const d = minus(sheet.at(u, v + 0.125), sheet.at(u, v));
        return sum + Math.hypot(d[1], d[2]);
      }, 0);
      const along = Math.abs(sheet.at((i + 1) / bins, 0.5)[0] - sheet.at(i / bins, 0.5)[0]) * (sheet.part === Part.body ? 1 : 0.31);
      sums.push(sums[i]! + across * along);
    }
    return sums;
  });
  const total = sizes.reduce((sum, sums) => sum + sums.at(-1)!, 0);
  SHEETS.forEach((sheet, k) => {
    const sums = sizes[k]!;
    const whole = sums.at(-1)!;
    const n = Math.round((count * whole) / total);
    const loose = 1.1 / Math.sqrt(n);
    for (let i = 0; i < n; i++) {
      // Two steps that never line up, which fills the sheet without clumps. A nudge hides the rows.
      const wanted = clamp(((i * 0.7548776662) % 1) + loose * (random.next() - 0.5)) * whole;
      let low = 0;
      let high = sums.length - 1;
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (sums[middle]! <= wanted) low = middle;
        else high = middle;
      }
      const u = (low + (wanted - sums[low]!) / (sums[high]! - sums[low]! || 1)) / (sums.length - 1);
      builder.add(sheet, u, (((i * 0.5698402911) % 1) + loose * (random.next() - 0.5) + 1) % 1, random.next());
    }
  });
  return builder.build();
}
