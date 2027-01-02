import { clamp, lerp, ramp } from '../../lib/math';
import { onGlobe, type Spot } from './pose';

/**
 * The tail is a line of joints. At rest it hangs over the edge of the globe. On top of that it plays moves traced from a
 * film of a real cat, in a random order, while the whole of it sweeps slowly from side to side and its end curls in and
 * out by itself. It is laid out as seen from the middle of the globe, because the curve would squeeze it.
 */
export const JOINTS = 48;
export const LENGTH = 490;
/** Half its width, the same everywhere. */
export const THICKNESS = 19;
const STEP = LENGTH / JOINTS;
/** This much of it, from the body on, keeps its shape when it curls up. */
const BASE = 105;

// Its middle line as drawn, hanging and curled in.
const HANG: readonly Spot[] = [
  [48.0, 347.1], [42.2, 363.8], [32.7, 378.8], [23.6, 394.0], [14.8, 409.4], [6.7, 425.2], [0.2, 441.7], [-4.4, 458.8],
  [-7.9, 476.2], [-10.8, 493.7], [-12.8, 511.3], [-14.0, 529.0], [-15.0, 546.7], [-17.5, 564.3], [-21.1, 581.6],
  [-26.3, 598.6], [-32.3, 615.3], [-39.2, 631.6], [-47.7, 647.2], [-57.4, 662.1], [-68.3, 676.0], [-80.6, 688.8],
  [-93.2, 701.3], [-106.7, 712.8], [-120.9, 723.4], [-135.5, 733.4], [-151.2, 741.7], [-167.8, 748.0], [-184.7, 753.2],
  [-201.9, 757.6], [-219.6, 758.7], [-237.1, 760.6], [-250.7, 771.8],
];
const HOOK: readonly Spot[] = [
  [27.4, 347.1], [25.1, 360.9], [21.4, 374.3], [15.9, 387.1], [10.8, 400.1], [6.9, 413.5], [5.0, 427.3], [4.6, 441.2],
  [5.3, 455.1], [8.1, 468.8], [12.5, 482.0], [18.7, 494.5], [26.0, 506.3], [35.3, 516.8], [45.3, 526.5], [56.0, 535.4],
  [67.0, 544.0], [79.5, 550.1], [93.0, 553.5], [106.7, 556.0], [120.6, 557.4], [134.5, 557.4], [148.4, 556.2],
  [160.1, 548.8], [170.0, 539.1], [179.3, 528.7], [184.7, 515.9], [185.9, 502.0], [185.9, 488.1], [184.8, 474.2],
  [181.5, 460.7], [178.2, 447.1], [177.9, 433.2],
];

/** The traced moves: pictures per move, and the places along the tail at which each picture says how far it is turned. */
const MOVES = [100, 144, 189, 243, 126, 130, 126, 109, 114, 124, 110, 115];
const PLACES = 24;
const PICTURES_PER_SECOND = 30;
/** What is stored, per radian. */
const UNITS = 5000;

type Range = readonly [min: number, max: number];
/** Angles in radians, times in seconds. */
const PAUSE: Range = [0.1, 0.9];
const WHOLE: Motion = { low: -0.5, high: 0.5, moving: [2.4, 3.4], resting: [0.1, 0.7] };
const TIP: Motion = { low: -0.95, high: 0.75, moving: [1.1, 2], resting: [0.2, 1.3] };
/** The loose end starts here. */
const TIP_START = 0.56;
/** It starts over after half an hour. */
const LOOP = 1800;

interface Motion {
  low: number;
  high: number;
  moving: Range;
  resting: Range;
}
interface Turn {
  start: number;
  seconds: number;
  from: number;
  to: number;
}
interface Play {
  start: number;
  move: number;
  pace: number;
  size: number;
}

