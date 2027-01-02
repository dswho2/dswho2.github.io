import {
  Color,
  LinearSRGBColorSpace,
  PerspectiveCamera,
  Raycaster,
  Scene as ThreeScene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { FIELD_OF_VIEW } from '../lib/framing';
import { clamp, damping, lerp, smootherstep } from '../lib/math';
import { DragController } from './DragController';
import { HazeField } from './HazeField';
import { ModelLoader } from './models/ModelLoader';
import { ParticleField } from './ParticleField';
import { QualityGovernor } from './QualityGovernor';
import { ScrollMap } from './ScrollMap';
import type { Frame, LoadedModel, Point, Stage, StageContext, Viewport } from './stages/Stage';
import { createStages, type SceneContent, type StageName, type Stages } from './stages';

const POINTS_PER_SIDE = { large: 530, small: 280 };
const SMALL_SCREEN = 800;
/** The share of the points that a small screen gets in the larger surprises. */
const SMALL_DETAIL = 0.45;
/** The moment shown when motion is reduced. Any time will do, this one has a nice swell. */
const STILL_TIME = 8;
const MAX_STEP = 0.05; // seconds, so that nothing jumps after the tab was in the background

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /** Holds the sections, each with a `data-stage` attribute. Their order on the page is the order of the show. */
  page: HTMLElement;
  content: SceneContent;
}

type FrameListener = (frame: Frame) => void;

