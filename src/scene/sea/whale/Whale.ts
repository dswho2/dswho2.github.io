import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
} from 'three';
import { clamp, damping, lerp, ramp, toRadians } from '../../../lib/math';
import { Random } from '../../models/random';
import fragmentShader from '../../shaders/whale.frag.glsl?raw';
import vertexShader from '../../shaders/whale.vert.glsl?raw';
import type { Frame, StageContext } from '../../stages/Stage';
import { craft } from '../../workshop/craft';
import type { Ring, Water } from '../water';
import { Drops } from './Drops';
import { LANDS, poseAt, STEPS, type Pose } from './motion';
import { FIN_ROOT, type Surface } from './shape';

const LENGTH = 4.5;
/** Where it comes up. */
const PLACE = { landscape: -1.55, portrait: -0.75 } as const;
const Z = 0.9;
const HEADING = new Vector3(0.985, 0, 0.17).normalize();
const UP = new Vector3(0, 1, 0);
const ACROSS = new Vector3().crossVectors(HEADING, UP);
/** It comes after this many splashes, within this many seconds. */
const SPLASHES = 5;
const WITHIN = 2.4;
/** Seconds, from before its nose comes out until the last drops are down. */
const FIRST = -0.45;
const LAST = 7;
const DOTS = 64_000;
/** The waves it makes: when, how far ahead of where it came up, in its own lengths, and how high. Falling in, it first presses the sea down. */
const WAVES = [
  [-0.3, 0, 0.5],
  [0.05, 0, 0.9],
  [0.7, 0.02, 0.6],
  [1.3, 0.05, 0.4],
  [LANDS - 0.2, 0.62, -0.9],
  [LANDS, 0.38, -1.7],
  [LANDS + 0.12, 0.15, -0.8],
  [LANDS + 0.85, 0.5, 1],
  [LANDS + 1.5, 0.45, 0.6],
  [LANDS + 2.2, 0.45, 0.35],
] as const;

/** Splash the sea five times, and a humpback whale leaps out of it. Now and then it comes by itself. */
export class Whale {
  readonly object = new Group();
  /** How much of the sky it needs, from 0 to 1. */
  reach = 0;

  private readonly water: Water;
  private readonly uniforms = {
    pointSize: { value: 1 },
    spine: { value: new Float32Array((STEPS + 1) * 4) },
    origin: { value: new Vector3() },
    heading: { value: HEADING },
    across: { value: ACROSS },
    roll: { value: 0 },
    fins: { value: new Vector3() },
    level: { value: 0 },
    fade: { value: 0 },
    pixels: { value: 1 },
  };
  private readonly random = new Random(11);
  /** Lines along which the water runs off, as places on the body. */
  private readonly runnels = Array.from({ length: 150 }, () => ({
    s: this.random.next() ** 0.8 * 0.72,
    angle: (this.random.next() * 2 - 1) * Math.PI,
    strength: 0.25 + this.random.next() ** 2,
  }));
  private context: StageContext | null = null;
  private isRequested = false;
  private isWanted = false;
  private drops: Drops | null = null;
  /** How many drops there are, compared to a large screen. */
  private detail = 1;
  private pose: Pose = poseAt(0);
  private before: Pose = poseAt(0);
  private start: number | null = null;
  private splashes: number[] = [];
  private time = 0;
  private waves = 0;
  /** The waves with white water on them. */
  private surf: Ring[] = [];
  private level = 0;
  private x: number = PLACE.landscape;
  private owed = 0;

  constructor(water: Water) {
    this.water = water;
  }

  connect(context: StageContext): void {
    this.context = context;
    this.detail = context.detail;
  }

  get isOut(): boolean {
    return this.start !== null;
  }

  get isReady(): boolean {
    return this.drops !== null;
  }

  /** Gets it ready, once someone is about to see it. */
  load(): void {
    if (this.isRequested || !this.context) return;
    this.isRequested = true;
    this.build(this.context).catch((error: unknown) => console.error('Could not draw the whale.', error));
  }

  /** Lets it leap. */
  summon(): void {
    this.isWanted = true;
  }

  /** The visitor splashed the sea. */
  splash(): void {
    this.load();
    if (this.start !== null) return;
    this.splashes = [...this.splashes.filter((at) => this.time - at < WITHIN), this.time];
    if (this.splashes.length >= SPLASHES) this.isWanted = true;
  }

