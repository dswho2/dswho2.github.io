import { Matrix4, Plane, Raycaster, Vector2, Vector3, type PerspectiveCamera, type Vector4 } from 'three';
import { clamp, damping, smootherstep, TAU, wrapAngle } from '../../lib/math';
import { Observable } from '../../lib/observable';
import { color } from '../color';
import { BlackHole } from '../hole/BlackHole';
import { Form, Layer } from '../Layer';
import { DRIFT_SPEED } from '../models/galaxies/motion';
import { GALAXIES, GALAXY_IDS, type GalaxyId } from '../models/galaxies';
import { Recurring } from '../Recurring';
import { turnHandle } from '../turnHandle';
import { Turntable } from '../Turntable';
import { ignoreFailure, type Frame, type Handle, type LoadedModel, type Point, type Stage, type StageContext, type Viewport } from './Stage';

const SIDE = 2.45;
const MORPH_TIME = 1.9; // seconds
const REVEAL_RATE = 2;
const DRIFT_DELAY = 1.6; // seconds after the last touch
/** Within this angle the shown star counts as being at the front already. */
const AT_FRONT = 0.12;
/** It leaves the galaxy alone for this long after the last touch, in seconds. */
const RESPECT = 5;

/** -1 turns back, 1 turns on, 0 takes the shorter way. */
export type Direction = -1 | 0 | 1;

/** Projects: a galaxy used as a dial. The star that comes round to the front is the project on show. */
export class GalaxyStage implements Stage {
  readonly layer = new Layer(Form.model, { twinkle: 1, reveal: 0 });
  readonly shot = { position: new Vector3(0, 0, 7.5), target: new Vector3(), portraitRetreat: 2.6 };
  readonly background = color('#05060d');
  readonly hole = new BlackHole(this.layer);
  readonly objects = [this.hole.object];
  readonly active = new Observable(0);
  readonly galaxy = new Observable<GalaxyId>(GALAXY_IDS[0]!);
  /** Called with each galaxy as it starts to appear. */
  onModelShown: ((loaded: LoadedModel) => void) | null = null;

  private readonly collapse = new Recurring([70, 110]);
  private readonly starCount: number;
  private readonly turntable = new Turntable();
  private context: StageContext | null = null;
  private stars: Vector3[];
  private previousStars: Vector3[];
  private waiting: { id: GalaxyId; loaded: LoadedModel } | null = null;
  private shownId: GalaxyId;
  private goal: number | null = null;
  private tilt: number;
  private roll: number;
  private viewport: Viewport = { width: 1, height: 1, orientation: 'landscape', pixelRatio: 1 };
  private readonly highlighted = new Vector3();

  constructor(starCount: number) {
    this.starCount = starCount;
    this.shownId = this.galaxy.value;
    this.tilt = GALAXIES[this.shownId].tilt;
    this.roll = GALAXIES[this.shownId].roll;
    this.stars = this.previousStars = this.placeStars(this.shownId);
    this.layer.lift.set(-0.55, 1.1);
  }

  /** Dimmer on phones, where the same stars share far less room and would burn out to white. */
  get density(): number {
    return this.viewport.orientation === 'portrait' ? 0.4 : 0.6;
  }

  load(context: StageContext): void {
    this.context = context;
    this.hole.connect(context);
    // The one on show first, then the rest, so that switching is instant by the time anyone tries it.
    const ids = [this.galaxy.value, ...GALAXY_IDS.filter((other) => other !== this.galaxy.value)];
    // The black hole comes last. It happens soon after the visitor gets here.
    void Promise.allSettled(ids.map((id) => this.fetch(id))).then(() => {
      if (!context.isStill) this.hole.load();
    });
  }

  choose(id: GalaxyId): void {
    this.galaxy.set(id);
    this.fetch(id).catch(ignoreFailure);
  }

  select(index: number, direction: Direction = 0): void {
    this.active.set(index);
    this.turntable.speedX = 0;
    let turn = this.angleToFront(index, this.turntable.targetX);
    if (direction > 0 && turn > AT_FRONT) turn -= TAU;
    if (direction < 0 && turn < -AT_FRONT) turn += TAU;
    this.goal = this.turntable.targetX + turn;
    this.context?.invalidate();
  }

