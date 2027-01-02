import { clamp, wrapAngle } from '../../lib/math';
import type { Water } from './water';

/** From its middle to where the bow and the sides meet the water, as a part of its size. */
const LENGTH = 0.84;
const BEAM = 0.48;
const MAX_TILT = 0.5;
const STEP = 1 / 120; // seconds

/**
 * How quickly it answers to the water (radians per second) and how soon it comes to rest (1 stops dead, 0 never).
 * `follow` is how far it tips on a slope: 1 is as steep as the water.
 */
const HEAVE = { rate: 7.5, rest: 0.4 };
const PITCH = { rate: 3.6, rest: 0.24, follow: 1.28 };
const ROLL = { rate: 4.2, rest: 0.2, follow: 1.05 };

/** A mass on a spring: it lags behind, overshoots and settles. */
class Spring {
  value = 0;
  speed = 0;
  private readonly rate: number;
  private readonly rest: number;

  constructor({ rate, rest }: { rate: number; rest: number }) {
    this.rate = rate;
    this.rest = rest;
  }

  step(target: number, dt: number): void {
    this.speed += (this.rate * this.rate * (target - this.value) - 2 * this.rest * this.rate * this.speed) * dt;
    this.value += this.speed * dt;
  }

  settle(target: number): void {
    this.value = target;
    this.speed = 0;
  }
}

/** A small hull with weight. The water lifts it and tips it, but it takes time to follow. */
export class Floating {
  /** Height of its waterline, how far the bow points up, and how far it leans to its side. */
  readonly heave = new Spring(HEAVE);
  readonly pitch = new Spring(PITCH);
  readonly roll = new Spring(ROLL);
  /** Which way the bow points, seen from above. */
  heading = 0.3;
  turning = 0;
  private isLaunched = false;
  private readonly water: Water;

  constructor(water: Water) {
    this.water = water;
  }

  step(x: number, z: number, velocity: { x: number; z: number }, course: number | null, scale: number, dt: number): void {
    const { water } = this;
    const length = LENGTH * scale;
    const beam = BEAM * scale;
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    const at = (along: number, aside: number) => water.height(x + cos * along - sin * aside, z + sin * along + cos * aside);
    const bow = at(length, 0);
    const stern = at(-length, 0);
    const port = at(0, -beam);
    const starboard = at(0, beam);
    const level = (bow + stern + port + starboard + 2 * at(0, 0)) / 6;
    const climb = Math.atan2(bow - stern, 2 * length);
    const sideways = velocity.z * cos - velocity.x * sin;
    // It leans out of a turn and away from a push from the side.
    const lean = Math.atan2(starboard - port, 2 * beam) + clamp(sideways * 0.12 + this.turning * 0.16, -0.2, 0.2);

    if (!this.isLaunched || dt === 0) {
      this.isLaunched = true;
      this.heave.settle(level);
      this.pitch.settle(climb);
      this.roll.settle(lean);
      return;
    }

    // The bow is pushed aside by whichever wave passes under it.
    const swerve = (at(length, beam) - at(length, -beam) - at(-length, beam) + at(-length, -beam)) / beam;
    let turn = -swerve * 0.5 - this.turning * 1.1;
    if (course !== null) {
      // Bow and stern are alike, so it takes the shorter way round.
      const half = wrapAngle(2 * (course - this.heading)) / 2;
      turn += clamp(half, -0.8, 0.8) * 0.5;
    }
    // Seen from the front it is only a sliver, so it turns back before that.
    const aside = wrapAngle(2 * this.heading) / 2;
    turn -= (aside - clamp(aside, -0.4, 0.4)) * 2.2;
    this.turning += turn * dt;
    this.heading += this.turning * dt;

    for (let left = dt; left > 1e-5; left -= STEP) {
      const step = Math.min(STEP, left);
      this.heave.step(level, step);
      this.pitch.step(clamp(climb * PITCH.follow, -MAX_TILT, MAX_TILT), step);
      this.roll.step(clamp(lean * ROLL.follow, -MAX_TILT, MAX_TILT), step);
    }
  }
}
