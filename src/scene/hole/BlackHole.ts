import {
  AdditiveBlending,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type IUniform,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import { clamp, ramp } from '../../lib/math';
import type { Layer } from '../Layer';
import fragmentShader from '../shaders/holeGlow.frag.glsl?raw';
import vertexShader from '../shaders/holeGlow.vert.glsl?raw';
import type { Frame, StageContext } from '../stages/Stage';
import type { Turntable } from '../Turntable';
import { craft } from '../workshop/craft';
import { readPicture } from '../workshop/readPicture';
import { SHADOW } from './constants';
import pictureUrl from './hole.webp?url';
import { HoleDots } from './HoleDots';
import { createLens } from './createLens';

const DOTS = 170_000;
/** Turning the galaxy this fast, or this far in one go, is too much for it. */
const QUICK = 1.3; // radians per second
const TURNS = 3; // radians
/** A press on an arrow counts as this much. Five quick ones are too much. */
const PRESS = 0.75; // radians
/** Turning is forgotten at this rate. */
const FORGET = 0.4; // radians per second
// Seconds.
const FALL = 2.6;
/** From the start of the fall. */
const STAY = 4.6;
const BURST = 1.5;
/** Labels come back this long after the hole starts to give way. */
const LABELS = 0.5;

/**
 * Spin the galaxy too hard, and its middle gives in. Everything falls into a black hole, and bursts out again.
 * Now and then that happens by itself.
 */
export class BlackHole {
  readonly object = new Group();
  /** How light bends around it, for the shader that lets the galaxy fall in. */
  readonly lens: IUniform<Texture | null> = { value: null };

  private readonly layer: Layer;
  private readonly glow = createGlow();
  private disc: HoleDots | null = null;
  private context: StageContext | null = null;
  private isRequested = false;
  private isWanted = false;
  private start: number | null = null;
  private age = 0;
  private turned = 0;
  private lastTurn = 0;

  constructor(layer: Layer) {
    this.layer = layer;
    this.object.add(this.glow);
  }

  /** True while it has taken the place of the galaxy. */
  get isOpen(): boolean {
    return this.start !== null && this.age < STAY + LABELS;
  }

  connect(context: StageContext): void {
    this.context = context;
  }

  /** Gets it ready, once someone is about to see it. */
  load(): void {
    if (this.isRequested || !this.context) return;
    this.isRequested = true;
    this.build(this.context).catch((error: unknown) => console.error('Could not draw the black hole.', error));
  }

  get isHappening(): boolean {
    return this.start !== null;
  }

  /** Lets the galaxy fall in, if everything is ready. */
  summon(): void {
    if (this.disc) this.isWanted = true;
  }

  /** The galaxy was turned on to another project. */
  pressed(): void {
    this.load();
    if (this.start === null) this.turned += PRESS;
  }

  /** The galaxy was let go, still turning this fast. */
  thrown(speed: number): void {
    if (Math.abs(speed) > QUICK) this.isWanted = true;
  }

  /** Called before the galaxy is placed. */
  advance({ time, dt, still }: Frame, turntable: Turntable): void {
    const moved = Math.abs(turntable.targetX - this.lastTurn);
    this.lastTurn = turntable.targetX;
    if (still) return this.end();
    if (this.start === null) {
      this.turned = Math.max(0, this.turned + (turntable.isHeld ? moved : 0) - dt * FORGET);
      if (this.turned > TURNS) this.isWanted = true;
      if (!this.isWanted || !this.disc) return;
      this.start = time;
    }
    this.age = time - this.start;
    if (this.age > STAY + BURST) return this.end();
    const left = this.age - STAY;
    // At the end everything is flung outwards, and comes back to where it was.
    this.layer.collapse =
      left < 0 ? ramp(0, FALL, this.age) : 1 - ramp(0, 0.5, left) - 0.55 * ramp(0.4, 0.6, left) * (1 - ramp(0.6, BURST, left));
  }

  /** Called once the camera is in place. `presence` is how much of the screen belongs to the galaxy. */
  draw({ time, viewport }: Frame, camera: PerspectiveCamera, pointSize: number, presence: number): void {
    const { transform, collapse } = this.layer;
    const strength = presence * ramp(0.62, 1, collapse);
    const glow = presence * clamp((collapse - 0.55) * 2.5);
    this.object.visible = this.start !== null && Math.max(strength, glow) > 0;
    if (!this.object.visible || !this.disc) return;
    const size = SCRATCH.setFromMatrixColumn(transform, 0).length();
    const middle = SCRATCH.setFromMatrixPosition(transform).project(camera).y;
    const top = SCRATCH.setFromMatrixPosition(transform).setY(SCRATCH.y + SHADOW * size).project(camera).y;
    const shadow = ((top - middle) / 2) * viewport.height;
    this.disc.points.visible = strength > 0;
    this.disc.update(transform, size, time, strength, pointSize, shadow);
    const { uniforms } = this.glow.material;
    uniforms.center!.value.setFromMatrixPosition(transform);
    uniforms.shadow!.value = SHADOW * size;
    uniforms.strength!.value = glow;
  }

  dispose(): void {
    this.disc?.dispose();
    this.lens.value?.dispose();
    this.glow.geometry.dispose();
    this.glow.material.dispose();
  }

  private end(): void {
    this.start = null;
    this.isWanted = false;
    this.turned = 0;
    this.layer.collapse = 0;
  }

  private async build(context: StageContext): Promise<void> {
    const count = Math.round(DOTS * context.detail);
    const { lens, dots } = await craft('hole', { picture: await readPicture(pictureUrl), count });
    this.lens.value = createLens(lens);
    const disc = new HoleDots(this.lens, dots, context.detail ** -0.5);
    this.object.add(disc.points);
    await context.prepare(this.object);
    this.disc = disc;
  }
}

/** The bloom of a lens that looks into something very bright. */
function createGlow(): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    uniforms: { center: { value: new Vector3() }, shadow: { value: 1 }, strength: { value: 0 } },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const glow = new Mesh(new PlaneGeometry(2, 2), material);
  glow.frustumCulled = false;
  glow.renderOrder = 6;
  return glow;
}

const SCRATCH = new Vector3();
