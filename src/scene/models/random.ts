import { TAU } from '../../lib/math';

/** Seeded random numbers, so every visit draws exactly the same shapes. */
export class Random {
  private state: number;
  private spare: number | null = null;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** 0 to 1 (mulberry32). */
  next = (): number => {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /** Bell curve around 0 with a spread of 1 (Box-Muller). */
  gaussian = (): number => {
    if (this.spare !== null) {
      const value = this.spare;
      this.spare = null;
      return value;
    }
    const radius = Math.sqrt(-2 * Math.log(1 - this.next()));
    const angle = TAU * this.next();
    this.spare = radius * Math.sin(angle);
    return radius * Math.cos(angle);
  };

  /** -size to size. */
  spread = (size: number): number => (this.next() * 2 - 1) * size;

  angle = (): number => this.next() * TAU;

  sign = (): 1 | -1 => (this.next() < 0.5 ? -1 : 1);

  chance = (probability: number): boolean => this.next() < probability;

  pick = <T>(items: readonly T[]): T => items[(this.next() * items.length) | 0]!;

  /** 0 to count - 1 in random order. */
  permutation(count: number): Uint32Array {
    const order = Uint32Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = (this.next() * (i + 1)) | 0;
      const swap = order[i]!;
      order[i] = order[j]!;
      order[j] = swap;
    }
    return order;
  }
}
