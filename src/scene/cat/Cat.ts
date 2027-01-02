import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { ramp } from '../../lib/math';
import tailMovesUrl from '../data/tail-moves.bin?url';
import fragmentShader from '../shaders/cat.frag.glsl?raw';
import vertexShader from '../shaders/cat.vert.glsl?raw';
import type { Frame, Point, StageContext } from '../stages/Stage';
import { craft } from '../workshop/craft';
import { readPicture } from '../workshop/readPicture';
import bodyUrl from './body.webp?url';
import type { Dots, Mask } from './build';
import faceUrl from './face.webp?url';
import headUrl from './head.webp?url';
import legUrl from './leg.webp?url';
import pawUrl from './paw.webp?url';
import { inPicture, MARGIN, POSE_DEFINES, toPose } from './pose';
import { JOINTS, Tail, THICKNESS } from './tail';

// Seconds.
const FADE_IN = 0.8;
const SWIPE = 3.4;
/** When the paw is on the ground and pushes it along. */
const PUSH = { start: 1.1, end: 1.72 };
const PUSH_SPEED = 2.4; // radians per second
/** How quickly the globe slows down again. */
const COAST = 0.75;
/** The pointer may miss the cat by this much, in pixels of its pictures. */
const REACH = 12;

/** A cat made of dots, asleep on top of the globe. Touch it, and it gives the globe a swipe. Now and then it does so by itself. */
export class Cat {
  readonly object = new Group();
  /** How fast it makes the globe turn right now, in radians per second. */
  spin = 0;

  private readonly uniforms = {
    screen: { value: new Vector2(1, 1) },
    middle: { value: new Vector2() },
    radius: { value: 1 },
    ratio: { value: 1 },
    time: { value: 0 },
    shown: { value: 0 },
    turns: { value: new Vector3() },
    drift: { value: 1.6 },
    gain: { value: 2.6 },
    spine: { value: new Float32Array((JOINTS + 1) * 3) },
  };
  private tail: Tail | null = null;
  private mask: Mask | null = null;
  private arrivedAt: number | null = null;
  private swipedAt = -Infinity;
  private time = 0;
  private isStill = false;

  async load(context: StageContext): Promise<void> {
    const [body, leg, paw, head, face, moves] = await Promise.all([
      readPicture(bodyUrl),
      readPicture(legUrl),
      readPicture(pawUrl),
      readPicture(headUrl),
      readPicture(faceUrl),
      fetch(tailMovesUrl).then((response) => {
        if (!response.ok) throw new Error(`Could not load the moves of the tail: ${response.status}`);
        return response.arrayBuffer();
      }),
    ]);
    const { backs, dots, mask } = await craft('cat', { body, leg, paw, head, face });
    const tail = new Tail(new Int16Array(moves));
    this.uniforms.spine.value = tail.spine;
    // From back to front. Two layers of dark hide the globe completely.
    this.add(backs.body, { BACK: 1 }, 2);
    this.add(dots.body);
    this.add(backs.tail, { BACK: 1, TAIL: 1 }, 2);
    this.add(dots.tail, { TAIL: 1 });
    this.add(backs.leg, { BACK: 1 });
    this.add(dots.leg);
    this.add(backs.paw, { BACK: 1 }, 2);
    this.add(dots.paw);
    this.add(backs.head, { BACK: 1 }, 2);
    this.add(dots.head);
    this.add(dots.face);
    this.add(dots.nose, { PINK: 1 }, 1, { drift: { value: 0.2 }, gain: { value: 1.5 } });
    await context.prepare(this.object);
    this.tail = tail;
    this.mask = mask;
    context.invalidate();
  }

