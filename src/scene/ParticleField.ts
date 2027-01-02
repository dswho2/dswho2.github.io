import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { UNITS_PER_YEAR, type Timeline } from '../lib/timeline';
import { HOLE_DEFINES } from './hole/constants';
import { GALAXY_DEFINES } from './models/galaxies/motion';
import { Form, Layer, type ModelAttributes } from './Layer';
import { POSITION_RANGE, type PointModel } from './models/PointCloud';
import { Random } from './models/random';
import { MAX_RINGS } from './sea/water';
import { withParts } from './shaders';
import fragmentShader from './shaders/particles.frag.glsl?raw';
import vertexShader from './shaders/particles.vert.glsl?raw';
import type { GalaxyStage } from './stages/GalaxyStage';
import type { SeaStage } from './stages/SeaStage';

/** The points themselves: one draw call that shows two layers and the flight between them. */
export class ParticleField {
  readonly count: number;
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  readonly uniforms;
  private readonly blank: ModelAttributes;
  /** Draws nothing. Rendering it once sends new models to the GPU before they are needed on screen. */
  private readonly warmUp: Points<BufferGeometry, ShaderMaterial>;

  constructor(side: number, timeline: Timeline, sea: SeaStage['uniforms'], { debris, debrisColor }: GalaxyStage['hole']) {
    this.count = side * side;
    this.uniforms = {
      time: { value: 0 },
      progress: { value: 0 },
      density: { value: 1 },
      pointSize: { value: 1 },
      from: { value: new Layer(Form.sea) },
      to: { value: new Layer(Form.sea) },
      highlight: { value: new Vector4() },
      rayOrigin: { value: new Vector3() },
      rayDirection: { value: new Vector3(0, 0, -1) },
      rayStrength: { value: 0 },
      ...sea,
      debris,
      debrisColor,
      seaLow: { value: new Color() },
      seaMiddle: { value: new Color() },
      seaHigh: { value: new Color() },
      canyonYear: { value: 0 },
      canyonReach: { value: 1 },
      canyonSpan: { value: new Vector2() },
      canyonStrata: { value: timeline.strata.map(() => new Vector3()) },
    };
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      defines: {
        ...HOLE_DEFINES,
        ...GALAXY_DEFINES,
        MAX_RINGS,
        STRATA: timeline.strata.length,
        UNITS_PER_YEAR: UNITS_PER_YEAR.toFixed(4),
        POSITION_RANGE: POSITION_RANGE.toFixed(1),
      },
      vertexShader: withParts(vertexShader),
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute('seed', new BufferAttribute(createSeeds(side), 4));
    geometry.setDrawRange(0, this.count);
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    const warmUpGeometry = new BufferGeometry();
    warmUpGeometry.setDrawRange(0, 0);
    this.warmUp = new Points(warmUpGeometry, material);
    this.warmUp.frustumCulled = false;
    this.warmUp.visible = false;
    this.points.add(this.warmUp);

    this.blank = this.prepare({
      positions: new Int16Array(this.count * 4),
      colors: new Uint8Array(this.count * 4),
    });
  }

  /** Wraps a model for the GPU and has it uploaded with the next frame. */
  prepare(model: PointModel): ModelAttributes {
    const attributes = {
      points: new BufferAttribute(model.positions, 4, true),
      colors: new BufferAttribute(model.colors, 4, true),
    };
    for (const attribute of Object.values(attributes)) {
      this.warmUp.geometry.setAttribute(`upload${attribute.id}`, attribute);
    }
    this.warmUp.visible = true;
    return attributes;
  }

  afterRender(): void {
    if (!this.warmUp.visible) return;
    this.warmUp.visible = false;
    for (const name of Object.keys(this.warmUp.geometry.attributes)) this.warmUp.geometry.deleteAttribute(name);
  }

  setLayers(from: Layer, to: Layer): void {
    this.uniforms.from.value = from;
    this.uniforms.to.value = to;
    this.bind('from', from);
    this.bind('to', to);
  }

  /** The points are stored in random order, so drawing fewer thins every shape evenly. */
  setShare(share: number): void {
    this.points.geometry.setDrawRange(0, Math.round(this.count * share));
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.warmUp.geometry.dispose();
    this.points.material.dispose();
  }

  private bind(slot: 'from' | 'to', layer: Layer): void {
    const a = layer.a ?? this.blank;
    const b = layer.b ?? a;
    this.setAttribute(`${slot}A`, a.points);
    this.setAttribute(`${slot}AColor`, a.colors);
    this.setAttribute(`${slot}B`, b.points);
    this.setAttribute(`${slot}BColor`, b.colors);
  }

  private setAttribute(name: string, attribute: BufferAttribute): void {
    const { geometry } = this.points;
    if (geometry.getAttribute(name) !== attribute) geometry.setAttribute(name, attribute);
  }
}

/** A jittered grid, in random order. */
function createSeeds(side: number): Float32Array {
  const random = new Random(3);
  const order = random.permutation(side * side);
  const seeds = new Float32Array(side * side * 4);
  order.forEach((cell, i) => {
    seeds[i * 4] = (((cell % side) + random.next() * 0.95) / side) * 2 - 1;
    seeds[i * 4 + 1] = ((Math.floor(cell / side) + random.next() * 0.95) / side) * 2 - 1;
    seeds[i * 4 + 2] = random.next();
    seeds[i * 4 + 3] = random.next();
  });
  return seeds;
}