/** Draws the background: reads the scroll position, films the one or two stages on screen and tells the page about it. */
export class Scene {
  readonly stages: Stages;
  private readonly order: StageName[];
  private readonly elements: HTMLElement[];
  private readonly page: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new ThreeScene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW.landscape, 1, 0.05, 120);
  private readonly field: ParticleField;
  private readonly haze: HazeField;
  private readonly loader = new ModelLoader();
  private readonly governor = new QualityGovernor(devicePixelRatio);
  private readonly drag: DragController;
  private readonly frameListeners = new Set<FrameListener>();
  private readonly listeners = new AbortController();
  private readonly resizeObserver: ResizeObserver;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly raycaster = new Raycaster();
  private readonly background = new Color();
  private readonly lookAt = new Vector3();

  private readonly isSmall: boolean;
  private viewport: Viewport = { width: 1, height: 1, orientation: 'landscape', pixelRatio: 1 };
  private scrollMap: ScrollMap | null = null;
  private scroll = window.scrollY;
  private position = { index: 0, progress: 0 };
  private frame: Frame;
  private startTime = 0;
  private lastTime = 0;
  private stillFrameRequested = false;
  private isDisposed = false;
  /** Pointer in clip space, as it is for the points and smoothed for the camera, and how present it is. */
  private readonly pointer = { target: new Vector2(), smooth: new Vector2(), isInside: false, presence: 0 };
  /** Camera sway follows the pointer, but not while something is being dragged. */
  private sway = 0;

  constructor({ canvas, page, content }: SceneOptions) {
    this.canvas = canvas;
    this.page = page;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.stages = createStages(content);
    this.elements = [...page.querySelectorAll<HTMLElement>('[data-stage]')];
    this.order = this.elements.map((element) => element.dataset.stage as StageName);

    this.isSmall = window.innerWidth < SMALL_SCREEN;
    const side = this.isSmall ? POINTS_PER_SIDE.small : POINTS_PER_SIDE.large;
    this.field = new ParticleField(side, content.timeline, this.stages.sea.uniforms, this.stages.galaxy.hole);
    this.haze = new HazeField();
    this.scene.add(this.haze.overlay, this.field.points);
    for (const i of this.order.keys()) {
      for (const object of this.stageAt(i).objects ?? []) this.scene.add(object);
    }
    this.setStaticUniforms(content);
    this.frame = { time: 0, dt: 0, still: this.reducedMotion.matches, viewport: this.viewport, scroll: this.scroll };
    this.drag = new DragController((point) => this.findHandle(point));

    this.resizeObserver = new ResizeObserver(() => this.measure());
    this.resizeObserver.observe(canvas);
    this.resizeObserver.observe(page);
    this.measure();
    this.scroll = window.scrollY;
    this.position = this.scrollMap!.locate(this.scroll);

    const options = { signal: this.listeners.signal, passive: true };
    addEventListener('pointermove', this.onPointerMove, options);
    addEventListener('pointerdown', this.onPointerMove, options);
    document.addEventListener('pointerleave', () => (this.pointer.isInside = false), options);
    addEventListener('scroll', () => this.invalidate(), options);
    this.reducedMotion.addEventListener('change', () => this.start(), options);

    this.loadStages();
    this.start();
  }

  /** Brings a job to the middle of the screen. */
  scrollToJob(index: number): void {
    window.scrollTo({ top: this.stages.canyon.scrollFor(index, this.viewport.height) });
  }

  /** Calls back after each frame, when the camera and the stages are in place. */
  onFrame(listener: FrameListener): () => void {
    this.frameListeners.add(listener);
    this.invalidate();
    return () => this.frameListeners.delete(listener);
  }

  /** From the world to CSS pixels on the canvas. Overwrites and returns the vector. */
  toScreen(position: Vector3): Vector3 {
    position.project(this.camera);
    position.x = (position.x * 0.5 + 0.5) * this.viewport.width;
    position.y = (0.5 - position.y * 0.5) * this.viewport.height;
    return position;
  }

  /** Jumps to a section, unless it already has the screen. */
  settleOn(name: StageName): void {
    const { start, end } = this.scrollMap!.holds[this.order.indexOf(name)]!;
    if (this.scroll >= start && this.scroll <= end) return;
    this.scroll = (start + end) / 2;
    window.scrollTo({ top: this.scroll, behavior: 'instant' });
  }

  /**
   * How much of the screen belongs to a stage's own controls: 1 while it is settled, 0 while it is arriving or leaving.
   * It lets go early and comes back late, so the labels of two stages never mix.
   */
  presence(name: StageName): number {
    const { index, progress } = this.position;
    if (this.order[index] === name) return clamp(1 - progress * 4);
    if (this.order[index + 1] === name) return clamp(progress * 6 - 5);
    return 0;
  }

  /** How far a section is from having the screen, in screens. */
  distanceTo(name: StageName): number {
    return this.scrollMap!.distanceTo(this.order.indexOf(name), this.scroll) / this.viewport.height;
  }

  /** 0 to 1 over the time a section has the screen. */
  holdProgress(name: StageName, leadIn = 0): number {
    const { start, end } = this.scrollMap!.holds[this.order.indexOf(name)]!;
    return (this.scroll - start + leadIn * this.viewport.height) / (end - start || 1);
  }

  /** Where the top of a section's pinned screen is right now, in pixels from the top of the window. */
  pinTop(name: StageName): number {
    const { top, height } = this.scrollMap!.sections[this.order.indexOf(name)]!;
    const scrolled = window.scrollY - top;
    if (scrolled < 0) return -scrolled;
    return Math.min(0, height - this.viewport.height - scrolled);
  }

  get pointerInWindow(): Readonly<Vector2> {
    return this.pointer.target;
  }

  /** Draws one frame when motion is reduced. Otherwise every frame is drawn anyway. */
  invalidate = (): void => {
    if (!this.reducedMotion.matches || this.stillFrameRequested || this.isDisposed) return;
    this.stillFrameRequested = true;
    requestAnimationFrame((now) => {
      this.stillFrameRequested = false;
      if (!this.isDisposed) this.render(now);
    });
  };

  dispose(): void {
    this.isDisposed = true;
    this.listeners.abort();
    this.resizeObserver.disconnect();
    this.drag.dispose();
    this.loader.dispose();
    this.frameListeners.clear();
    this.field.dispose();
    this.haze.dispose();
    for (const i of this.order.keys()) this.stageAt(i).dispose?.();
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
  }

  private start(): void {
    this.renderer.setAnimationLoop(this.reducedMotion.matches ? null : this.render);
    this.invalidate();
  }

  private setStaticUniforms({ timeline }: SceneContent): void {
    const { uniforms } = this.field;
    const { palette } = this.stages.sea;
    uniforms.seaLow.value = palette.low;
    uniforms.seaMiddle.value = palette.middle;
    uniforms.seaHigh.value = palette.high;
    // Years count from the bottom of the wall, because full dates are too big for the precision of a shader.
    uniforms.canyonSpan.value.set(0, timeline.top - timeline.bottom);
    timeline.strata.forEach(({ start, end }, i) =>
      uniforms.canyonStrata.value[i]!.set(start - timeline.bottom, end - timeline.bottom, 0),
    );
    this.stages.galaxy.onModelShown = ({ model }) => {
      this.haze.show(model);
      if (this.reducedMotion.matches) this.haze.settle();
    };
  }

  private loadStages(): void {
    const cache = new Map<string, Promise<LoadedModel>>();
    const context: StageContext = {
      load: (id) => {
        let loaded = cache.get(id);
        if (!loaded) {
          loaded = this.loader.load(id, this.field.count).then((model) => ({ model, attributes: this.field.prepare(model) }));
          // A shape that fails to load is left out. Its section still has its text.
          loaded.catch((error: unknown) => console.error(`Could not draw ${id}.`, error));
          cache.set(id, loaded);
        }
        return loaded;
      },
      invalidate: this.invalidate,
      prepare: async (object) => void (await this.renderer.compileAsync(object, this.camera, this.scene)),
      detail: this.isSmall ? SMALL_DETAIL : 1,
    };
    const { index, progress } = this.position;
    const here = index + progress;
    const nearestFirst = [...this.order.keys()].sort((a, b) => Math.abs(a - here) - Math.abs(b - here));
    for (const i of nearestFirst) this.stageAt(i).load?.(context);
  }

  private stageAt(index: number): Stage {
    return this.stages[this.order[index]!];
  }

  private findHandle(point: Point) {
    const { index, progress } = this.position;
    const settled = progress < 0.25 ? index : progress > 0.85 ? index + 1 : null;
    if (settled === null) return null;
    return this.stageAt(settled).getHandle?.(point, this.frame, this.camera) ?? null;
  }

  private onPointerMove = ({ clientX, clientY }: PointerEvent): void => {
    const { width, height } = this.viewport;
    this.pointer.target.set((clientX / width) * 2 - 1, 1 - (clientY / height) * 2);
    this.pointer.isInside = true;
    if (this.drag?.isDragging) this.invalidate();
  };

  private measure(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const orientation = width < height ? 'portrait' : 'landscape';
    const sections = this.elements.map((element) => ({ top: element.offsetTop, height: element.offsetHeight }));
    this.scrollMap = new ScrollMap(sections, height, this.page.offsetTop + this.page.offsetHeight);
    this.stages.canyon.setSection(sections[this.order.indexOf('canyon')] ?? { top: 0, height });
    if (width !== this.viewport.width || height !== this.viewport.height) {
      this.viewport = { ...this.viewport, width, height, orientation };
      this.camera.aspect = width / height;
      this.camera.fov = FIELD_OF_VIEW[orientation];
      this.camera.updateProjectionMatrix();
      this.applyQuality();
    }
    this.invalidate();
  }

  private applyQuality(): void {
    const { width, height } = this.viewport;
    const { pixelRatio: limit, share } = this.governor.quality;
    const pixelRatio = Math.min(limit, devicePixelRatio);
    this.viewport = { ...this.viewport, pixelRatio };
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.haze.resize(width * pixelRatio, height * pixelRatio);
    this.field.setShare(share);
    // Fewer points are drawn larger, so the shapes keep their weight.
    this.field.uniforms.pointSize.value = (pixelRatio * 1.15 * Math.max(0.8, height / 900)) / Math.cbrt(share);
  }

  private render = (now: number): void => {
    this.advance(now);
    const { index, progress } = this.position;
    const from = this.stageAt(index);
    const to = this.stageAt(index + 1);
    if (progress < 1) from.update(this.frame);
    if (progress > 0) to.update(this.frame);
    this.film(from, to, index, progress);
    this.updateUniforms(from, to, progress);
    this.showObjects(from, to, progress);
    this.draw();
    for (const listener of this.frameListeners) listener(this.frame);
  };

  private advance(now: number): void {
    const seconds = now / 1000;
    const still = this.reducedMotion.matches;
    this.startTime ||= seconds;
    const elapsed = this.lastTime ? seconds - this.lastTime : 0;
    const dt = still ? 0 : Math.min(MAX_STEP, elapsed);
    this.lastTime = seconds;
    this.scroll = still ? window.scrollY : lerp(this.scroll, window.scrollY, damping(9, dt));
    this.position = this.scrollMap!.locate(this.scroll);
    const time = still ? STILL_TIME : seconds - this.startTime;
    this.frame = { time, dt, still, viewport: this.viewport, scroll: this.scroll };
    if (!still && elapsed < 0.5 && this.governor.sample(elapsed)) this.applyQuality();

    const { pointer } = this;
    pointer.smooth.lerp(pointer.target, damping(3, dt));
    pointer.presence = lerp(pointer.presence, pointer.isInside && !still ? 1 : 0, damping(3, dt));
    this.sway = lerp(this.sway, this.drag.isDragging ? 0 : 1, damping(5, dt));
  }

  /** Moves the camera between two shots, in an arc that dips closer halfway. */
  private film(from: Stage, to: Stage, index: number, progress: number): void {
    const { camera, pointer } = this;
    const calm = this.calm(from, to, progress);
    const { time, still, viewport } = this.frame;
    const eased = smootherstep(progress);
    const arc = Math.sin(progress * Math.PI);
    camera.position.lerpVectors(from.shot.position, to.shot.position, eased);
    camera.position.z -= arc * 1.5;
    if (viewport.orientation === 'portrait') {
      camera.position.z += lerp(from.shot.portraitRetreat, to.shot.portraitRetreat, eased);
    }
    if (!still) {
      const sway = this.sway * (1 - calm);
      camera.position.x += pointer.smooth.x * 0.32 * sway;
      camera.position.y += (pointer.smooth.y * 0.18 + Math.sin(time * 0.4) * 0.05) * sway;
    }
    camera.lookAt(this.lookAt.lerpVectors(from.shot.target, to.shot.target, eased));
    camera.rotateZ(arc * (index % 2 ? -0.08 : 0.08));
    camera.updateMatrixWorld();
  }

  private calm(from: Stage, to: Stage, progress: number): number {
    return lerp(from.calm ?? 0, to.calm ?? 0, progress);
  }

  private showObjects(from: Stage, to: Stage, progress: number): void {
    this.order.forEach((_, i) => {
      const stage = this.stageAt(i);
      const isShown = (stage === from && progress < 1) || (stage === to && progress > 0);
      for (const object of stage.objects ?? []) object.visible = isShown;
      if (isShown) stage.afterFilming?.(this.frame, this.camera, this.field.uniforms.pointSize.value, this.presence(this.order[i]!));
    });
  }

  private updateUniforms(from: Stage, to: Stage, progress: number): void {
    const { uniforms } = this.field;
    const { frame, camera, pointer } = this;
    const eased = smootherstep(progress);
    uniforms.time.value = frame.time;
    uniforms.progress.value = progress;
    uniforms.density.value = lerp(from.density, to.density, eased);
    this.field.points.visible = uniforms.density.value > 0.001;
    this.background.lerpColors(from.background, to.background, eased);
    this.field.setLayers(from.layer, to.layer);

    this.raycaster.setFromCamera(pointer.target, camera);
    const { origin, direction } = this.raycaster.ray;
    uniforms.rayOrigin.value.copy(origin);
    uniforms.rayDirection.value.copy(direction);
    uniforms.rayStrength.value = pointer.presence * (1 - this.calm(from, to, progress));
    const toWater = -origin.y / direction.y;
    if (toWater > 0 && toWater < 22) {
      uniforms.seaPointer.value.set(origin.x + direction.x * toWater, origin.z + direction.z * toWater, pointer.presence);
    } else {
      uniforms.seaPointer.value.z *= 1 - damping(6, frame.dt);
    }

    const leading = progress < 0.5 ? from : to;
    const settled = clamp(Math.abs(progress - 0.5) * 6 - 2);
    uniforms.highlight.value.set(0, 0, 0, 0);
    leading.getHighlight?.(frame, camera, uniforms.highlight.value);
    uniforms.highlight.value.w *= settled;

    const { canyon } = this.stages;
    uniforms.canyonYear.value = canyon.year - canyon.timeline.bottom;
    uniforms.canyonReach.value = canyon.reach(frame);
    canyon.emphasis.forEach((value, i) => (uniforms.canyonStrata.value[i]!.z = value));
  }

  private draw(): void {
    const { index, progress } = this.position;
    const galaxyIndex = this.order.indexOf('galaxy');
    const strength = index === galaxyIndex ? 1 - progress : index + 1 === galaxyIndex ? progress : 0;
    this.haze.render(this.renderer, this.camera, {
      transform: this.stages.galaxy.layer.transform,
      // It goes out as soon as the galaxy starts to fall into the black hole.
      strength:
        strength *
        clamp(1 - 1.5 * Math.abs(this.stages.galaxy.layer.collapse)) *
        (this.viewport.orientation === 'portrait' ? 0.75 : 1),
      pointSize: this.field.uniforms.pointSize.value,
      dt: this.frame.dt,
    });
    this.renderer.setClearColor(this.background, 1);
    this.renderer.render(this.scene, this.camera);
    this.field.afterRender();
  }
}