  /** Called once the globe is in place. `presence` fades the cat, from 0 to 1. */
  update({ time, dt, still, viewport }: Frame, globe: Point & { radius: number }, presence: number): void {
    const { uniforms, tail } = this;
    this.time = time;
    this.isStill = still;
    this.object.visible = tail !== null && presence > 0;
    if (!tail || !this.object.visible) {
      this.spin = 0;
      return;
    }
    this.arrivedAt ??= time;
    uniforms.screen.value.set(viewport.width, viewport.height);
    uniforms.middle.value.set(globe.x, globe.y);
    uniforms.radius.value = globe.radius;
    uniforms.ratio.value = viewport.pixelRatio;
    uniforms.time.value = time;
    uniforms.shown.value = presence * (still ? 1 : ramp(0, FADE_IN, time - this.arrivedAt));
    tail.bend(time, still);

    // For a swipe the paw draws back, lands, pushes to the right, and hangs again.
    const t = still ? Infinity : time - this.swipedAt;
    const isSwiping = t < SWIPE;
    const back = isSwiping ? ramp(0, 0.95, t) * (1 - ramp(1, 1.55, t)) : 0;
    const push = isSwiping ? ramp(1, 1.7, t) * (1 - ramp(2, 3.3, t)) : 0;
    const limp = isSwiping ? ramp(0.1, 0.8, t) * (1 - ramp(0.95, 1.3, t)) + 0.55 * ramp(1.8, 2.2, t) * (1 - ramp(2.3, 3.2, t)) : 0;
    const sway = still ? 0 : 0.02 * Math.sin(time * 0.8);
    uniforms.turns.value.set(
      0.3 * sway + 0.1 * back - 0.16 * push,
      sway + 0.6 * back - 0.62 * push + 0.12 * limp,
      sway + 0.65 * limp - 0.26 * push,
    );
    // The ground goes along with the paw, and coasts once it lets go.
    this.spin *= Math.exp(-dt * COAST);
    if (t > PUSH.start && t < PUSH.end) this.spin = Math.max(this.spin, PUSH_SPEED * ramp(1.05, 1.6, t));
    if (still || this.spin < 0.03) this.spin = 0;
  }

  get isSwiping(): boolean {
    return this.time - this.swipedAt < SWIPE;
  }

  /** Gives the globe a swipe, unless it is at it already. */
  swipe(): void {
    if (!this.isStill && !this.isSwiping) this.swipedAt = this.time;
  }

  /** Whether a point on the screen is on the cat. */
  covers({ x, y }: Point): boolean {
    if (!this.object.visible || !this.tail || !this.mask) return false;
    const { middle, radius } = this.uniforms;
    const spot = toPose(x - middle.value.x, y - middle.value.y, radius.value);
    if (this.tail.covers(spot, REACH)) return true;
    const { cells, columns, size } = this.mask;
    const [px, py] = inPicture(spot);
    return [[0, 0], [REACH, 0], [-REACH, 0], [0, REACH], [0, -REACH]].some(([dx, dy]) => {
      const column = Math.floor((px + MARGIN + dx!) / size);
      const row = Math.floor((py + dy!) / size);
      return column >= 0 && column < columns && row >= 0 && cells[row * columns + column] === 1;
    });
  }

  dispose(): void {
    for (const object of this.object.children as Points<BufferGeometry, ShaderMaterial>[]) {
      object.geometry.dispose();
      object.material.dispose();
    }
  }

  private add({ place, look }: Dots, defines: Record<string, number> = {}, layers = 1, overrides = {}): void {
    const geometry = new BufferGeometry();
    geometry.setAttribute('place', new BufferAttribute(place, 4));
    geometry.setAttribute('look', new BufferAttribute(look, 4));
    geometry.setDrawRange(0, place.length / 4);
    const material = new ShaderMaterial({
      uniforms: { ...this.uniforms, ...overrides },
      defines: { ...POSE_DEFINES, JOINTS, THICKNESS: THICKNESS.toFixed(1), ...defines },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: 'BACK' in defines ? NormalBlending : AdditiveBlending,
    });
    for (let i = 0; i < layers; i++) {
      const points = new Points(geometry, material);
      points.frustumCulled = false;
      points.renderOrder = 10 + this.object.children.length;
      this.object.add(points);
    }
  }
}
