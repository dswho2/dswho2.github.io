import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { TAU } from '../../lib/math';
import { GLOBE_RADIUS, toSphere, type Place } from '../../scene/models/earth';
import type { GlobeUniforms } from './GlobeMap';
import fragmentShader from './shaders/marks.frag.glsl?raw';
import vertexShader from './shaders/marks.vert.glsl?raw';

const RING = 0.05; // all lengths are in units of the scene, where the globe is 2.25
const BEAM = 0.1;
const LIFT = 0.006;

/** Small rings on the ground, each with a beam of light standing in it. */
export class Pins {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private dots: { ground: Vector3; offset: Vector3; tint: readonly number[]; timing: readonly number[] }[] = [];

  constructor(uniforms: GlobeUniforms, renderOrder: number) {
    const material = new ShaderMaterial({
      uniforms: { ...uniforms },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.points = new Points(new BufferGeometry(), material);
    this.points.frustumCulled = false;
    this.points.renderOrder = renderOrder;
  }

  add(place: Place, tint: readonly number[], time: number, size: number): void {
    const up = new Vector3(...toSphere(place, 1));
    const ground = up.clone().multiplyScalar(GLOBE_RADIUS + LIFT);
    const east = new Vector3(0, 1, 0).cross(up).normalize();
    const north = up.clone().cross(east);
    const dot = (offset: Vector3, delay: number, dotSize: number, twinkles = false) =>
      this.dots.push({ ground, offset, tint, timing: [time + delay, dotSize, twinkles ? 1 : 0] });

    const around = Math.round(28 * size);
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * TAU;
      const offset = new Vector3().addScaledVector(east, Math.cos(angle) * RING).addScaledVector(north, Math.sin(angle) * RING);
      dot(offset, (i / around) * 0.25, 2.8);
    }
    const along = Math.round(10 * size);
    for (let i = 0; i < along; i++) {
      const height = i / along;
      dot(up.clone().multiplyScalar(BEAM * size * height), height * 0.3, 4.2 - 2.1 * height, true);
    }
    dot(up.clone().multiplyScalar(BEAM * size + 0.02), 0.3, 9.5);
    dot(new Vector3(), 0, 8);
  }

  clear(): void {
    this.dots = [];
  }

  /** Sends what was added to the GPU. */
  upload(): void {
    const geometry = new BufferGeometry();
    const attribute = (values: number[][]) => new BufferAttribute(new Float32Array(values.flat()), 3);
    geometry.setAttribute('position', attribute(this.dots.map(({ ground }) => ground.toArray())));
    geometry.setAttribute('offset', attribute(this.dots.map(({ offset }) => offset.toArray())));
    geometry.setAttribute('tint', attribute(this.dots.map(({ tint }) => [...tint])));
    geometry.setAttribute('timing', attribute(this.dots.map(({ timing }) => [...timing])));
    this.points.geometry.dispose();
    this.points.geometry = geometry;
    this.points.visible = this.dots.length > 0;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
