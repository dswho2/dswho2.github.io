import { Vector3, Vector4, type Ray } from 'three';

export const MAX_RINGS = 12;
const RING_LIFE = 5; // seconds
/** Rings lower than this are wake. They go first when there are too many, and they do not push the boat. */
export const WAKE_HEIGHT = 0.2;
const FAR_EDGE = -15;

export interface Ring {
  x: number;
  z: number;
  height: number;
  start: number;
}

// The same formulas as in shaders/water.glsl.

export const swell = (x: number, z: number, t: number): number =>
  Math.sin(x * 0.42 + t * 0.55 + Math.sin(z * 0.3 + t * 0.2) * 1.3) * 0.75 + Math.sin(z * 0.75 - t * 0.5 + x * 0.25) * 0.38;

export const pointerRipple = (away: number, t: number): number =>
  0.2 * Math.cos(away * 2.4 - t * 2.6) * Math.exp(-away * away * 0.2);

export function ring(away: number, age: number): number {
  const front = away - 2.3 * age;
  return (Math.exp(-front * front * 1.5) * Math.cos(front * 4.2) * Math.exp(-age * 0.75)) / (1 + away * 0.3);
}

/** The sea as something to float on: it knows its height anywhere, and remembers splashes while they spread. */
export class Water {
  readonly uniforms = {
    seaPointer: { value: new Vector3() },
    rings: { value: Array.from({ length: MAX_RINGS }, () => new Vector4()) },
    ringCount: { value: 0 },
  };
  rings: Ring[] = [];
  private time = 0;

  step(time: number): void {
    this.time = time;
    this.rings = this.rings.filter(({ start }) => time - start < RING_LIFE);
    this.upload();
  }

  height(x: number, z: number): number {
    const { time } = this;
    const pointer = this.uniforms.seaPointer.value;
    let height = swell(x, z, time) + pointer.z * pointerRipple(Math.hypot(x - pointer.x, z - pointer.y), time);
    for (const r of this.rings) height += r.height * ring(Math.hypot(x - r.x, z - r.z), time - r.start);
    return height;
  }

  /** Starts a wave that spreads from this spot. */
  disturb(x: number, z: number, height: number): Ring {
    if (this.rings.length === MAX_RINGS) {
      const wake = this.rings.findIndex((r) => r.height < WAKE_HEIGHT);
      this.rings.splice(Math.max(0, wake), 1);
    }
    const started = { x, z, height, start: this.time };
    this.rings.push(started);
    this.upload();
    return started;
  }

  /** Where a line of sight meets the surface, or null when it passes over the horizon. */
  hit({ origin, direction }: Ray): { x: number; z: number } | null {
    if (direction.y > -0.02) return null;
    let x = 0;
    let z = 0;
    let level = 0;
    for (let i = 0; i < 4; i++) {
      const reach = (level - origin.y) / direction.y;
      x = origin.x + direction.x * reach;
      z = origin.z + direction.z * reach;
      if (reach <= 0 || z < FAR_EDGE) return null;
      level = this.height(x, z) * 0.8;
    }
    return { x, z };
  }

  private upload(): void {
    this.uniforms.ringCount.value = this.rings.length;
    this.rings.forEach((r, i) => this.uniforms.rings.value[i]!.set(r.x, r.z, r.start, r.height));
  }
}