  /** Called once the camera is in place. `presence` is how much of the screen belongs to the sea. */
  update({ time, dt, still, viewport }: Frame, camera: PerspectiveCamera, pointSize: number, presence: number): void {
    this.time = time;
    this.object.visible = false;
    if (still) return this.leave();
    if (this.start === null) {
      if (!this.isWanted || !this.drops) return;
      this.x = PLACE[viewport.orientation];
      this.enter(this.drops);
    }
    const t = FIRST + time - this.start!;
    if (t > LAST) return this.leave();
    this.object.visible = presence > 0;
    this.reach = ramp(0, 0.9, t) * (1 - ramp(LANDS + 0.9, LANDS + 2.6, t));

    const wanted = clamp(this.surface(t < LANDS ? 0.05 : 0.3), -0.45, 0.25);
    this.level = lerp(this.level, wanted, damping(2.5, dt));
    [this.pose, this.before] = [this.before, this.pose];
    poseAt(t, this.pose);
    poseAt(t - Math.max(dt, 0.001), this.before);

    const { uniforms, pose } = this;
    uniforms.pointSize.value = pointSize;
    uniforms.spine.value = pose.spine;
    uniforms.origin.value.set(this.x, this.level, Z);
    uniforms.roll.value = pose.roll;
    uniforms.fins.value.set(pose.nearFin, pose.farFin, pose.lift);
    uniforms.level.value = this.level;
    uniforms.fade.value = presence;
    uniforms.pixels.value = (viewport.height * viewport.pixelRatio * 0.5) / Math.tan(toRadians(camera.fov / 2));

    if (this.drops) {
      this.pour(this.drops, t, dt);
      this.drops.step(dt);
    }
    while (this.waves < WAVES.length && t > WAVES[this.waves]![0]) {
      const [, ahead, height] = WAVES[this.waves++]!;
      const ring = this.water.disturb(this.x + ahead * LENGTH * HEADING.x, Z + ahead * LENGTH * HEADING.z, height);
      if (Math.abs(height) > 0.7) this.surf.push(ring);
    }
  }

  dispose(): void {
    this.drops?.dispose();
    for (const object of this.object.children) {
      if (!(object instanceof Mesh || object instanceof Points)) continue;
      object.geometry.dispose();
      object.material.dispose();
    }
  }

  private async build(context: StageContext): Promise<void> {
    const parts = await craft('whale', { count: Math.round(DOTS * context.detail) });
    const look = {
      uniforms: this.uniforms,
      defines: { STEPS, LENGTH: LENGTH.toFixed(2), ROOT: FIN_ROOT.toFixed(3) },
      vertexShader,
      fragmentShader,
      transparent: true,
    };
    const skin = new Mesh(
      toGeometry(parts.skin),
      new ShaderMaterial({ ...look, defines: { ...look.defines, SOLID: 1 }, side: DoubleSide }),
    );
    const dots = new Points(
      toGeometry(parts.dots),
      new ShaderMaterial({ ...look, blending: AdditiveBlending, depthWrite: false }),
    );
    const drops = new Drops(this.uniforms);
    [skin, dots, drops.points].forEach((object, i) => {
      object.frustumCulled = false;
      object.renderOrder = 10 + i;
      this.object.add(object);
    });
    await context.prepare(this.object);
    this.drops = drops;
  }

  private enter(drops: Drops): void {
    this.start = this.time;
    this.isWanted = false;
    this.splashes = [];
    this.waves = 0;
    this.surf = [];
    this.level = this.surface(0.1);
    drops.clear();
  }

  private leave(): void {
    this.start = null;
    this.reach = 0;
  }

  /** The height of the sea, so many of its own lengths ahead. */
  private surface(ahead: number): number {
    return this.water.height(this.x + ahead * LENGTH * HEADING.x, Z + ahead * LENGTH * HEADING.z);
  }

  /** A place on the skin, roughly: on a tube as thick as the whale. */
  private onSkin(pose: Pose, s: number, angle: number, out: Vector3): Vector3 {
    const i = Math.min(STEPS - 1, Math.floor(s * STEPS));
    const f = s * STEPS - i;
    const at = (k: number) => lerp(pose.spine[i * 4 + k]!, pose.spine[i * 4 + 4 + k]!, f);
    const thick = 0.1 * Math.min(1, Math.sqrt(s * 4)) * (1 - 0.75 * clamp((s - 0.45) / 0.5));
    const turn = angle + pose.roll;
    const aside = Math.cos(turn) * thick;
    const x = at(0) - Math.sin(at(2)) * aside;
    const y = at(1) + Math.cos(at(2)) * aside;
    return out.copy(HEADING).multiplyScalar(x).addScaledVector(UP, y).addScaledVector(ACROSS, -Math.sin(turn) * thick)
      .multiplyScalar(LENGTH).add(this.uniforms.origin.value);
  }