export class Tail {
  /** For each joint: x, y and the direction to the next one. */
  readonly spine = new Float32Array((JOINTS + 1) * 3);
  private readonly moves: Int16Array;
  private readonly starts: number[] = [];
  private readonly rest: number[];
  private readonly root = onGlobe(HOOK[0]!);
  private readonly sweeps: Turn[];
  private readonly curls: Turn[];
  private readonly plays: Play[] = [];

  constructor(moves: Int16Array) {
    this.moves = moves;
    MOVES.reduce((start, pictures) => (this.starts.push(start), start + pictures), 0);
    const hook = soften(directions(HOOK));
    // The base is the same in both shapes.
    this.rest = soften(directions(HANG)).map((angle, i) => lerp(hook[i]!, angle, ramp(0.14, 0.5, i / JOINTS)));

    let n = 1;
    const plan = ({ low, high, moving, resting }: Motion): Turn[] => {
      const turns: Turn[] = [];
      let from = 0;
      let isUp = true;
      for (let start = 0; start < LOOP; n += 5) {
        const to = isUp ? between([high * 0.4, high], n) : between([low * 0.4, low], n);
        const seconds = between(moving, n + 1);
        turns.push({ start, seconds, from, to });
        start += seconds + between(resting, n + 2);
        from = to;
        // Now and then it goes on the same way.
        if (dice(n + 3) >= 0.08) isUp = !isUp;
      }
      return turns;
    };
    this.sweeps = plan(WHOLE);
    this.curls = plan(TIP);
    let last = -1;
    for (let start = 0.6; start < LOOP; n += 5) {
      let move = Math.floor(dice(n) * MOVES.length);
      if (move === last) move = (move + 1) % MOVES.length;
      last = move;
      const pace = between([0.93, 1.05], n + 1);
      this.plays.push({ start, move, pace, size: between([0.92, 1.04], n + 2) });
      start += MOVES[move]! / PICTURES_PER_SECOND / pace + between(PAUSE, n + 3);
    }
  }

  /** Lays it out for a moment. When it is still, it only hangs. */
  bend(seconds: number, isStill: boolean): void {
    const time = seconds % LOOP;
    const play = latest(this.plays, time);
    const picture = Math.max(0, time - play.start) * PICTURES_PER_SECOND * play.pace;
    const traced = (s: number, late: number) =>
      play.size * this.turnAt(play.move, picture - late * PICTURES_PER_SECOND, Math.max(0, (s - 0.06) / 0.94));
    // When the whole tail is curled up, its end has curled enough.
    const curled = Math.min(1, Math.abs(traced(1, 0)) / 3.4);

    let [x, y] = this.root;
    for (let i = 0; i <= JOINTS; i++) {
      const s = i / JOINTS;
      const end = Math.max(0, (s - TIP_START) / (1 - TIP_START));
      let turn = 0;
      if (!isStill) {
        // In the slow sweep, every part repeats what the part nearer to the body did a moment ago, only wider.
        turn = (0.26 * ramp(-0.06, 0.2, s) + 0.74 * s ** 1.3) * turned(this.sweeps, time - 0.9 * s);
        // The end comes a little later than the rest, and bends more than in the film, where it is partly turned away.
        const now = traced(s, 0.22 * end * end);
        turn += ramp(-0.08, 0.1, s) * now;
        if (end) {
          turn += 0.55 * (1 - 0.8 * curled) * end * (now - traced(Math.max(TIP_START, s - 0.2), 0));
          turn += (1 - 0.6 * curled) * 1.25 * end ** 1.6 * turned(this.curls, time - 0.35 * end);
        }
      }
      const angle = this.rest[i]! + turn;
      this.spine.set([x, y, angle], i * 3);
      x += Math.cos(angle) * STEP;
      y += Math.sin(angle) * STEP;
    }
  }

  /** Whether a point, seen from the middle of the globe, is on the tail or this close to it. */
  covers([x, y]: Spot, margin: number): boolean {
    for (let i = 0; i < this.spine.length; i += 3) {
      if (Math.hypot(x - this.spine[i]!, y - this.spine[i + 1]!) < THICKNESS + margin) return true;
    }
    return false;
  }

