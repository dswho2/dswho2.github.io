import { Group, Matrix4, Ray, Sphere, Vector3, type Object3D, type PerspectiveCamera, type Vector4 } from 'three';
import type { Profile } from '../../content/types';
import { clamp, damping, lerp, smootherstep, toRadians, wrapAngle } from '../../lib/math';
import { Cat } from '../cat/Cat';
import { color } from '../color';
import { Form, Layer } from '../Layer';
import { GLOBE_RADIUS, toPlace, toSphere, type Place } from '../models/earth';
import { Recurring } from '../Recurring';
import { turnHandle } from '../turnHandle';
import { Turntable } from '../Turntable';
import { ignoreFailure, type Frame, type Handle, type Point, type Stage, type StageContext } from './Stage';

const TILT = 0.5;
const SIDE = -2.05;
/** How close the globe comes by itself to show a guess next to the city. */
const CLOSEST_REVEAL = 6;
const DISTANCE = 8.2;
const DENSITY = 0.62;
const PORTRAIT_RETREAT = 1.6;
/** The part of a tour in which the view catches up with it, from wherever it was. */
const CATCH_UP = 0.55;
const REVEAL_RATE = 2;
const DRIFT_DELAY = 2.5; // seconds after the last touch
/** The cat leaves the globe alone for this long after the last touch, in seconds. */
const RESPECT = 4;
/** The same for the end of the game, where it turns faster and picks up sooner. */
const FINALE_DELAY = 1.5;
export const MAX_ZOOM = 10;
/** From the camera to the globe during the game. On tall screens the final score needs more room. */
const GAME_DISTANCE = { landscape: 6.9, portrait: 9.8, portraitFinale: 13.5 };

/** What the game sees of the globe, once per frame. */
export interface GlobeView {
  frame: Frame;
  camera: PerspectiveCamera;
  transform: Matrix4;
  center: Vector3;
  /** 0 in the About section, 1 once the game has the globe. */
  focus: number;
  /** 1 for the whole globe, up to `MAX_ZOOM`. */
  zoom: number;
  /** On the ground nearest to the camera, in CSS pixels. */
  pixelsPerRadian: number;
  /** The size of an average point. */
  pointSize: number;
}

/** A way over the globe for the view to follow. Seconds count from the moment it sets off. */
export interface Tour {
  /** Where it ends. */
  readonly to: Place;
  /** Between both ends, in radians. */
  readonly angle: number;
  readonly landing: number;
  viewAt(seconds: number): Place;
}

