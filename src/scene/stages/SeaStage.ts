import { Raycaster, Vector2, Vector3, type PerspectiveCamera } from 'three';
import { clamp } from '../../lib/math';
import { color } from '../color';
import { Form, Layer } from '../Layer';
import { Recurring } from '../Recurring';
import { Boat } from '../sea/Boat';
import { Spray } from '../sea/Spray';
import { Water } from '../sea/water';
import { Whale } from '../sea/whale/Whale';
import type { Frame, Handle, Point, Stage, StageContext } from './Stage';

const DEEP = color('#1a060b');
const DIMMED = color('#0f0407');
const SPLASH = 0.5;
const STIR = 0.2;
const STIR_SPACING = 0.9;
/** Seconds it takes at most to get the whale ready. */
const HEAD_START = 8;

/** The opening: a slow swell of embers, and the resume as a paper boat. */
export class SeaStage implements Stage {
  readonly layer = new Layer(Form.sea);
  readonly shot = { position: new Vector3(0, 1.25, 8), target: new Vector3(0, 0.4, 0), portraitRetreat: 1.6 };
  readonly background = DEEP.clone();
  readonly palette = { low: color('#a31d30'), middle: color('#ff6a47'), high: color('#ffe3cf') };
  density = 1;

  readonly water = new Water();
  readonly boat = new Boat(this.water);
  readonly whale = new Whale(this.water);
  private readonly leap = new Recurring([12, 18], [45, 75]);
  private readonly spray = new Spray();
  readonly objects = [this.spray.points, this.boat.mesh, this.whale.object];
  /** x, z and strength of the light around the boat. */
  readonly uniforms = { ...this.water.uniforms, boatGlow: { value: new Vector3() } };

  private readonly pageUrl: string | null;
  private readonly raycaster = new Raycaster();
  private camera: PerspectiveCamera | null = null;
  private frame: Frame | null = null;
  private stirred: { x: number; z: number } | null = null;

  constructor(pageUrl: string | null) {
    this.pageUrl = pageUrl;
  }

  load(context: StageContext): void {
    this.whale.connect(context);
    this.boat.load(this.pageUrl).then(context.invalidate, (error: unknown) => console.error('Could not draw the resume.', error));
  }

  update({ time }: Frame): void {
    this.water.step(time);
    // The sea dims behind the open page.
    const { risen } = this.boat;
    this.density = 1 - 0.85 * risen;
    this.background.lerpColors(DEEP, DIMMED, risen);
  }

  afterFilming(frame: Frame, camera: PerspectiveCamera, pointSize: number): void {
    this.frame = frame;
    this.camera = camera;
    const presence = clamp(1 - frame.scroll / (frame.viewport.height * 0.62));
    this.boat.update(frame, camera, presence);
    this.spray.update(frame.time, pointSize, presence);
    this.whaleByItself(frame, presence);
    this.whale.update(frame, camera, pointSize, presence);
    const { x, z } = this.boat.spot;
    this.uniforms.boatGlow.value.set(x, z, presence * (1 - this.boat.risen));
  }

  getHandle(point: Point): Handle | null {
    if (this.boat.covers(point)) return this.boat.handle;
    return this.frame?.still || this.boat.risen > 0 ? null : this.waterHandle;
  }

  dispose(): void {
    this.boat.dispose();
    this.spray.dispose();
    this.whale.dispose();
  }

  /** Only while the whole sea is there to see, and nobody reads the resume. */
  private whaleByItself({ dt, still }: Frame, presence: number): void {
    const { whale, leap } = this;
    if (whale.isOut) return leap.restart();
    if (still || presence < 0.9) return;
    if (leap.left < HEAD_START) whale.load();
    if (leap.step(dt, this.boat.risen === 0)) whale.summon();
  }

  /** Tap for a splash, drag to stir. */
  private readonly waterHandle: Handle = {
    grab: () => {
      this.stirred = null;
    },
    drag: (_from, to) => {
      const spot = this.waterAt(to);
      if (!spot || (this.stirred && Math.hypot(spot.x - this.stirred.x, spot.z - this.stirred.z) < STIR_SPACING)) return;
      this.stirred = spot;
      this.water.disturb(spot.x, spot.z, STIR);
    },
    release: (outcome, point) => {
      const spot = outcome === 'tap' ? this.waterAt(point) : null;
      if (!spot) return;
      this.water.disturb(spot.x, spot.z, SPLASH);
      this.whale.splash();
      this.spray.burst(spot.x, this.water.height(spot.x, spot.z), spot.z);
    },
  };

  private waterAt({ x, y }: Point): { x: number; z: number } | null {
    if (!this.camera || !this.frame) return null;
    const { width, height } = this.frame.viewport;
    this.raycaster.setFromCamera(new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), this.camera);
    return this.water.hit(this.raycaster.ray);
  }
}