  private pour(drops: Drops, t: number, dt: number): void {
    const { random, pose, before, level, detail } = this;
    if (dt === 0) return;
    const r = random.next;
    const spread = random.gaussian;
    // Water runs off it in strings, most of it while it is still fresh out of the sea.
    const running = ramp(0, 0.5, t) * (1 - 0.75 * ramp(1.6, 3, t)) * (1 - ramp(LANDS - 0.1, LANDS + 0.1, t));
    this.owed += 15_000 * detail * running * dt;
    for (; this.owed > 1; this.owed--) {
      const runnel = this.runnels[Math.floor(r() * this.runnels.length)]!;
      if (runnel.s > pose.out - 0.02 || r() > runnel.strength) continue;
      const s = clamp(runnel.s + spread() * 0.012, 0.005, 0.95);
      const angle = runnel.angle + spread() * 0.05;
      this.onSkin(pose, s, angle, NOW);
      this.onSkin(before, s, angle, THEN);
      THEN.subVectors(NOW, THEN).divideScalar(dt);
      const along = 0.35 + 0.4 * r();
      drops.add(NOW.x, NOW.y, NOW.z, THEN.x * along + spread() * 0.05, THEN.y * along - 0.15 + spread() * 0.06, THEN.z * along + spread() * 0.08,
        0.7 + 0.9 * r(), 0.9 + 0.6 * r(), 0.25, level);
    }
    // The sea it breaks through.
    const breaking = ramp(-0.15, 0.1, t) * (1 - ramp(0.9, 2.6, t));
    for (let i = 11_000 * detail * breaking * dt + r(); i > 1; i--) {
      const turn = r() * Math.PI * 2;
      const out = 0.1 * LENGTH * (0.75 + 0.4 * r());
      const [x, z] = [Math.cos(turn), Math.sin(turn)];
      const high = (0.4 + 2.6 * r() ** 2) * (0.5 + breaking);
      const { x: ox } = this.uniforms.origin.value;
      const foot = pose.spine[Math.round(clamp(pose.out) * STEPS) * 4]! * LENGTH;
      drops.add(ox + foot * HEADING.x + x * out, level - 0.05, Z + foot * HEADING.z + z * out, x * (0.2 + 1.1 * r()), high, z * (0.2 + 1.1 * r()),
        0.8 + 0.9 * r(), 0.9 + 1.1 * r(), 0.5, level);
    }
    // And the one it falls into: a wall of water on both sides, ragged at the top, from the shoulders outward.
    const crash = ramp(LANDS - 0.32, LANDS - 0.1, t) * (1 - ramp(LANDS + 0.15, LANDS + 0.6, t));
    for (let i = 46_000 * detail * crash * dt + r(); i > 1; i--) {
      const s = r() ** 0.9 * 0.66;
      this.onSkin(pose, s, 0, NOW);
      const side = r() < 0.5 ? -1 : 1;
      const ragged = 0.5 + 0.5 * Math.sin(s * 47 + side) * Math.sin(s * 23 + 2 * side + t * 3);
      const high = (0.8 + 4.3 * ragged * (1 - s * 0.6)) * (0.3 + 0.7 * r() ** 0.8);
      const outward = side * (0.3 + 1.7 * r() * (1.25 - ragged));
      drops.add(NOW.x + spread() * 0.05, level - 0.04, Z + (NOW.x - this.x) * 0.17 + side * 0.09 * LENGTH * (0.6 + 0.5 * r()),
        0.3 + 1.2 * (0.42 - s) + spread() * 0.3, high, outward, 0.7 + 0.9 * r(), 0.9 + 1.5 * r() ** 2, 0.45, level);
    }
    // The hole it left closes, and throws up a column.
    const column = ramp(LANDS + 0.55, LANDS + 0.75, t) * (1 - ramp(LANDS + 0.8, LANDS + 1.15, t));
    for (let i = 11_000 * detail * column * dt + r(); i > 1; i--) {
      const s = 0.22 + spread() * 0.1;
      const high = (0.7 + 3.1 * r() ** 0.8) * Math.exp(-(((s - 0.22) / 0.13) ** 2));
      const [x, z] = [this.x + LENGTH * (0.75 - s), Z + LENGTH * 0.12 + spread() * 0.3];
      drops.add(x, level - 0.05, z, spread() * 0.25, high, spread() * 0.25, 0.7 + 0.8 * r(), 0.9 + 1.3 * r() ** 2, 0.35, level);
    }
    // White water on the waves that run away from it.
    const { water } = this;
    for (const wave of this.surf) {
      const age = this.time - wave.start;
      const strong = ramp(0.1, 0.35, age) * Math.exp(-age * 0.9) * Math.abs(wave.height);
      if (age > 3.2) continue;
      for (let i = 15_000 * detail * strong * dt + r(); i > 1; i--) {
        const turn = r() * Math.PI * 2;
        const ragged = 0.5 + 0.5 * Math.sin(turn * 9 + wave.start * 7) * Math.sin(turn * 4 - 1);
        if (r() > 0.25 + ragged) continue;
        const away = 2.3 * age + (wave.height < 0 ? 0.65 : 0) + spread() * 0.1;
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        const [x, z] = [wave.x + cos * away, wave.z + sin * away];
        if (z > 5.5) continue;
        const sea = water.height(x, z);
        const high = (0.15 + 0.9 * r() ** 2 * ragged) * (0.4 + strong);
        drops.add(x, sea, z, cos * 1.3, high, sin * 1.3, (0.35 + 0.7 * r()) * (0.5 + 0.5 * strong), 0.9 + 0.7 * r(), 0.6, sea);
      }
    }
  }
}

const NOW = new Vector3();
const THEN = new Vector3();

function toGeometry({ index, ...attributes }: Surface): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, values] of Object.entries(attributes)) geometry.setAttribute(name, new BufferAttribute(values, 3));
  if (index.length) geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}
