import { Matrix4, Ray, Sphere, Vector3, type PerspectiveCamera, type Vector4 } from 'three';
import type { Profile } from '../../content/types';
import { clamp, damping, lerp, smootherstep, toRadians, wrapAngle } from '../../lib/math';
import { color } from '../color';
import { GlobeMarks } from '../GlobeMarks';
import { Form, Layer } from '../Layer';
import { GLOBE_RADIUS, toPlace, toSphere, type Place } from '../models/earth';
import { turnHandle } from '../turnHandle';
import { Turntable } from '../Turntable';
import { ignoreFailure, type Frame, type Handle, type Point, type Stage, type StageContext } from './Stage';

const TILT = 0.5;
const SIDE = -2.05;
const DISTANCE = 8.2;
const DENSITY = 0.62;
const PORTRAIT_RETREAT = 1.6;
const REVEAL_RATE = 2;
const DRIFT_DELAY = 2.5; // seconds after the last touch
const MAX_ZOOM = 3.2;
const PULSE_TIME = 2.2; // seconds
/** From the camera to the globe during the game. On tall screens the final score needs more room. */
const GAME_DISTANCE = { landscape: 6.9, portrait: 9.8, portraitFinale: 13.5 };

/** About: the earth, with home lit up. During the game it takes the middle of the screen and can be zoomed. */
export class GlobeStage implements Stage {
  readonly layer = new Layer(Form.model, { occlude: 1, reveal: 0 });
  readonly shot = { position: new Vector3(0, 0, DISTANCE), target: new Vector3(), portraitRetreat: PORTRAIT_RETREAT };
  readonly background = color('#03101c');
  density = DENSITY;
  /** Where home is right now, and how squarely it faces the camera: 1 straight on, below 0 behind the globe. */
  readonly home = { position: new Vector3(), facing: 0 };
  /** Where the globe is on the screen, in CSS pixels. */
  readonly screen = { x: 0, y: 0, radius: 0 };
  readonly marks = new GlobeMarks();
  readonly objects = [this.marks.points];
  /** 0 in the About section, 1 once the game has the globe. */
  focus = 0;

  private readonly center = new Vector3();
  private readonly turntable = new Turntable([-2, 1]);
  private readonly homeOnGlobe: Vector3;
  private readonly homeLongitude: number;
  private readonly tapListeners = new Set<(point: Point) => void>();
  private camera: PerspectiveCamera | null = null;
  private frame: Frame | null = null;
  private isPlaying = false;
  private isFinale = false;
  private entry = 0;
  private zoom = 1;
  private wantedZoom = 1;
  private distance: number = GAME_DISTANCE.landscape;
  private goal: { x: number; y: number } | null = null;
  private pulseStart = -Infinity;

  constructor({ coordinates }: Profile) {
    this.homeOnGlobe = new Vector3(...toSphere(coordinates, GLOBE_RADIUS + 0.07));
    this.homeLongitude = toRadians(coordinates.longitude);
  }

  load(context: StageContext): void {
    void context.load('earth').then(({ attributes }) => {
      this.layer.a = attributes;
      context.invalidate();
    }, ignoreFailure);
  }

  /** Calls back when the globe is tapped rather than turned. */
  onTap(listener: (point: Point) => void): () => void {
    this.tapListeners.add(listener);
    return () => this.tapListeners.delete(listener);
  }

  setPlaying(isPlaying: boolean): void {
    this.isPlaying = isPlaying;
    this.goal = null;
    this.isFinale = false;
    this.wantedZoom = 1;
    if (isPlaying) return;
    this.pulseStart = -Infinity;
    this.turntable.idle = DRIFT_DELAY;
  }

  /** The end of the game: the globe stands upright and turns by itself. */
  setFinale(isFinale: boolean): void {
    this.isFinale = isFinale;
    this.goal = isFinale ? { x: this.turntable.targetX, y: -0.2 } : null;
  }

  zoomBy(factor: number): void {
    this.wantedZoom = clamp(this.wantedZoom * factor, 1, MAX_ZOOM);
  }

  zoomTo(zoom: number): void {
    this.wantedZoom = clamp(zoom, 1, MAX_ZOOM);
  }

