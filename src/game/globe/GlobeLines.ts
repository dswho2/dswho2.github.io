import {
  BufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  ShaderMaterial,
  type Vector3Like,
} from 'three';
import { lerp, toRadians } from '../../lib/math';
import type { Line } from '../../scene/data/codec';
import { GLOBE_RADIUS, toSphere } from '../../scene/models/earth';
import type { GlobeUniforms } from './GlobeMap';
import fragmentShader from './shaders/line.frag.glsl?raw';
import vertexShader from './shaders/line.vert.glsl?raw';

const MAX_STEP = 1.5; // degrees, so that long straight borders follow the curve of the globe
const HEIGHT = GLOBE_RADIUS * 1.0008; // just off the surface
/** Marks a point that is not connected to the next one. */
const END = -1;

export interface LineStyle {
  color: readonly [red: number, green: number, blue: number];
  /** In CSS pixels. */
  width: number;
  /** How bright it stays once it has lit up, from 0 to 1. */
  rest: number;
}

/** Numbers per point: its position and the zoom at which it shows. Animated lines add color, width, time and rest. */
const PLAIN_SIZE = 4;
const ANIMATED_SIZE = 10;

/**
 * Lines of an even width on the screen, for shores and borders. Each piece between two points is a small rectangle that
 * the GPU places, so the same few corners are drawn thousands of times.
 */
export class GlobeLines {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly size: number;
  private points: number[] = [];

  constructor(uniforms: GlobeUniforms, { isAnimated, renderOrder }: { isAnimated: boolean; renderOrder: number }) {
    this.size = isAnimated ? ANIMATED_SIZE : PLAIN_SIZE;
    const material = new ShaderMaterial({
      uniforms: { ...uniforms },
      defines: isAnimated ? { ANIMATED: 1 } : {},
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(createCorners(), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
  }

  /** The number of pieces so far. */
  get count(): number {
    return Math.max(0, this.points.length / this.size - 1);
  }

  /** A line over the ground. `styleAt` gives the animated part of each point, from its place in the world. */
  trace(line: Line, zoom: number, styleAt?: (point: Vector3Like) => { style: LineStyle; time: number }): void {
    const add = (longitude: number, latitude: number, isLast: boolean) => {
      const [x, y, z] = toSphere({ latitude, longitude }, HEIGHT);
      const animated = styleAt?.({ x, y, z });
      this.add({ x, y, z }, isLast ? END : zoom, animated);
    };
    line.forEach(([x1, y1], i) => {
      const next = line[i + 1];
      if (!next) {
        add(x1, y1, true);
        return;
      }
      const [x2, y2] = next;
      if (isSeam(x1, y1, x2, y2)) {
        add(x1, y1, true);
        return;
      }
      const steps = Math.ceil(Math.hypot((x2 - x1) * Math.cos(toRadians(y1)), y2 - y1) / MAX_STEP) || 1;
      for (let step = 0; step < steps; step++) add(lerp(x1, x2, step / steps), lerp(y1, y2, step / steps), false);
    });
  }

  /** One point of a line. A `zoom` below 0 ends the line. */
  add({ x, y, z }: Vector3Like, zoom: number, animated?: { style: LineStyle; time: number }): void {
    this.points.push(x, y, z, zoom);
    if (animated) {
      const { style, time } = animated;
      this.points.push(...style.color, style.width, time, style.rest);
    }
  }

  clear(): void {
    this.points = [];
    this.mesh.geometry.instanceCount = 0;
  }

  /** Sends what was added to the GPU. */
  upload(): void {
    const geometry = createCorners();
    const { size } = this;
    if (this.count > 0) {
      const buffer = new InstancedInterleavedBuffer(new Float32Array(this.points), size);
      geometry.setAttribute('from', new InterleavedBufferAttribute(buffer, 4, 0));
      // Each point is the end of one piece and the start of the next, so both read the same numbers, one point apart.
      geometry.setAttribute('to', new InterleavedBufferAttribute(buffer, 4, size));
      if (size === ANIMATED_SIZE) {
        geometry.setAttribute('tint', new InterleavedBufferAttribute(buffer, 4, 4));
        geometry.setAttribute('timing', new InterleavedBufferAttribute(buffer, 2, 8));
        geometry.setAttribute('arrival', new InterleavedBufferAttribute(buffer, 1, size + 8));
      }
    }
    geometry.instanceCount = this.count;
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
  }

  /** Frees the points, for lines that never change after `upload`. */
  seal(): void {
    this.points = [];
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

function createCorners(): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  // How far along the piece, and on which side of it.
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = 0;
  return geometry;
}

/** The map is cut along the date line and under the south pole. Those cuts are not borders. */
const isSeam = (x1: number, y1: number, x2: number, y2: number) =>
  (Math.abs(x1) === 180 && Math.abs(x2) === 180) || (y1 < -89 && y2 < -89) || Math.abs(x1 - x2) > 180;
