import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  Vector3,
  type IUniform,
  type Matrix4,
  type Texture,
} from 'three';
import fragmentShader from '../shaders/holeDots.frag.glsl?raw';
import vertexShader from '../shaders/holeDots.vert.glsl?raw';
import { HOLE_DEFINES } from './constants';
import type { HoleParts } from './build';

export interface DiscState {
  transform: Matrix4;
  /** Half the width of the grown hole's shadow on the canvas, in pixels. */
  shadow: number;
  size: number;
  time: number;
  pointSize: number;
  strength: number;
  /** How much of its final mass the hole has. Everything about it scales with that. */
  mass: number;
  birth: number;
  drain: number;
  /** The way it turns. -1 is clockwise. */
  way: number;
}

/** Half the shadow's width, in dots, from which on they have room. */
const CALM = 50;

/**
 * The glowing disc around the black hole, in dots. Where they are and how they glow comes from NASA's picture
 * (Goddard Space Flight Center / Jeremy Schnittman). Each dot then goes around the hole as the gas at its place would
 * seem to, with its light bent on the way.
 */
export class HoleDots {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly uniforms;

  /** `gain` makes up for having fewer dots on small screens. */
  constructor(lens: IUniform<Texture | null>, dots: HoleParts['dots'], gain: number) {
    this.uniforms = {
      lens,
      center: { value: new Vector3() },
      size: { value: 1 },
      time: { value: 0 },
      strength: { value: 0 },
      mass: { value: 0 },
      birth: { value: 0 },
      drain: { value: 0 },
      way: { value: -1 },
      pointSize: { value: 1 },
      crowd: { value: 1 },
      gain: { value: gain },
    };
    const geometry = new BufferGeometry();
    for (const [name, values] of Object.entries(dots)) geometry.setAttribute(name, new BufferAttribute(values, 3));
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        defines: HOLE_DEFINES,
        vertexShader,
        fragmentShader,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  update({ transform, shadow, ...values }: DiscState): void {
    const { uniforms } = this;
    uniforms.center.value.setFromMatrixPosition(transform);
    for (const [name, value] of Object.entries(values)) uniforms[name as keyof typeof values].value = value;
    // Where it is small the dots lie on top of each other, so each gives less light.
    uniforms.crowd.value = Math.min(1, ((shadow * (0.35 + 0.65 * values.mass)) / values.pointSize / CALM) ** 2);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
