import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  TextureLoader,
  Vector3,
  type BufferGeometry,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import { clamp, damping, lerp, toRadians } from '../../lib/math';
import fragmentShader from '../shaders/boat.frag.glsl?raw';
import { withParts } from '../shaders';
import edgesFragmentShader from '../shaders/boatEdges.frag.glsl?raw';
import edgesVertexShader from '../shaders/boatEdges.vert.glsl?raw';
import vertexShader from '../shaders/boat.vert.glsl?raw';
import type { Frame, Handle, Point } from '../stages/Stage';
import { Floating } from './Floating';
import { createBoatEdges, HALF_HEIGHT, HALF_WIDTH } from './paperBoat';
import { MAX_RINGS, WAKE_HEIGHT, type Water } from './water';

/** Where it sails, in world units. `home` is where it starts, `near` is closest to the viewer. */
const COURSE = {
  landscape: { home: 1, near: 2, far: -9, scale: 0.3, margin: 0.6 },
  portrait: { home: 1.8, near: 2.8, far: -6.5, scale: 0.26, margin: 0.35 },
};
/** How far below the water its keel lies, as a part of its size. */
const DRAUGHT = 0.15;
/** Width of the line along its edges, in pixels. */
const EDGE_WIDTH = 2.4;
const DOT_COLUMNS = 54; // how finely the print shows on the paper
const UNFOLD_TIME = 1.5; // seconds
const FOLD_TIME = 1.2;
const TOP_SPEED = 6;
/** How strongly it slides down the side of a wave. */
const SLIDE = 0.9;
const WAKE_SPEED = 0.9;
const WAKE_SPACING = 0.55;
const THROW_WINDOW = 120; // milliseconds of hand movement that set the speed of a throw
const READING_DISTANCE = 4; // from the camera, once it is open

/** A rectangle on the page, in CSS pixels. */
export interface PageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const smooth = (x: number) => x * x * (3 - 2 * x);

/** The resume, folded into a paper boat. It floats, drifts, can be dragged and thrown, and unfolds to be read. */
export class Boat {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly edges: Points<BufferGeometry, ShaderMaterial>;
  private readonly floating: Floating;
  /** Where it is on the screen, for the button that covers it. */
  readonly screen = { x: 0, y: 0, radius: 0, isReachable: false };
  private isHovered = false;
  private readonly water: Water;
  private readonly uniforms;
  private readonly position = { x: Number.NaN, z: 0 };
  private readonly velocity = { x: 0, z: 0 };
  private course: number | null = null;
  private sinceWake = 0;
  /** 0 afloat, 1 open in front of the reader. */
  private progress = 0;
  private readingAt: PageRect | null = null;
  private hand: { target: Point | null; trail: { x: number; z: number; at: number }[] } | null = null;
  private camera: PerspectiveCamera | null = null;
  private frame: Frame | null = null;
  private loaded = 0;

