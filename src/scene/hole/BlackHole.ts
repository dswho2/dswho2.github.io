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
import { ramp } from '../../lib/math';
import type { Layer } from '../Layer';
import glowFragmentShader from '../shaders/holeGlow.frag.glsl?raw';
import glowVertexShader from '../shaders/holeGlow.vert.glsl?raw';
import lightFragmentShader from '../shaders/holeLight.frag.glsl?raw';
import lightVertexShader from '../shaders/holeLight.vert.glsl?raw';
import type { Frame, StageContext } from '../stages/Stage';
import type { Turntable } from '../Turntable';
import { craft } from '../workshop/craft';
import { readPicture } from '../workshop/readPicture';
import { SHADOW } from './constants';
import crabUrl from './crab.webp?url';
import { createRemnant } from './createRemnant';
import pictureUrl from './hole.webp?url';
import { HoleDots } from './HoleDots';
import { createLens } from './createLens';
import { momentAt, type Moment } from './story';

const DOTS = 170_000;
/** Turning the galaxy this fast, or this far in one go, is too much for it. */
const QUICK = 1.3; // radians per second
const TURNS = 3; // radians
/** A press on an arrow counts as this much. Five quick ones are too much. */
const PRESS = 0.75; // radians
/** Turning is forgotten at this rate. */
const FORGET = 0.4; // radians per second

/**
 * Spin the galaxy too hard, and its middle gives in. It falls together into a black hole, and a supernova brings it back.
 * Now and then that happens by itself.
 */
export class BlackHole {
  readonly object = new Group();
  /** The debris of the supernova, for the shader that draws the galaxy. */
  readonly debris: IUniform<Texture | null> = { value: null };
  readonly debrisColor: IUniform<Texture | null> = { value: null };
  /** How light bends around it. */
  private readonly lens: IUniform<Texture | null> = { value: null };

  private readonly layer: Layer;
  private readonly glow = createPlane(glowVertexShader, glowFragmentShader, { center: new Vector3(), shadow: 1, strength: 0 });
  private readonly light = createPlane(lightVertexShader, lightFragmentShader, { center: new Vector3(), radius: 1, strength: 0, heat: 0, shadow: 0 });
  private disc: HoleDots | null = null;
  private context: StageContext | null = null;
  private isRequested = false;
  private isWanted = false;
  private start: number | null = null;
  private moment: Moment = momentAt(0);
  /** The way the galaxy was last turned. -1 is clockwise, which is how it drifts by itself. */
  private way = -1;
  private turned = 0;
  private lastTurn = 0;

  constructor(layer: Layer) {
    this.layer = layer;
    this.object.add(this.light, this.glow);
  }

  /** True while it has taken the place of the galaxy. */
  get isOpen(): boolean {
    return this.start !== null && this.moment.isOpen;
  }

  /** How much there is of the dust between the stars. */
  get haze(): number {
    return this.start === null ? 1 : this.moment.haze;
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

  /** The galaxy was turned on to another project. Turning on is clockwise. */
  pressed(direction: 1 | -1): void {
    this.load();
    if (this.start !== null) return;
    this.turned += PRESS;
    this.way = -direction;
  }

  /** The galaxy was let go, still turning this fast. */
  thrown(speed: number): void {
    if (Math.abs(speed) > QUICK) this.isWanted = true;
  }

  /** Called before the galaxy is placed. */
  advance({ time, dt, still }: Frame, turntable: Turntable): void {
    const moved = turntable.targetX - this.lastTurn;
    this.lastTurn = turntable.targetX;
    if (still) return this.end();
    if (this.start === null) {
      if (turntable.isHeld && moved) this.way = Math.sign(moved);
      this.turned = Math.max(0, this.turned + (turntable.isHeld ? Math.abs(moved) : 0) - dt * FORGET);
      if (this.turned > TURNS) this.isWanted = true;
      if (!this.isWanted || !this.disc) return;
      this.start = time;
      this.layer.swirl = this.way;
    }
    this.moment = momentAt(time - this.start);
    if (this.moment.isOver) return this.end();
    const { infall, press, birth, drain, nova } = this.moment;
    Object.assign(this.layer, { isFalling: true, infall, press, birth, drain, nova });
  }

  /** Called once the camera is in place. `presence` is how much of the screen belongs to the galaxy. */
  draw({ time, viewport }: Frame, camera: PerspectiveCamera, pointSize: number, presence: number): void {
    const { disc, glow, light, moment } = this;
    this.object.visible = this.start !== null && presence > 0;
    if (!this.object.visible || !disc) return;
    const { transform } = this.layer;
    const { birth, mass, drain, nova } = moment;
    const size = SCRATCH.setFromMatrixColumn(transform, 0).length();
    const middle = SCRATCH.setFromMatrixPosition(transform).project(camera).y;
    const top = SCRATCH.setFromMatrixPosition(transform).setY(SCRATCH.y + SHADOW * size).project(camera).y;
    const shadow = ((top - middle) / 2) * viewport.height;

    disc.points.visible = glow.visible = birth > 0 && nova === 0 && mass > 0;
    disc.update({ transform, size, time, pointSize, shadow, mass, birth, drain, strength: presence, way: this.layer.swirl });
    glow.material.uniforms.center!.value.setFromMatrixPosition(transform);
    glow.material.uniforms.shadow!.value = SHADOW * size * Math.max(mass, 0.01);
    glow.material.uniforms.strength!.value = presence * ramp(0.1, 0.8, birth) * (1 - ramp(0.2, 0.9, drain));

    light.visible = moment.light.strength > 0.002;
    light.material.uniforms.center!.value.setFromMatrixPosition(transform);
    light.material.uniforms.strength!.value = presence * moment.light.strength;
    light.material.uniforms.radius!.value = moment.light.radius * size;
    light.material.uniforms.heat!.value = moment.light.heat;
    light.material.uniforms.shadow!.value = nova ? 0 : (SHADOW * mass) / moment.light.radius;
  }

  dispose(): void {
    this.disc?.dispose();
    for (const { value } of [this.lens, this.debris, this.debrisColor]) value?.dispose();
    for (const { geometry, material } of [this.glow, this.light]) {
      geometry.dispose();
      material.dispose();
    }
  }

  private end(): void {
    this.start = null;
    this.isWanted = false;
    this.turned = 0;
    this.way = -1;
    this.layer.isFalling = false;
  }

  private async build(context: StageContext): Promise<void> {
    const count = Math.round(DOTS * context.detail);
    const [{ lens, dots }, remnant] = await Promise.all([
      readPicture(pictureUrl).then((picture) => craft('hole', { picture, count })),
      readPicture(crabUrl).then((picture) => craft('remnant', { picture })),
    ]);
    const debris = createRemnant(remnant);
    this.debris.value = debris.places;
    this.debrisColor.value = debris.colors;
    this.lens.value = createLens(lens);
    const disc = new HoleDots(this.lens, dots, context.detail ** -0.5);
    this.object.add(disc.points);
    await context.prepare(this.object);
    this.disc = disc;
  }
}

type Plane = Mesh<PlaneGeometry, ShaderMaterial>;

/** A flat light that faces the camera. */
function createPlane(vertexShader: string, fragmentShader: string, values: Record<string, unknown>): Plane {
  const material = new ShaderMaterial({
    uniforms: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { value }])),
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const plane = new Mesh(new PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  plane.renderOrder = 6;
  return plane;
}

const SCRATCH = new Vector3();
