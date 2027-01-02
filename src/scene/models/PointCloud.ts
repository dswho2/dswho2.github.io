import type { Rgb } from './color';
import { Random } from './random';

/** What a point does on its own once it is in place. The vertex shader reads the same numbers. */
export const Behavior = { still: 0, disc: 1, snow: 2, mist: 3, water: 4, border: 5, bulge: 6 } as const;
export type Behavior = (typeof Behavior)[keyof typeof Behavior];

/** Positions are stored as 16-bit fractions of this distance, which halves the memory of full floats. */
export const POSITION_RANGE = 16;

/** Finished geometry, four values per point, ready to hand to the GPU. */
export interface PointModel {
  /** x, y, z, brightness, as fractions of POSITION_RANGE. */
  positions: Int16Array<ArrayBuffer>;
  /** red, green, blue, behavior. */
  colors: Uint8Array<ArrayBuffer>;
}

/** Two sort keys on x and z. Points with the same rank in two models travel a short way between them. */
export type Ordering = readonly [primary: (x: number, z: number) => number, secondary: (x: number, z: number) => number];

export const ACROSS: Ordering = [(x) => x, (_, z) => z];
export const AROUND: Ordering = [(x, z) => x * x + z * z, (x, z) => Math.atan2(z, x)];

const SCATTER_SEED = 7;

/** Collects points until it is full, then packs them. */
export class PointCloud {
  readonly capacity: number;
  readonly random: Random;
  private readonly points: Float32Array;
  private readonly tints: Uint8Array;
  private length = 0;

  constructor(capacity: number, seed: number) {
    this.capacity = capacity;
    this.random = new Random(seed);
    this.points = new Float32Array(capacity * 4);
    this.tints = new Uint8Array(capacity * 4);
  }

  get isFull(): boolean {
    return this.length >= this.capacity;
  }

  /** How many points a share of the whole cloud is. */
  share(fraction: number): number {
    return (this.capacity * fraction) | 0;
  }

  /** Points past the capacity are dropped. */
  add(x: number, y: number, z: number, brightness: number, color: Rgb, behavior: Behavior = Behavior.still): void {
    if (this.isFull) return;
    const i = this.length++ * 4;
    this.points[i] = x;
    this.points[i + 1] = y;
    this.points[i + 2] = z;
    this.points[i + 3] = brightness;
    this.tints[i] = color[0];
    this.tints[i + 1] = color[1];
    this.tints[i + 2] = color[2];
    this.tints[i + 3] = behavior;
  }

  /** Flips the model front to back, which reverses the way spiral arms wind. */
  mirror(): void {
    for (let i = 2; i < this.points.length; i += 4) this.points[i]! *= -1;
  }

  scale(factor: number): void {
    for (let i = 0; i < this.points.length; i++) if (i % 4 !== 3) this.points[i]! *= factor;
  }

  /** Lifts every brightness: `gain` scales it, `floor` is added on top. */
  brighten(gain: number, floor: number): void {
    for (let i = 3; i < this.points.length; i += 4) this.points[i] = this.points[i]! * gain + floor;
  }

  /**
   * Packs the cloud. With an ordering, points are matched to their neighbors in any other model packed the same way,
   * so a morph flows instead of scattering. The result is always stored in one shared random order, which lets the
   * renderer thin a model evenly by drawing fewer points.
   */
  pack(ordering?: Ordering): PointModel {
    if (!this.isFull) throw new Error(`Cloud has ${this.length} of ${this.capacity} points.`);
    const order = ordering ? this.sort(ordering) : this.random.permutation(this.capacity);
    const slots = new Random(SCATTER_SEED).permutation(this.capacity);
    const positions = new Int16Array(this.capacity * 4);
    const colors = new Uint8Array(this.capacity * 4);
    for (let i = 0; i < this.capacity; i++) {
      const from = order[i]! * 4;
      const to = slots[i]! * 4;
      for (let k = 0; k < 4; k++) {
        const fraction = Math.max(-1, Math.min(1, this.points[from + k]! / POSITION_RANGE));
        positions[to + k] = Math.round(fraction * 32767);
        colors[to + k] = this.tints[from + k]!;
      }
    }
    return { positions, colors };
  }

  private sort([primary, secondary]: Ordering): Uint32Array {
    const first = new Float32Array(this.capacity);
    const second = new Float32Array(this.capacity);
    for (let i = 0; i < this.capacity; i++) {
      const x = this.points[i * 4]!;
      const z = this.points[i * 4 + 2]!;
      first[i] = primary(x, z);
      second[i] = secondary(x, z);
    }
    const order = this.random.permutation(this.capacity).sort((a, b) => first[a]! - first[b]!);
    const band = Math.round(Math.sqrt(this.capacity));
    for (let start = 0; start < this.capacity; start += band) {
      order.subarray(start, start + band).sort((a, b) => second[a]! - second[b]!);
    }
    return order;
  }
}
