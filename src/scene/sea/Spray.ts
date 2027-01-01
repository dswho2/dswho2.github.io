import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector4 } from 'three';
import { Random } from '../models/random';
import fragmentShader from '../shaders/spray.frag.glsl?raw';
import vertexShader from '../shaders/spray.vert.glsl?raw';

const BURSTS = 3;
const DROPS = 170;

/** A handful of dots thrown into the air by a splash. The last few splashes can overlap. */
export class Spray {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly uniforms = {
    bursts: { value: Array.from({ length: BURSTS }, () => new Vector4(0, 0, 0, -99)) },
    time: { value: 0 },
    pointSize: { value: 1 },
    opacity: { value: 1 },
  };
  private next = 0;

  constructor() {
    const random = new Random(5);
    const count = BURSTS * DROPS;
    const directions = Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 === 1 ? random.next() : random.spread(1)));
    const bursts = Float32Array.from({ length: count }, (_, i) => Math.floor(i / DROPS));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(directions, 3));
    geometry.setAttribute('burst', new BufferAttribute(bursts, 1));
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      defines: { BURSTS },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 1;
  }

  burst(x: number, y: number, z: number): void {
    this.uniforms.bursts.value[this.next]!.set(x, y, z, this.uniforms.time.value);
    this.next = (this.next + 1) % BURSTS;
  }

  update(time: number, pointSize: number, opacity: number): void {
    this.uniforms.time.value = time;
    this.uniforms.pointSize.value = pointSize;
    this.uniforms.opacity.value = opacity;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