  /** Turns the globe until a place faces the viewer. */
  face({ latitude, longitude }: Place): void {
    const x = this.homeLongitude - toRadians(longitude) - this.homeOffset;
    this.goal = {
      x: this.turntable.targetX + wrapAngle(x - this.turntable.targetX),
      y: clamp(toRadians(latitude) - TILT, -2, 1),
    };
  }

  /** Turns and zooms until both places are in view. */
  frameBoth(a: Place, b: Place): void {
    const from = new Vector3(...toSphere(a, 1));
    const to = new Vector3(...toSphere(b, 1));
    const middle = from.clone().add(to);
    // Opposite sides of the earth have no middle. Then the second one is shown.
    this.face(toPlace(middle.length() < 0.3 ? to : middle));
    this.zoomTo(Math.min(2.1, 0.62 / Math.max(0.05, from.angleTo(to))));
  }

  /** Turns it by steps, for the arrow keys. */
  nudge(dx: number, dy: number): void {
    const from = this.goal ?? { x: this.turntable.targetX, y: this.turntable.targetY };
    this.goal = { x: from.x + dx / this.zoom, y: clamp(from.y + dy / this.zoom, -2, 1) };
  }

  /** Sends a ring of light over the land, starting from a place. */
  pulse(place: Place, delay: number): void {
    this.layer.pulse.set(...toSphere(place, 1), -1);
    this.pulseStart = this.frame && !this.frame.still ? this.frame.time + delay : -Infinity;
  }