  /** Moves the selection along. Turning on is clockwise. */
  step(direction: 1 | -1): void {
    this.hole.pressed();
    this.select((this.active.value + direction + this.starCount) % this.starCount, direction);
  }

  update(frame: Frame): void {
    const { dt, still, viewport } = frame;
    if (viewport !== this.viewport) {
      // The front is in a different place on a different screen, so the dial follows it.
      this.viewport = viewport;
      this.turntable.targetX += this.angleToFront(this.active.value, this.turntable.targetX);
      if (this.goal === null) this.turntable.snap();
      else this.goal = this.turntable.targetX;
    }
    this.updateMorph(dt, still);
    if (this.layer.a) this.layer.reveal = still ? 1 : Math.min(1, this.layer.reveal + dt * REVEAL_RATE);
    this.updateTurn(dt, still);
    this.hole.advance(frame, this.turntable);
    this.updateTransform(viewport, dt, still);
  }

  afterFilming(frame: Frame, camera: PerspectiveCamera, pointSize: number, presence: number): void {
    this.holeByItself(frame, presence);
    this.hole.draw(frame, camera, pointSize, presence);
  }

  getHighlight(_frame: Frame, _camera: PerspectiveCamera, out: Vector4): void {
    const { x, y, z } = this.starPosition(this.active.value, this.highlighted);
    out.set(x, y, z, this.hole.haze);
  }

  /** Where a project's star is in the world. While galaxies change, it travels from its old spot to its new one. */
  starPosition(index: number, out = new Vector3()): Vector3 {
    const { blend, b, transform } = this.layer;
    const travelled = b ? smootherstep(blend) : 1;
    return out.copy(this.previousStars[index]!).lerp(this.stars[index]!, travelled).applyMatrix4(transform);
  }

  getHandle(_point: Point, { viewport }: Frame, camera: PerspectiveCamera): Handle {
    const dial = turnHandle(this.turntable, (from, to) => ({ dx: this.turnBetween(from, to, viewport, camera), dy: 0 }));
    return {
      ...dial,
      includesButtons: true,
      grab: () => {
        dial.grab();
        this.hole.load();
      },
      drag: (...movement) => {
        this.goal = null;
        dial.drag(...movement);
      },
      release: (outcome, point) => {
        if (outcome === 'drag') this.hole.thrown(this.turntable.speedX);
        dial.release(outcome, point);
        if (outcome === 'tap') return;
        this.settle();
      },
    };
  }

  dispose(): void {
    this.hole.dispose();
  }

  /** Only while the galaxy has the screen, and nobody is using it. */
  private holeByItself({ dt, still }: Frame, presence: number): void {
    const { hole, collapse, turntable, layer } = this;
    if (hole.isHappening) return collapse.restart();
    if (still || presence < 1 || !layer.a) return;
    hole.load();
    if (collapse.step(dt, hole.isReady && !turntable.isHeld && turntable.idle > RESPECT && !layer.b)) hole.summon();
  }

  private async fetch(id: GalaxyId): Promise<void> {
    if (!this.context) return;
    const loaded = await this.context.load(`galaxy/${id}`);
    if (id !== this.galaxy.value || (id === this.shownId && this.layer.a)) return;
    this.waiting = { id, loaded };
    this.context.invalidate();
  }

  private updateMorph(dt: number, still: boolean): void {
    const { layer } = this;
    if (layer.b) {
      layer.blend = still ? 1 : Math.min(1, layer.blend + dt / MORPH_TIME);
      if (layer.blend >= 1) {
        layer.a = layer.b;
        layer.b = null;
        layer.blend = 0;
      }
    }
    if (!this.waiting || layer.b) return;
    const { id, loaded } = this.waiting;
    this.waiting = null;
    // The visitor went back to the galaxy on show while another one was loading.
    if (id !== this.galaxy.value) return;
    if (!layer.a) {
      layer.a = loaded.attributes;
    } else if (id !== this.shownId) {
      if (still) layer.a = loaded.attributes;
      else layer.b = loaded.attributes;
    } else {
      return;
    }
    if (id !== this.shownId) {
      this.previousStars = this.stars;
      this.stars = this.placeStars(id);
      this.shownId = id;
      this.goal = this.turntable.targetX + this.angleToFront(this.active.value, this.turntable.targetX);
    }
    this.onModelShown?.(loaded);
  }

