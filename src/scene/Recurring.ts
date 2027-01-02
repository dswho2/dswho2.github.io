import { lerp } from '../lib/math';

/** In seconds. */
type Range = readonly [min: number, max: number];

/** Decides when something happens by itself. Never at the same moment, so that it does not feel like a loop. */
export class Recurring {
  /** Seconds to go. */
  left: number;
  private readonly every: Range;

  constructor(first: Range, every: Range) {
    this.left = pick(first);
    this.every = every;
  }

  /** Call it only while the visitor could see it happen. True when it is time, which waits for a free moment. */
  step(dt: number, isFree: boolean): boolean {
    this.left -= dt;
    if (this.left > 0 || !isFree) return false;
    this.restart();
    return true;
  }

  /** It just happened. */
  restart(): void {
    this.left = pick(this.every);
  }
}

const pick = ([min, max]: Range): number => lerp(min, max, Math.random());
