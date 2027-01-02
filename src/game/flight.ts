import { clamp, lerp, toDegrees, toRadians, wrapAngle } from '../lib/math';
import { toPlace, toSphere, type Place } from '../scene/models/earth';

/** How far before and behind the tip the view takes the average longitude of the line. Radians. */
const LOOK_AROUND = 0.9;
const STEPS = 128;

/** The line from a guess to the city: the shortest way over the globe, and when its tip gets where. */
export class Flight {
  /** Between both ends, in radians. */
  readonly angle: number;
  readonly to: Place;
  /** Seconds before the line starts. */
  readonly delay: number;
  readonly duration: number;
  private readonly start: Vector;
  private readonly end: Vector;
  /** In radians, along the way. Any average follows from two sums. */
  private readonly longitudes: readonly { at: number; sum: number }[];

  /** `duration` may depend on the angle between both ends, in radians. */
  constructor(from: Place, to: Place, delay: number, duration: (angle: number) => number) {
    this.to = to;
    this.start = toSphere(from, 1);
    this.end = toSphere(to, 1);
    const [a, b] = [this.start, this.end];
    this.angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
    this.delay = delay;
    this.duration = duration(this.angle);
    this.longitudes = this.addUpLongitudes();
  }

  get landing(): number {
    return this.delay + this.duration;
  }

  /** The place at a part of the way, from 0 to 1. */
  placeAt(progress: number): Place {
    if (this.angle < 1e-4) return this.to;
    const p = Math.sin((1 - progress) * this.angle);
    const q = Math.sin(progress * this.angle);
    const [x, y, z] = this.start.map((start, i) => start * p + this.end[i]! * q) as Vector;
    return toPlace({ x, y, z });
  }

  /** When the tip gets to a part of the way. It sets off gently and lands gently. */
  timeAt(progress: number): number {
    return this.delay + (Math.acos(1 - 2 * clamp(progress)) / Math.PI) * this.duration;
  }

  /** How much of the way is done. The reverse of `timeAt`. */
  progressAt(seconds: number): number {
    return (1 - Math.cos(Math.PI * clamp((seconds - this.delay) / this.duration))) / 2;
  }

  /**
   * Where to look to keep the tip in the middle. North stays up, so at a pole the globe would have to spin around in an
   * instant. The view spreads that turn over the way there and back, where the longitude hardly moves the tip.
   */
  viewAt(seconds: number): Place {
    const progress = this.progressAt(seconds);
    const tip = this.placeAt(progress);
    const reach = Math.min(LOOK_AROUND / Math.max(this.angle, LOOK_AROUND), progress, 1 - progress);
    if (reach < 1e-3) return tip;
    const sum = this.longitudesUntil(progress + reach) - this.longitudesUntil(progress - reach);
    return { latitude: tip.latitude, longitude: toDegrees(wrapAngle(sum / (2 * reach))) };
  }

  /** The longitude at each step without jumps from 180 to -180, and the sum of all up to there. */
  private addUpLongitudes(): { at: number; sum: number }[] {
    let at = toRadians(this.placeAt(0).longitude);
    let sum = 0;
    const longitudes = [{ at, sum }];
    for (let i = 1; i <= STEPS; i++) {
      const next = at + wrapAngle(toRadians(this.placeAt(i / STEPS).longitude) - at);
      sum += (at + next) / 2 / STEPS;
      at = next;
      longitudes.push({ at, sum });
    }
    return longitudes;
  }

  private longitudesUntil(progress: number): number {
    const step = Math.min(STEPS - 1, Math.floor(progress * STEPS));
    const from = this.longitudes[step]!;
    const part = progress * STEPS - step;
    // Exact between the steps too. Anything rougher shows as a jitter of the whole globe.
    return from.sum + ((from.at + lerp(from.at, this.longitudes[step + 1]!.at, part)) / 2) * (part / STEPS);
  }
}

type Vector = [x: number, y: number, z: number];