  private updateTurn(dt: number, still: boolean): void {
    const { turntable } = this;
    if (still) {
      if (this.goal !== null) turntable.targetX = this.goal;
      this.goal = null;
      turntable.snap();
      return;
    }
    if (this.goal !== null) {
      turntable.targetX += (this.goal - turntable.targetX) * damping(5, dt);
      turntable.idle = 0;
      if (Math.abs(this.goal - turntable.targetX) < 0.003) this.goal = null;
    } else if (turntable.isHeld) {
      this.active.set(this.nearestToFront(turntable.targetX));
    } else if (turntable.idle > DRIFT_DELAY) {
      turntable.targetX -= dt * DRIFT_SPEED * Math.min(1, (turntable.idle - DRIFT_DELAY) / 2);
    }
    turntable.step(dt);
  }

  private updateTransform({ orientation }: Viewport, dt: number, still: boolean): void {
    const galaxy = GALAXIES[this.shownId];
    const ease = still ? 1 : damping(2.6, dt);
    this.tilt += (galaxy.tilt - this.tilt) * ease;
    this.roll += (galaxy.roll - this.roll) * ease;
    const isPortrait = orientation === 'portrait';
    const { transform } = this.layer;
    this.layer.spin = this.turntable.x;
    transform.makeRotationZ(this.roll);
    transform.multiply(SCRATCH_MATRIX.makeRotationX(this.tilt));
    transform.multiply(SCRATCH_MATRIX.makeRotationY(this.turntable.x));
    if (isPortrait) transform.multiply(SCRATCH_MATRIX.makeScale(0.74, 0.74, 0.74));
    transform.setPosition(isPortrait ? 0 : SIDE, isPortrait ? 1.5 : 0.3, 0);
  }

  /** Glides to a stop with a star at the front. */
  private settle(): void {
    const end = this.turntable.restingX;
    const index = this.nearestToFront(end);
    this.active.set(index);
    this.turntable.speedX = 0;
    this.goal = end + this.angleToFront(index, end);
    this.context?.invalidate();
  }

  private placeStars(id: GalaxyId): Vector3[] {
    return GALAXIES[id].placeStars(this.starCount).map(([x, z]) => new Vector3(x, 0, z));
  }

  /** The spot on the disc, as an angle, that is easiest to read next to the details on this screen. */
  private get frontAngle(): number {
    if (this.viewport.orientation === 'portrait') return 1.57;
    return this.viewport.width < 1180 ? 1.95 : 2.5;
  }

  private angleToFront(index: number, turn: number): number {
    const { x, z } = this.stars[index]!;
    return wrapAngle(Math.atan2(z, x) - turn - this.frontAngle);
  }

  private nearestToFront(turn: number): number {
    const distances = this.stars.map((_, i) => Math.abs(this.angleToFront(i, turn)));
    return distances.indexOf(Math.min(...distances));
  }

  /** The turn that keeps the spot that was grabbed under the pointer. */
  private turnBetween(from: Point, to: Point, viewport: Viewport, camera: PerspectiveCamera): number {
    const a = this.pointOnDisc(from, viewport, camera);
    const b = this.pointOnDisc(to, viewport, camera);
    if (!a || !b) return ((to.x - from.x) / viewport.height) * 1.7;
    const size = Math.max(1.1, Math.hypot(a.x, a.z) * Math.hypot(b.x, b.z));
    return clamp((a.z * b.x - a.x * b.z) / size, -0.5, 0.5);
  }

  private pointOnDisc({ x, y }: Point, { width, height }: Viewport, camera: PerspectiveCamera): Vector3 | null {
    const { transform } = this.layer;
    const center = new Vector3().setFromMatrixPosition(transform);
    const normal = new Vector3(0, 1, 0).transformDirection(transform);
    RAYCASTER.setFromCamera(new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
    const hit = RAYCASTER.ray.intersectPlane(new Plane().setFromNormalAndCoplanarPoint(normal, center), new Vector3());
    if (!hit) return null;
    hit.applyMatrix4(SCRATCH_MATRIX.copy(transform).invert());
    // Near the horizon of a tilted disc a small movement would be a huge one.
    return Math.hypot(hit.x, hit.z) < 9 ? hit : null;
  }
}

const SCRATCH_MATRIX = new Matrix4();
const RAYCASTER = new Raycaster();
