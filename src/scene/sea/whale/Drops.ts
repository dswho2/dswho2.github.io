import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial, type IUniform } from 'three';
import fragmentShader from '../../shaders/drops.frag.glsl?raw';
import vertexShader from '../../shaders/drops.vert.glsl?raw';

const MAX = 90000;
/** Against the size of the whale, about what it is for a real one. */
const GRAVITY = 2.5;

/** Water in the air. Every drop flies on its own, and is drawn out along its way. */
export class Drops {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly place = new Float32Array(MAX * 3);
  private readonly flight = new Float32Array(MAX * 3);
  /** Brightness, size. */
  private readonly look = new Float32Array(MAX * 2);
  private readonly age = new Float32Array(MAX);
  private readonly drag = new Float32Array(MAX);
  private readonly strength = new Float32Array(MAX);
  /** How high the sea is where a drop came from. */
  private readonly sea = new Float32Array(MAX);
  private count = 0;

  constructor(uniforms: Record<string, IUniform>) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.place, 3).setUsage(DynamicDrawUsage));
    geometry.setAttribute('flight', new BufferAttribute(this.flight, 3).setUsage(DynamicDrawUsage));
    geometry.setAttribute('look', new BufferAttribute(this.look, 2).setUsage(DynamicDrawUsage));
    this.points = new Points(geometry, new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }));
    this.points.frustumCulled = false;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }

  clear(): void {
    this.count = 0;
    this.points.geometry.setDrawRange(0, 0);
  }

  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, strength: number, size: number, drag: number, sea: number): void {
    if (this.count === MAX) return;
    const i = this.count++;
    this.place.set([x, y, z], i * 3);
    this.flight.set([vx, vy, vz], i * 3);
    this.look[i * 2 + 1] = size;
    this.strength[i] = strength;
    this.drag[i] = drag;
    this.age[i] = 0;
    this.sea[i] = sea;
  }

  step(dt: number): void {
    const { place, flight, look, age, drag, strength, sea } = this;
    for (let i = this.count - 1; i >= 0; i--) {
      const k = i * 3;
      const slow = Math.exp(-drag[i]! * dt);
      flight[k] = flight[k]! * slow;
      flight[k + 1] = flight[k + 1]! * slow - GRAVITY * dt;
      flight[k + 2] = flight[k + 2]! * slow;
      place[k] = place[k]! + flight[k]! * dt;
      place[k + 1] = place[k + 1]! + flight[k + 1]! * dt;
      place[k + 2] = place[k + 2]! + flight[k + 2]! * dt;
      age[i] = age[i]! + dt;
      const level = sea[i]!;
      if (place[k + 1]! < level - 0.12 || age[i]! > 4) {
        const last = --this.count;
        place.copyWithin(k, last * 3, last * 3 + 3);
        flight.copyWithin(k, last * 3, last * 3 + 3);
        look.copyWithin(i * 2, last * 2, last * 2 + 2);
        age[i] = age[last]!;
        drag[i] = drag[last]!;
        strength[i] = strength[last]!;
        sea[i] = sea[last]!;
        continue;
      }
      // It thins out as it falls, and sinks into the sea rather than being cut off.
      const near = Math.min(1, (place[k + 1]! - level + 0.12) * 6);
      look[i * 2] = strength[i]! * Math.min(1, age[i]! * 12) * Math.exp(-age[i]! * 0.55) * near;
    }
    const { geometry } = this.points;
    geometry.setDrawRange(0, this.count);
    for (const attribute of Object.values(geometry.attributes) as BufferAttribute[]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}