/** Something that the game draws over the globe. */
export interface GlobeOverlay {
  readonly object: Object3D;
  /** How much of the dotted globe it hides, from 0 to 1. */
  readonly cover: number;
  update(view: GlobeView): void;
}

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
  private readonly cat = new Cat();
  private readonly swipe = new Recurring([7, 11], [25, 40]);
  /** What the game draws, and the cat. */
  readonly objects = [new Group(), this.cat.object] as const;
  /** 0 in the About section, 1 once the game has the globe. */
  focus = 0;
  /** 1 for the whole globe, up to `MAX_ZOOM`. */
  zoom = 1;
  /** On the ground nearest to the camera, in CSS pixels. */
  pixelsPerRadian = 1;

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
  private wantedZoom = 1;
  private distance: number = GAME_DISTANCE.landscape;
  private goal: { x: number; y: number } | null = null;
  /** The place to turn to. The goal follows from it, because the camera moves too. */
  private target: Place | null = null;
  /** On its way to the target. `x` and `y` are how the globe stood at the start. */
  private tour: { path: Tour; start: number; x: number; y: number; goalX: number } | null = null;
  private overlay: GlobeOverlay | null = null;

  constructor({ coordinates }: Profile) {
    this.homeOnGlobe = new Vector3(...toSphere(coordinates, GLOBE_RADIUS + 0.07));
    this.homeLongitude = toRadians(coordinates.longitude);
  }

  load(context: StageContext): void {
    void context.load('earth').then(({ attributes }) => {
      this.layer.a = attributes;
      context.invalidate();
    }, ignoreFailure);
    this.cat.load(context).catch((error: unknown) => console.error('Could not draw the cat.', error));
  }

  /** Calls back when the globe is tapped rather than turned. */
  onTap(listener: (point: Point) => void): () => void {
    this.tapListeners.add(listener);
    return () => this.tapListeners.delete(listener);
  }

  /** Shows something on the globe until the returned function is called. */
  attach(overlay: GlobeOverlay): () => void {
    this.overlay = overlay;
    this.objects[0].add(overlay.object);
    return () => {
      this.objects[0].remove(overlay.object);
      if (this.overlay === overlay) this.overlay = null;
    };
  }

  setPlaying(isPlaying: boolean): void {
    this.isPlaying = isPlaying;
    this.goal = this.target = this.tour = null;
    this.isFinale = false;
    this.wantedZoom = 1;
    if (!isPlaying) this.turntable.idle = DRIFT_DELAY;
  }

  /** The end of the game: the globe stands upright and turns by itself. */
  setFinale(isFinale: boolean): void {
    if (this.isFinale === isFinale) return;
    this.isFinale = isFinale;
    this.target = this.tour = null;
    this.goal = isFinale ? { x: this.turntable.targetX, y: -0.2 } : null;
  }

  zoomBy(factor: number): void {
    this.wantedZoom = clamp(this.wantedZoom * factor, 1, MAX_ZOOM);
  }

  zoomTo(zoom: number): void {
    this.wantedZoom = clamp(zoom, 1, MAX_ZOOM);
  }

  /** Travels along a path, and stays at its end, as close as it can while the start is in view. */
  follow(path: Tour): void {
    const { targetX: x, targetY: y } = this.turntable;
    this.target = path.to;
    this.tour = { path, start: this.frame?.time ?? 0, x, y, goalX: x };
    this.turntable.speedX = this.turntable.speedY = 0;
    this.zoomTo(Math.min(CLOSEST_REVEAL, 0.45 / Math.max(0.02, path.angle)));
  }

  /** Turns it by steps, for the arrow keys. */
  nudge(dx: number, dy: number): void {
    this.turntable.idle = 0;
    this.target = this.tour = null;
    const from = this.goal ?? { x: this.turntable.targetX, y: this.turntable.targetY };
    this.goal = { x: from.x + dx / this.zoom, y: clamp(from.y + dy / this.zoom, -2, 1) };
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
    this.turn(frame);
    this.density = lerp(DENSITY, 0.8, focus) * (1 - (this.overlay?.cover ?? 0));

    layer.pointScale = lerp(1, this.zoom ** -0.75, focus);
    layer.borders = clamp(1 - focus * 1.6);

    const spin = -this.homeLongitude + this.homeOffset + this.turntable.x;
    layer.transform.makeRotationX(TILT + this.turntable.y);
    layer.transform.multiply(SPIN.makeRotationY(spin)).setPosition(this.center);
    this.home.position.copy(this.homeOnGlobe).applyMatrix4(layer.transform);
  }

  afterFilming(frame: Frame, camera: PerspectiveCamera, pointSize: number, presence: number): void {
    this.camera = camera;
    const { viewport } = frame;
    const { screen, center, focus, zoom } = this;
    const middle = TOWARD.copy(center).project(camera);
    screen.x = (middle.x * 0.5 + 0.5) * viewport.width;
    screen.y = (0.5 - middle.y * 0.5) * viewport.height;
    const distance = camera.position.distanceTo(center);
    const focalLength = viewport.height / 2 / Math.tan(toRadians(camera.fov / 2));
    screen.radius = (GLOBE_RADIUS / Math.sqrt(distance * distance - GLOBE_RADIUS * GLOBE_RADIUS)) * focalLength;
    this.pixelsPerRadian = (GLOBE_RADIUS / (distance - GLOBE_RADIUS)) * focalLength;
    this.swipeByItself(frame, presence);
    this.cat.update(frame, screen, presence * clamp(1 - focus * 3));
    const { transform } = this.layer;
    this.overlay?.update({ frame, camera, transform, center, focus, zoom, pointSize, pixelsPerRadian: this.pixelsPerRadian });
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
    const isOnCat = this.cat.covers(point);
    if (!isOnCat && Math.hypot(point.x - x, point.y - y) > radius) return null;
    const ball = turnHandle(this.turntable, (from, to) => {
      // In the game the ground stays under the pointer, however close it is. Towards the poles a turn moves it less.
      const pixels = lerp(radius, this.pixelsPerRadian, this.focus);
      const reach = lerp(1, Math.max(0.2, Math.cos(TILT + this.turntable.y)), this.focus);
      return { dx: (to.x - from.x) / pixels / reach, dy: (to.y - from.y) / pixels };
    });
    return {
      ...ball,
      isPressable: isOnCat && !this.frame?.still,
      drag: (...movement) => {
        this.goal = this.target = this.tour = null;
        ball.drag(...movement);
      },
      release: (outcome, at) => {
        ball.release(outcome, at);
        if (outcome !== 'tap') return;
        if (isOnCat) this.cat.swipe();
        else for (const listener of this.tapListeners) listener(at);
      },
    };
  }

  /** Home starts a little off the middle, towards the text. */
  private get homeOffset(): number {
    return this.frame?.viewport.orientation === 'portrait' ? -0.3 : 0.1;
  }

  private turn({ dt, time, still }: Frame): void {
    const { turntable } = this;
    if (this.target) this.goal = this.goalFor(this.target);
    if (still) {
      if (this.goal) {
        turntable.targetX = this.goal.x;
        turntable.targetY = this.goal.y;
        this.goal = null;
      }
      turntable.snap();
      return;
    }
    this.followCat(dt);
    turntable.step(dt);
    if (turntable.isHeld) {
      this.tour = null;
    } else if (this.tour) {
      this.travel(this.tour, time);
    } else if (this.goal) {
      const pull = damping(3.6, dt);
      turntable.speedX = turntable.speedY = 0;
      turntable.targetX = lerp(turntable.targetX, this.goal.x, pull);
      turntable.targetY = lerp(turntable.targetY, this.goal.y, pull);
      // At the end of the game it starts to turn once it stands upright.
      if (this.isFinale && Math.abs(turntable.targetY - this.goal.y) < 0.01) this.goal = null;
    } else if (this.isPlaying) {
      if (this.isFinale) turntable.targetX += dt * 0.12 * clamp((turntable.idle - FINALE_DELAY) / 1.5);
    } else if (turntable.idle === Infinity) {
      turntable.targetX = 0.2 * Math.sin(time * 0.13);
    } else if (turntable.idle > DRIFT_DELAY) {
      turntable.targetX += dt * 0.05 * Math.min(1, (turntable.idle - DRIFT_DELAY) / 2);
    }
  }

  dispose(): void {
    this.cat.dispose();
  }

  /** Only while the globe has the screen, and nobody plays with it. */
  private swipeByItself({ dt, still }: Frame, presence: number): void {
    const { cat, swipe, turntable } = this;
    if (cat.isSwiping) return swipe.restart();
    if (still || presence < 1 || this.focus > 0) return;
    if (swipe.step(dt, cat.object.visible && !turntable.isHeld && turntable.idle > RESPECT)) cat.swipe();
  }

  /** The cat's paw takes the globe along, unless the visitor holds it. */
  private followCat(dt: number): void {
    const { turntable, cat } = this;
    if (turntable.isHeld) cat.spin = 0;
    if (!cat.spin) return;
    turntable.targetX += cat.spin * dt;
    turntable.idle = 0;
  }

  private travel(tour: NonNullable<GlobeStage['tour']>, time: number): void {
    const { turntable } = this;
    const { path, start, x, y } = tour;
    const seconds = time - start;
    const goal = this.goalFor(path.viewAt(seconds), tour.goalX);
    tour.goalX = goal.x;
    const caughtUp = smootherstep(clamp(seconds / (path.landing * CATCH_UP)));
    turntable.targetX = lerp(x, goal.x, caughtUp);
    turntable.targetY = lerp(y, goal.y, caughtUp);
    // The path is smooth already. Trailing it would only add the unevenness of the frames.
    turntable.x = turntable.targetX;
    turntable.y = turntable.targetY;
    if (seconds >= path.landing) this.tour = null;
  }

  /** How to turn the globe so that a place is straight below the camera, which is not straight above the middle. */
  private goalFor(place: Place, near = this.turntable.targetX): { x: number; y: number } {
    const [x, y, z] = toSphere(place, 1);
    const toCamera = TOWARD.copy(this.shot.position).sub(this.center).normalize();
    const reach = Math.hypot(x, z);
    // First around the axis, until the place is as far to the side as the camera. Then tilted to its height.
    const side = Math.asin(clamp(toCamera.x / Math.max(reach, 1e-6), -1, 1));
    const spin = side - toRadians(place.longitude);
    const tilt = Math.atan2(y, reach * Math.cos(side)) - Math.atan2(toCamera.y, toCamera.z);
    const turn = spin + this.homeLongitude - this.homeOffset;
    return {
      x: near + wrapAngle(turn - near),
      y: clamp(tilt - TILT, -2, 1),
    };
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