  constructor(water: Water) {
    this.water = water;
    this.floating = new Floating(water);
    const blank = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    blank.needsUpdate = true;
    this.uniforms = {
      ...water.uniforms,
      page: { value: blank as Texture },
      pageDetail: { value: 0 },
      time: { value: 0 },
      fold: { value: 1 },
      risen: { value: 0 },
      opacity: { value: 0 },
      hover: { value: 0 },
      afloat: { value: true },
      pixelsPerUnit: { value: 1 },
      lineWidth: { value: 1 },
    };
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      defines: { MAX_RINGS, HALF_WIDTH, HALF_HEIGHT },
      vertexShader: withParts(vertexShader),
      fragmentShader: withParts(fragmentShader),
      transparent: true,
      side: DoubleSide,
    });
    this.mesh = new Mesh(new PlaneGeometry(2 * HALF_WIDTH, 2 * HALF_HEIGHT, 68, 176), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;

    const edges = new ShaderMaterial({
      uniforms: this.uniforms,
      defines: { MAX_RINGS, HALF_WIDTH, HALF_HEIGHT },
      vertexShader: withParts(edgesVertexShader),
      fragmentShader: edgesFragmentShader,
      transparent: true,
      depthWrite: false,
    });
    this.edges = new Points(createBoatEdges(), edges);
    this.edges.frustumCulled = false;
    this.edges.renderOrder = 3;
    this.mesh.add(this.edges);
  }

  /** Without a page it is a boat of plain paper. */
  async load(pageUrl: string | null): Promise<void> {
    if (pageUrl) {
      const texture = await new TextureLoader().loadAsync(pageUrl);
      texture.minFilter = LinearMipmapLinearFilter;
      texture.magFilter = LinearFilter;
      texture.anisotropy = 8;
      this.uniforms.page.value = texture;
      // One dot averages a little less than the patch of page it stands for.
      this.uniforms.pageDetail.value = Math.log2(texture.image.width / DOT_COLUMNS) - 1.24;
    }
    this.loaded = 1;
  }

  /** How far it has risen from the sea towards the reader. */
  get risen(): number {
    return smooth(clamp(this.progress * 1.5));
  }

  get isOpen(): boolean {
    return this.progress === 1;
  }

  unfold(rect: PageRect): void {
    this.readingAt = rect;
    this.hand = null;
  }

  foldUp(): void {
    this.readingAt = null;
  }

  /** Lights it up under the mouse, or while it has the keyboard focus. */
  setHovered(isHovered: boolean): void {
    this.isHovered = isHovered;
  }

  covers(point: Point): boolean {
    const { x, y, radius, isReachable } = this.screen;
    return isReachable && Math.hypot(point.x - x, point.y - y) < radius;
  }

  /** Drag to sail it, let go to throw it. */
  readonly handle: Handle = {
    isGrabbable: true,
    includesButtons: true,
    grab: () => {
      this.hand = { target: null, trail: [] };
    },
    drag: (_from, to) => {
      const spot = this.hand && this.seaLevelAt(to);
      if (!spot) return;
      const now = performance.now();
      this.hand!.target = to;
      this.hand!.trail = [...this.hand!.trail, { ...spot, at: now }].filter(({ at }) => now - at < THROW_WINDOW);
    },
    release: (outcome) => {
      const trail = this.hand?.trail ?? [];
      const first = trail[0];
      const last = trail.at(-1);
      this.hand = null;
      if (outcome === 'tap') return;
      const seconds = first && last ? (last.at - first.at) / 1000 : 0;
      const isThrown = last && performance.now() - last.at < 90 && seconds > 0.01;
      this.velocity.x = isThrown ? (last.x - first!.x) / seconds : 0;
      this.velocity.z = isThrown ? (last.z - first!.z) / seconds : 0;
      const speed = Math.hypot(this.velocity.x, this.velocity.z);
      if (speed > TOP_SPEED) {
        this.velocity.x *= TOP_SPEED / speed;
        this.velocity.z *= TOP_SPEED / speed;
      }
    },
  };

  /** `presence` is 1 while the first screen is shown and 0 once it has scrolled away. */
  update(frame: Frame, camera: PerspectiveCamera, presence: number): void {
    const { dt, time, still, viewport } = frame;
    const course = COURSE[viewport.orientation];
    this.frame = frame;
    this.camera = camera;
    if (Number.isNaN(this.position.x)) {
      this.position.z = course.home;
      this.position.x = this.reachAt(course.home) * 0.45;
    }
    const isReading = this.readingAt !== null;
    if (still) this.progress = isReading ? 1 : 0;
    else this.progress = clamp(this.progress + (isReading ? dt / UNFOLD_TIME : -dt / FOLD_TIME));
    if (!still && !isReading) {
      if (this.hand?.target) this.follow(this.hand.target, dt);
      else this.drift(time, dt);
      this.move(dt);
    }
    this.place(dt);

    const { uniforms, progress, risen } = this;
    uniforms.time.value = time;
    uniforms.lineWidth.value = EDGE_WIDTH * viewport.pixelRatio;
    uniforms.pixelsPerUnit.value = ((viewport.height / 2) * viewport.pixelRatio) / Math.tan(toRadians(camera.fov / 2));
    uniforms.risen.value = risen;
    uniforms.fold.value = 1 - smooth(clamp(progress * 1.35 - 0.35));
    uniforms.afloat.value = risen < 0.05;
    const isLit = (this.isHovered || this.hand) && !isReading;
    uniforms.hover.value = lerp(uniforms.hover.value, isLit ? 1 : 0, still ? 1 : damping(3.2, dt));
    uniforms.opacity.value = this.loaded * clamp(Math.max(presence * 1.8 - 0.3, progress * 3));
    this.mesh.visible = uniforms.opacity.value > 0;
    this.screen.isReachable = presence > 0.6 && progress === 0 && this.loaded > 0;
  }

  /** Where it floats, seen from above. */
  get spot(): Readonly<{ x: number; z: number }> {
    return this.position;
  }

  dispose(): void {
    this.uniforms.page.value.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.edges.geometry.dispose();
    this.edges.material.dispose();
  }

  /** Half the width of the visible sea at a depth, less a margin. */
  private reachAt(z: number): number {
    const { fov, aspect, position } = this.camera!;
    const depth = Math.max(1, position.z - z);
    return depth * Math.tan(toRadians(fov / 2)) * aspect - COURSE[this.frame!.viewport.orientation].margin;
  }

  private follow(target: Point, dt: number): void {
    const spot = this.seaLevelAt(target);
    if (!spot) return;
    const pull = damping(16, dt);
    const react = damping(10, dt);
    for (const axis of ['x', 'z'] as const) {
      const step = (spot[axis] - this.position[axis]) * pull;
      this.velocity[axis] += (step / Math.max(dt, 0.004) - this.velocity[axis]) * react;
      // `move` adds the velocity, so this leaves exactly the step.
      this.position[axis] += step - this.velocity[axis] * dt;
    }
  }

  /** A slow loop out towards the horizon, across and back. It glides along its keel, slides down the waves, and a splash pushes it. */
  private drift(time: number, dt: number): void {
    const course = COURSE[this.frame!.viewport.orientation];
    const outward = (0.5 - 0.5 * Math.cos(time * 0.1)) ** 1.9;
    const goalZ = lerp(course.home, course.far + 1.5, outward);
    const goalX = this.reachAt(goalZ) * 0.62 * Math.sin(time * 0.13 + 0.8);
    const { position, velocity, water, floating } = this;
    const toX = goalX - position.x;
    const toZ = goalZ - position.z;
    const distance = Math.hypot(toX, toZ);
    this.course = distance > 0.3 ? Math.atan2(toZ, toX) : null;
    const wind = Math.min(0.34, distance * 0.3) / Math.max(distance, 0.01);

    // Water holds the hull from the side, but lets it run ahead.
    const cos = Math.cos(floating.heading);
    const sin = Math.sin(floating.heading);
    const ahead = velocity.x * cos + velocity.z * sin;
    const aside = velocity.z * cos - velocity.x * sin;
    const dragAhead = -ahead * (0.5 + 0.25 * Math.abs(ahead));
    const dragAside = -aside * (1.1 + 0.6 * Math.abs(aside));
    const span = 0.35;
    const slopeX = (water.height(position.x + span, position.z) - water.height(position.x - span, position.z)) / (2 * span);
    const slopeZ = (water.height(position.x, position.z + span) - water.height(position.x, position.z - span)) / (2 * span);
    let pushX = toX * wind + dragAhead * cos - dragAside * sin - slopeX * SLIDE;
    let pushZ = toZ * wind + dragAhead * sin + dragAside * cos - slopeZ * SLIDE;
    for (const { x, z, height, start } of this.water.rings) {
      if (height < WAKE_HEIGHT) continue;
      const dx = position.x - x;
      const dz = position.z - z;
      const away = Math.hypot(dx, dz) || 0.01;
      const age = time - start;
      const front = away - 2.3 * age;
      const push = (Math.min(height, 0.7) * 13 * Math.exp(-front * front * 2) * Math.exp(-age * 0.6)) / (1 + away * 0.3);
      pushX += (dx / away) * push;
      pushZ += (dz / away) * push;
    }
    velocity.x += pushX * dt;
    velocity.z += pushZ * dt;
  }

  private move(dt: number): void {
    const { position, velocity } = this;
    const course = COURSE[this.frame!.viewport.orientation];
    position.x += velocity.x * dt;
    position.z += velocity.z * dt;
    const reach = this.reachAt(position.z);
    if (Math.abs(position.x) > reach) {
      position.x = clamp(position.x, -reach, reach);
      if (velocity.x * position.x > 0) velocity.x *= -0.45;
    }
    if (position.z > course.near || position.z < course.far) {
      position.z = clamp(position.z, course.far, course.near);
      velocity.z *= -0.35;
    }
    const speed = Math.hypot(velocity.x, velocity.z);
    this.sinceWake += speed * dt;
    if (speed > WAKE_SPEED && this.sinceWake > WAKE_SPACING) {
      this.sinceWake = 0;
      const behind = 0.3 / speed;
      this.water.disturb(position.x - velocity.x * behind, position.z - velocity.z * behind, Math.min(0.16, 0.05 * speed));
    }
  }

  /** Floats on the water, or comes up to the reader. */
  private place(dt: number): void {
    const { mesh, position, velocity, floating } = this;
    const { x, z } = position;
    const { scale } = COURSE[this.frame!.viewport.orientation];
    const speed = Math.hypot(velocity.x, velocity.z);
    const course = this.hand || speed > 0.8 ? (speed > 0.15 ? Math.atan2(velocity.z, velocity.x) : null) : this.course;
    floating.step(x, z, velocity, course, scale, dt);

    const { heading } = floating;
    const climb = floating.pitch.value;
    const lean = floating.roll.value;
    const ahead = AHEAD.set(Math.cos(heading) * Math.cos(climb), Math.sin(climb), Math.sin(heading) * Math.cos(climb));
    const across = ACROSS.set(-Math.sin(heading) * Math.cos(lean), Math.sin(lean), Math.cos(heading) * Math.cos(lean));
    const up = SLOPE.crossVectors(across, ahead).normalize();
    across.crossVectors(ahead, up);
    mesh.quaternion.setFromRotationMatrix(BASIS.makeBasis(ahead, up, across));
    mesh.position.set(x, floating.heave.value - DRAUGHT * scale, z);
    mesh.scale.setScalar(scale);
    this.updateScreen(scale);

    const { risen } = this;
    if (risen > 0) this.bringToReader(risen);
  }

  private updateScreen(scale: number): void {
    const { mesh, screen } = this;
    const { width, height } = this.frame!.viewport;
    const camera = this.camera!;
    const middle = OFFSET.set(0, 0.45 * scale, 0).applyQuaternion(mesh.quaternion).add(mesh.position);
    const pixelsPerUnit = height / 2 / Math.tan(toRadians(camera.fov / 2)) / Math.max(0.1, -ACROSS.copy(middle).applyMatrix4(camera.matrixWorldInverse).z);
    middle.project(camera);
    screen.x = (middle.x * 0.5 + 0.5) * width;
    screen.y = (0.5 - middle.y * 0.5) * height;
    screen.radius = Math.max(30, scale * 1.15 * pixelsPerUnit);
  }

  private lastRect: PageRect = { left: 0, top: 0, width: 1, height: 1 };

  private bringToReader(risen: number): void {
    const { mesh } = this;
    const camera = this.camera!;
    const { width, height } = this.frame!.viewport;
    if (this.readingAt) this.lastRect = this.readingAt;
    const rect = this.lastRect;
    const unit = (2 * READING_DISTANCE * Math.tan(toRadians(camera.fov / 2))) / height;
    const spot = OFFSET.set(
      (rect.left + rect.width / 2 - width / 2) * unit,
      (height / 2 - rect.top - rect.height / 2) * unit,
      -READING_DISTANCE,
    ).applyMatrix4(camera.matrixWorld);
    mesh.position.lerp(spot, risen);
    mesh.quaternion.slerp(TURN.setFromRotationMatrix(camera.matrixWorld), risen);
    SCALE.set((rect.width * unit) / (2 * HALF_WIDTH), (rect.height * unit) / (2 * HALF_HEIGHT), 1);
    SCALE.z = SCALE.y;
    mesh.scale.lerp(SCALE, risen);
  }

  /** The spot on the water under the pointer, at the height the boat floats at. */
  private seaLevelAt({ x, y }: Point): { x: number; z: number } | null {
    const camera = this.camera;
    if (!camera || !this.frame) return null;
    const { width, height, orientation } = this.frame.viewport;
    const course = COURSE[orientation];
    const origin = camera.position;
    // Held by the sail, so the water is a little below the pointer.
    const held = y + this.screen.radius * 0.35;
    const ray = OFFSET.set((x / width) * 2 - 1, 1 - (held / height) * 2, 0.5).unproject(camera).sub(origin).normalize();
    const reach = ray.y < -0.03 ? (this.mesh.position.y + DRAUGHT * course.scale - origin.y) / ray.y : Infinity;
    const z = reach > 0 && reach < 60 ? origin.z + ray.z * reach : course.far;
    const depth = clamp(z, course.far, course.near);
    return { x: origin.x + (ray.x * (depth - origin.z)) / ray.z, z: depth };
  }
}

// Scratch objects, so that no frame has to allocate.
const SLOPE = new Vector3();
const OFFSET = new Vector3();
const AHEAD = new Vector3();
const ACROSS = new Vector3();
const SCALE = new Vector3();
const BASIS = new Matrix4();
const TURN = new Quaternion();
