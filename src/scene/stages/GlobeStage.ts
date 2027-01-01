import { Matrix4, Vector3, type PerspectiveCamera, type Vector4 } from 'three';
import type { Profile } from '../../content/types';
import { clamp, toRadians } from '../../lib/math';
import { color } from '../color';
import { Form, Layer } from '../Layer';
import { GLOBE_RADIUS, toSphere } from '../models/earth';
import { turnHandle } from '../turnHandle';
import { Turntable } from '../Turntable';
import { ignoreFailure, type Frame, type Handle, type Point, type Stage, type StageContext, type Viewport } from './Stage';

const TILT = 0.5;
const SIDE = -2.05;
const REVEAL_RATE = 2;
const DRIFT_DELAY = 2.5; // seconds after the last touch

/** About: the earth, with home lit up. */
export class GlobeStage implements Stage {
  readonly layer = new Layer(Form.model, { occlude: 1, reveal: 0 });
  readonly shot = { position: new Vector3(0, 0, 8.2), target: new Vector3(), portraitRetreat: 1.6 };
  readonly background = color('#03101c');
  readonly density = 0.62;
  /** Where home is right now, and how squarely it faces the camera: 1 straight on, below 0 behind the globe. */
  readonly home = { position: new Vector3(), facing: 0 };
  private readonly center = new Vector3();
  private readonly turntable = new Turntable([-2, 1]);
  private readonly homeOnGlobe: Vector3;
  private readonly homeLongitude: number;

  constructor({ coordinates }: Profile) {
    this.homeOnGlobe = new Vector3(...toSphere(coordinates.latitude, coordinates.longitude, GLOBE_RADIUS + 0.07));
    this.homeLongitude = toRadians(coordinates.longitude);
  }

  load(context: StageContext): void {
    void context.load('earth').then(({ attributes }) => {
      this.layer.a = attributes;
      context.invalidate();
    }, ignoreFailure);
  }

  update({ dt, time, still, viewport }: Frame): void {
    const { turntable, layer } = this;
    if (still) {
      turntable.snap();
      layer.reveal = layer.a ? 1 : 0;
    } else {
      turntable.step(dt);
      if (turntable.idle === Infinity) turntable.targetX = 0.2 * Math.sin(time * 0.13);
      else if (turntable.idle > DRIFT_DELAY) {
        turntable.targetX += dt * 0.05 * Math.min(1, (turntable.idle - DRIFT_DELAY) / 2);
      }
      if (layer.a) layer.reveal = Math.min(1, layer.reveal + dt * REVEAL_RATE);
    }
    const isPortrait = viewport.orientation === 'portrait';
    const spin = -this.homeLongitude + (isPortrait ? -0.3 : 0.1) + turntable.x;
    this.center.set(isPortrait ? 0 : SIDE, isPortrait ? 1.15 : 0, 0);
    layer.transform.makeRotationX(TILT + turntable.y);
    layer.transform.multiply(SPIN.makeRotationY(spin)).setPosition(this.center);
    this.home.position.copy(this.homeOnGlobe).applyMatrix4(layer.transform);
  }

  getHighlight({ time }: Frame, camera: PerspectiveCamera, out: Vector4): void {
    const outward = UP.copy(this.home.position).sub(this.center).normalize();
    this.home.facing = outward.dot(TOWARD.copy(camera.position).sub(this.home.position).normalize());
    const pulse = 1.6 + 0.5 * Math.sin(time * 2.4);
    const { x, y, z } = this.home.position;
    out.set(x, y, z, pulse * clamp((this.home.facing + 0.05) * 6));
  }

  getHandle(point: Point, { viewport }: Frame, camera: PerspectiveCamera): Handle | null {
    const radius = this.screenRadius(viewport, camera);
    const middle = TOWARD.copy(this.center).project(camera);
    const x = (middle.x * 0.5 + 0.5) * viewport.width;
    const y = (0.5 - middle.y * 0.5) * viewport.height;
    if (Math.hypot(point.x - x, point.y - y) > radius) return null;
    return turnHandle(this.turntable, (from, to) => ({ dx: (to.x - from.x) / radius, dy: (to.y - from.y) / radius }));
  }

  private screenRadius({ height }: Viewport, camera: PerspectiveCamera): number {
    const distance = camera.position.distanceTo(this.center);
    const edge = GLOBE_RADIUS / Math.sqrt(distance * distance - GLOBE_RADIUS * GLOBE_RADIUS);
    return (edge * height) / 2 / Math.tan(toRadians(camera.fov / 2));
  }
}

// Scratch objects, so that no frame has to allocate.
const SPIN = new Matrix4();
const UP = new Vector3();
const TOWARD = new Vector3();