  /** How far the tail is turned from rest in a move, at a picture and a place from body (0) to tip (1). */
  private turnAt(move: number, picture: number, place: number): number {
    const pictures = MOVES[move]!;
    if (picture <= 0 || picture >= pictures - 1) return 0;
    const at = (i: number, p: number) => this.moves[(this.starts[move]! + clamp(i, 0, pictures - 1)) * PLACES + p]! / UNITS;
    const i = Math.floor(picture);
    const column = (k: number) => {
      const p = clamp(k, 0, PLACES - 1);
      return spline(at(i - 1, p), at(i, p), at(i + 1, p), at(i + 2, p), picture - i);
    };
    const p = clamp(place * PLACES - 0.5, 0, PLACES - 1);
    const k = Math.min(PLACES - 2, Math.floor(p));
    return spline(column(k - 1), column(k), column(k + 1), column(k + 2), p - k);
  }
}

/** The direction at every joint of a drawn line. The part after the base is stretched to the length of the tail. */
function directions(line: readonly Spot[]): number[] {
  const points = line.map(onGlobe);
  const reached = [0];
  for (let i = 1; i < points.length; i++) {
    reached.push(reached[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
  }
  const total = reached.at(-1)!;
  const at = (length: number): Spot => {
    const l = clamp(length, 0, total);
    let i = 1;
    while (i < reached.length - 1 && reached[i]! < l) i++;
    const t = (l - reached[i - 1]!) / (reached[i]! - reached[i - 1]!);
    return [lerp(points[i - 1]![0], points[i]![0], t), lerp(points[i - 1]![1], points[i]![1], t)];
  };
  let last: number | null = null;
  return Array.from({ length: JOINTS + 1 }, (_, i) => {
    const l = i * STEP;
    const middle = l < BASE ? l : BASE + ((l - BASE) / (LENGTH - BASE)) * (total - BASE);
    const [ax, ay] = at(middle - 22);
    const [bx, by] = at(middle + 22);
    let angle = Math.atan2(by - ay, bx - ax);
    // Without full turns in between.
    if (last !== null) angle -= Math.PI * 2 * Math.round((angle - last) / (Math.PI * 2));
    last = angle;
    return angle;
  });
}

/** Evens out a row of angles, and keeps going the same way beyond its ends. */
function soften(angles: readonly number[]): number[] {
  const end = angles.length - 1;
  return angles.map((_, i) => {
    let sum = 0;
    let weights = 0;
    for (let j = -9; j <= 9; j++) {
      const k = i + j;
      const weight = Math.exp((-j * j) / 18);
      const angle = k < 0 ? 2 * angles[0]! - angles[-k]! : k > end ? 2 * angles[end]! - angles[2 * end - k]! : angles[k]!;
      sum += weight * angle;
      weights += weight;
    }
    return sum / weights;
  });
}

/** The same random number for the same n, 0 to 1. */
function dice(n: number): number {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
}
const between = ([min, max]: Range, n: number): number => lerp(min, max, dice(n));

const spline = (a: number, b: number, c: number, d: number, t: number): number =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** The last one that has started. */
function latest<T extends { start: number }>(list: readonly T[], time: number): T {
  let low = 0;
  let high = list.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (list[middle]!.start <= time) low = middle;
    else high = middle - 1;
  }
  return list[low]!;
}

/** A muscle moving something from rest to rest: it starts gently and takes its time to arrive. */
function ease(x: number): number {
  const u = 1 - (1 - clamp(x)) ** 1.2;
  return u * u * u * (10 - 15 * u + 6 * u * u);
}

function turned(turns: readonly Turn[], time: number): number {
  if (time < 0) return 0;
  const { start, seconds, from, to } = latest(turns, time);
  return lerp(from, to, ease((time - start) / seconds));
}
