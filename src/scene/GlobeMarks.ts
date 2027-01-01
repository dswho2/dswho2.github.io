import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3, type Matrix4 } from 'three';
import { clamp, lerp, TAU, toRadians } from '../lib/math';
import type { Line } from './data/codec';
import { GLOBE_RADIUS, toSphere, type Place } from './models/earth';
import fragmentShader from './shaders/marks.frag.glsl?raw';
import vertexShader from './shaders/marks.vert.glsl?raw';

const CAPACITY = 16_000;
/** With reduced motion time stands still. Then everything that waits for its moment is shown at once. */
const ALL_SHOWN = 100;
const SURFACE = GLOBE_RADIUS + 0.02;
type Tint = readonly [red: number, green: number, blue: number];

export const MARK_COLORS = { guess: [1, 0.48, 0.32], answer: [1, 0.95, 0.72], country: [1, 0.86, 0.5] } as const;

const onGlobe = (place: Place, radius: number) => new Vector3(...toSphere(place, radius));

/** What the game draws on the globe, in dots like the globe itself. All times are in seconds from now. */
export class GlobeMarks {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly uniforms = {
    time: { value: 0 },
    opacity: { value: 0 },
    pointSize: { value: 1 },
  };
  private readonly position = new BufferAttribute(new Float32Array(CAPACITY * 3), 3);
  private readonly tint = new BufferAttribute(new Float32Array(CAPACITY * 3), 3);
  private readonly timing = new BufferAttribute(new Float32Array(CAPACITY * 3), 3);
  private count = 0;
  private now = 0;

  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('tint', this.tint);
    geometry.setAttribute('timing', this.timing);
    geometry.setDrawRange(0, 0);
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.matrixAutoUpdate = false;
    this.points.renderOrder = 1;
  }

  clear(): void {
    this.count = 0;
    this.points.geometry.setDrawRange(0, 0);
  }

  /** A ring with a small beam of light standing in it. */
  pin(place: Place, tint: Tint, delay: number, size = 1): void {
    const center = onGlobe(place, 1);
    const east = new Vector3(0, 1, 0).cross(center).normalize();
    const north = center.clone().cross(east);
    const steps = Math.round(28 * size);
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * TAU;
      const spot = center.clone().multiplyScalar(SURFACE);
      spot.addScaledVector(east, Math.cos(angle) * 0.05).addScaledVector(north, Math.sin(angle) * 0.05);
      this.dot(spot, tint, delay + (i / steps) * 0.25, 1.75);
    }
    const height = 0.1 * size;
    const beam = Math.round(10 * size);
    for (let i = 0; i < beam; i++) {
      const up = i / beam;
      this.dot(onGlobe(place, SURFACE - 0.01 + height * up), tint, delay + up * 0.3, 2.6 - 1.3 * up, true);
    }
    this.dot(onGlobe(place, SURFACE + 0.01 + height), tint, delay + 0.3, 6);
    this.dot(onGlobe(place, SURFACE), tint, delay, 5);
    this.upload();
  }

  /** A flight of dots over the globe, along the shortest way. */
  arc(from: Place, to: Place, delay: number, duration: number): void {
    const a = onGlobe(from, 1);
    const b = onGlobe(to, 1);
    const angle = a.angleTo(b);
    const steps = Math.round(clamp(angle * 130, 14, 300));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const height = SURFACE + Math.sin(t * Math.PI) * Math.min(0.42, angle * 0.24);
      const spot = a.clone().multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(b, Math.sin(t * angle));
      const { guess, answer } = MARK_COLORS;
      const tint: Tint = [lerp(guess[0], answer[0], t), lerp(guess[1], answer[1], t), lerp(guess[2], answer[2], t)];
      this.dot(spot.normalize().multiplyScalar(height), tint, delay + t * duration, 2.4);
    }
    this.upload();
  }

  /** The border of a country, drawn outwards from a place in it. */
  outline(lines: readonly Line[], from: Place, delay: number, limit: number): void {
    const origin = onGlobe(from, 1);
    const segments: { a: Line[number]; b: Line[number]; start: number; length: number }[] = [];
    let total = 0;
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]!;
        const b = line[i]!;
        const length = Math.hypot((b[0] - a[0]) * Math.cos(toRadians(a[1])), b[1] - a[1]);
        segments.push({ a, b, start: total, length });
        total += length;
      }
    }
    const steps = Math.round(clamp(total / 0.3, 160, limit));
    let current = 0;
    for (let i = 0; i < steps; i++) {
      const distance = ((i + 0.5) / steps) * total;
      while (current < segments.length - 1 && segments[current + 1]!.start < distance) current++;
      const { a, b, start, length } = segments[current]!;
      const t = length ? clamp((distance - start) / length) : 0;
      const spot = onGlobe({ longitude: lerp(a[0], b[0], t), latitude: lerp(a[1], b[1], t) }, GLOBE_RADIUS + 0.012);
      this.dot(spot, MARK_COLORS.country, delay + Math.min(1.1, origin.angleTo(spot) * 2.2), 2);
    }
    this.upload();
  }

  update(transform: Matrix4, { time, still }: { time: number; still: boolean }, pointSize: number, opacity: number): void {
    this.points.matrix.copy(transform);
    this.now = time;
    this.uniforms.time.value = still ? time + ALL_SHOWN : time;
    this.uniforms.pointSize.value = pointSize;
    this.uniforms.opacity.value = opacity;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }

  private dot(spot: Vector3, tint: Tint, delay: number, size: number, twinkles = false): void {
    if (this.count === CAPACITY) return;
    const i = this.count++;
    this.position.setXYZ(i, spot.x, spot.y, spot.z);
    this.tint.setXYZ(i, ...tint);
    this.timing.setXYZ(i, this.now + delay, size, twinkles ? 1 : 0);
  }

  private upload(): void {
    this.points.geometry.setDrawRange(0, this.count);
    for (const attribute of [this.position, this.tint, this.timing]) attribute.needsUpdate = true;
  }
}