  /** The place on the globe under a point on the screen, or null beside the globe. */
  placeAt({ x, y }: Point): Place | null {
    if (!this.camera || !this.frame) return null;
    const { width, height } = this.frame.viewport;
    const { position } = this.camera;
    const through = new Vector3((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(this.camera);
    const ray = new Ray(position.clone(), through.sub(position).normalize());
    const hit = ray.intersectSphere(new Sphere(this.center.clone(), GLOBE_RADIUS), new Vector3());
    return hit && toPlace(hit.applyMatrix4(this.layer.transform.clone().invert()));
  }

  /** Where a place is in the world right now, and how squarely it faces the viewer. */
  locate(place: Place, height: number): { position: Vector3; facing: number } {
    const position = new Vector3(...toSphere(place, GLOBE_RADIUS + height)).applyMatrix4(this.layer.transform);
    return { position, facing: this.facing(position) };
  }

  /** 1 during the game, when nothing should follow the pointer. */
  get calm(): number {
    return this.focus;
  }

  update(frame: Frame): void {
    const { dt, still, viewport } = frame;
    const { layer } = this;
    this.frame = frame;
    this.turn(frame);
    if (layer.a) layer.reveal = still ? 1 : Math.min(1, layer.reveal + dt * REVEAL_RATE);

    const isPortrait = viewport.orientation === 'portrait';
    const wanted = isPortrait ? GAME_DISTANCE[this.isFinale ? 'portraitFinale' : 'portrait'] : GAME_DISTANCE.landscape;
    this.entry = still ? Number(this.isPlaying) : clamp(this.entry + (this.isPlaying ? dt / 1.3 : -dt / 1.1));
    this.focus = smootherstep(this.entry);
    this.zoom = lerp(this.zoom, this.isPlaying ? this.wantedZoom : 1, still ? 1 : damping(5, dt));
    this.distance = this.focus === 0 || still ? wanted : lerp(this.distance, wanted, damping(4, dt));
    const { focus } = this;

    const near = GLOBE_RADIUS + (this.distance - GLOBE_RADIUS) / this.zoom;
    // The shift to the side shrinks as the camera comes closer, so the globe stays where it is on the screen.
    const shift = near / this.distance;
    const gameX = isPortrait ? 0 : 0.85 * shift;
    const gameY = isPortrait ? (this.isFinale ? 3.1 : 0.55) * shift : 0;
    this.center.set(lerp(isPortrait ? 0 : SIDE, gameX, focus), lerp(isPortrait ? 1.15 : 0, gameY, focus), 0);
    this.shot.position.z = lerp(DISTANCE, near, focus);
    this.shot.portraitRetreat = PORTRAIT_RETREAT * (1 - focus);
    this.density = lerp(DENSITY, 0.8, focus);

    layer.pointScale = lerp(1, this.zoom ** -0.75, focus);
    layer.borders = clamp(1 - focus * 1.6);
    const pulseAge = frame.time - this.pulseStart;
    layer.pulse.w = pulseAge >= 0 && pulseAge < PULSE_TIME ? pulseAge * 0.95 : -1;

    const spin = -this.homeLongitude + this.homeOffset + this.turntable.x;
    layer.transform.makeRotationX(TILT + this.turntable.y);
    layer.transform.multiply(SPIN.makeRotationY(spin)).setPosition(this.center);
    this.home.position.copy(this.homeOnGlobe).applyMatrix4(layer.transform);
  }

  afterFilming({ time, still, viewport }: Frame, camera: PerspectiveCamera, pointSize: number): void {
    this.camera = camera;
    this.marks.update(this.layer.transform, { time, still }, pointSize * this.layer.pointScale, this.focus);
    this.marks.points.visible = this.focus > 0.01;
    const middle = TOWARD.copy(this.center).project(camera);
    this.screen.x = (middle.x * 0.5 + 0.5) * viewport.width;
    this.screen.y = (0.5 - middle.y * 0.5) * viewport.height;
    const distance = camera.position.distanceTo(this.center);
    const edge = GLOBE_RADIUS / Math.sqrt(distance * distance - GLOBE_RADIUS * GLOBE_RADIUS);
    this.screen.radius = (edge * viewport.height) / 2 / Math.tan(toRadians(camera.fov / 2));
  }

  getHighlight({ time }: Frame, camera: PerspectiveCamera, out: Vector4): void {
    this.camera = camera;
    this.home.facing = this.facing(this.home.position);
    const pulse = 1.6 + 0.5 * Math.sin(time * 2.4);
    const { x, y, z } = this.home.position;
    out.set(x, y, z, pulse * clamp((this.home.facing + 0.05) * 6) * (1 - this.focus));
  }

  getHandle(point: Point): Handle | null {
    const { x, y, radius } = this.screen;
    if (Math.hypot(point.x - x, point.y - y) > radius) return null;
    const ball = turnHandle(this.turntable, (from, to) => ({ dx: (to.x - from.x) / radius, dy: (to.y - from.y) / radius }));
    return {
      ...ball,
      drag: (...movement) => {
        this.goal = null;
        ball.drag(...movement);
      },
      release: (outcome, at) => {
        ball.release(outcome, at);
        if (outcome === 'tap') for (const listener of this.tapListeners) listener(at);
      },
    };
  }

  dispose(): void {
    this.marks.dispose();
  }

  /** Home starts a little off the middle, towards the text. */
  private get homeOffset(): number {
    return this.frame?.viewport.orientation === 'portrait' ? -0.3 : 0.1;
  }

  private turn({ dt, time, still }: Frame): void {
    const { turntable } = this;
    if (still) {
      if (this.goal) {
        turntable.targetX = this.goal.x;
        turntable.targetY = this.goal.y;
        this.goal = null;
      }
      turntable.snap();
      return;
    }
    turntable.step(dt);
    if (turntable.isHeld) return;
    if (this.goal) {
      const pull = damping(3.6, dt);
      turntable.speedX = turntable.speedY = 0;
      turntable.targetX = lerp(turntable.targetX, this.goal.x, pull);
      turntable.targetY = lerp(turntable.targetY, this.goal.y, pull);
      // At the end of the game it starts to turn once it stands upright.
      if (this.isFinale && Math.abs(turntable.targetY - this.goal.y) < 0.01) this.goal = null;
    } else if (this.isPlaying) {
      if (this.isFinale) turntable.targetX += dt * 0.12;
    } else if (turntable.idle === Infinity) {
      turntable.targetX = 0.2 * Math.sin(time * 0.13);
    } else if (turntable.idle > DRIFT_DELAY) {
      turntable.targetX += dt * 0.05 * Math.min(1, (turntable.idle - DRIFT_DELAY) / 2);
    }
  }

  private facing(position: Vector3): number {
    if (!this.camera) return 0;
    const outward = UP.copy(position).sub(this.center).normalize();
    return outward.dot(TOWARD.copy(this.camera.position).sub(position).normalize());
  }
}

// Scratch objects, so that no frame has to allocate.
const SPIN = new Matrix4();
const UP = new Vector3();
const TOWARD = new Vector3();
