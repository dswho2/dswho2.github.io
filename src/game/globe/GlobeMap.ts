import { Group, Matrix4, Vector2, Vector3, Vector4, type Texture, type Vector3Like } from 'three';
import { clamp, lerp, smootherstep } from '../../lib/math';
import { GLOBE_RADIUS, toSphere, type Place } from '../../scene/models/earth';
import type { GlobeOverlay, GlobeView } from '../../scene/stages/GlobeStage';
import type { Atlas, Region } from './Atlas';
import { GlobeLines, type LineStyle } from './GlobeLines';
import { Pins } from './Pins';
import { findShores, islandZoom, NEVER } from './shores';
import { Surface } from './Surface';

export const COLORS = {
  guess: [1, 0.48, 0.32],
  answer: [1, 0.95, 0.72],
} as const;
/** The countries after a guess. */
export const OUTLINES = {
  guessed: { color: [1, 0.6, 0.44], width: 2.2, rest: 1 },
  city: { color: [1, 0.86, 0.5], width: 2.2, rest: 1 },
  cityInFinale: { color: [1, 0.86, 0.5], width: 1.7, rest: 1 },
  crossed: { color: [0.66, 0.93, 1], width: 1.7, rest: 0.85 },
} as const satisfies Record<string, LineStyle>;
const FLIGHT: Omit<LineStyle, 'color'> = { width: 2.6, rest: 1 };

/** With reduced motion time stands still. Then everything that waits for its moment is shown at once. */
const ALL_SHOWN = 100;
const FADE_IN = 0.6; // seconds
const PULSE = { duration: 2.2, speed: 0.95 }; // seconds, and radians per second
/** The order in which things are painted over each other. The dots of the scene come first, at 0. */
const ORDER = { surface: 1, shores: 2, lines: 3, pins: 4 };

/** Pins shrink on the globe as it comes closer, so that they hardly grow on the screen. */
export const pinScaleAt = (zoom: number) => zoom ** -0.7;

/** Shared by everything on the globe, so that each is set in one place. */
const createUniforms = () => ({
  globe: { value: new Matrix4() },
  center: { value: new Vector3() },
  inverseProjection: { value: new Matrix4() },
  cameraWorld: { value: new Matrix4() },
  resolution: { value: new Vector2() },
  radius: { value: GLOBE_RADIUS },
  time: { value: 0 },
  opacity: { value: 0 },
  zoom: { value: 1 },
  lineWidth: { value: 1 },
  pixelRatio: { value: 1 },
  pixelsPerRadian: { value: 1 },
  pointSize: { value: 1 },
  pinScale: { value: 1 },
  pulse: { value: new Vector4(0, 1, 0, -1) },
});
export type GlobeUniforms = ReturnType<typeof createUniforms>;

/** The globe of the game: a satellite map with its shores, and what a guess adds to it. Delays are in seconds from now. */
export class GlobeMap implements GlobeOverlay {
  readonly object = new Group();
  /** 1 once the map has replaced the dotted globe. Until it has loaded, the game runs on that one. */
  cover = 0;
  private readonly uniforms = createUniforms();
  private readonly lines = new GlobeLines(this.uniforms, { isAnimated: true, renderOrder: ORDER.lines });
  private readonly pins = new Pins(this.uniforms, ORDER.pins);
  private surface: Surface | null = null;
  private shores: GlobeLines | null = null;
  /** The zoom from which a shore shows, and how many pieces of line there are up to it. Both only go up. */
  private shoreSteps: { zoom: number; count: number }[] = [];
  private loaded = 0;
  private now = 0;
  private pulseStart = -Infinity;

  constructor() {
    this.object.add(this.lines.mesh, this.pins.points);
  }

  /** Switches from the dotted globe to the map. */
  show(atlas: Atlas, picture: Texture): void {
    this.surface = new Surface(this.uniforms, atlas, picture, ORDER.surface);
    this.shores = new GlobeLines(this.uniforms, { isAnimated: false, renderOrder: ORDER.shores });
    for (const { line, zoom } of findShores(atlas)) {
      this.shores.trace(line, zoom);
      this.shoreSteps.push({ zoom: zoom * 0.8, count: this.shores.count });
    }
    this.shores.upload();
    this.shores.seal();
    this.object.add(this.surface.mesh, this.shores.mesh);
  }

  clear(): void {
    this.lines.clear();
    this.pins.clear();
    this.pulseStart = -Infinity;
  }

  /** Shows everything added since `clear`. */
  commit(): void {
    this.lines.upload();
    this.pins.upload();
  }

  pin(place: Place, color: keyof typeof COLORS, delay: number): void {
    this.pins.add(place, COLORS[color], this.now + delay, color === 'answer' ? 1.5 : 1);
  }

  /** A line through the air, along the shortest way. It fades from the color of the guess to that of the answer. */
  flight(from: Place, to: Place, delay: number, duration: number): void {
    const a = new Vector3(...toSphere(from, 1));
    const b = new Vector3(...toSphere(to, 1));
    const angle = a.angleTo(b);
    const steps = Math.round(clamp(angle * 90, 16, 160));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const point = a.clone().multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(b, Math.sin(t * angle));
      point.setLength(GLOBE_RADIUS + 0.006 + Math.sin(t * Math.PI) * Math.min(0.42, angle * 0.24));
      const { guess, answer } = COLORS;
      const color = [lerp(guess[0], answer[0], t), lerp(guess[1], answer[1], t), lerp(guess[2], answer[2], t)] as const;
      this.lines.add(point, i < steps ? 0 : -1, { style: { ...FLIGHT, color }, time: this.now + delay + t * duration });
    }
  }

  /** The border of a country, drawn outwards from a place in it. */
  outline({ rings }: Region, from: Place, delay: number, style: LineStyle): void {
    const origin = new Vector3(...toSphere(from, 1));
    const spot = new Vector3();
    const styleAt = (point: Vector3Like) => ({
      style,
      time: this.now + delay + Math.min(1.1, origin.angleTo(spot.copy(point)) * 2.2),
    });
    rings.forEach(({ line }, i) => {
      // Its mainland always shows, even when it is as small as Malta.
      const zoom = i ? islandZoom(line) : 0;
      if (zoom !== NEVER) this.lines.trace(line, zoom, styleAt);
    });
  }

  /** A ring of light that spreads over the map. */
  pulse(place: Place, delay: number): void {
    this.uniforms.pulse.value.set(...toSphere(place, 1), -1);
    this.pulseStart = this.now + delay;
  }

  update({ frame, camera, transform, center, focus, zoom, pixelsPerRadian, pointSize }: GlobeView): void {
    const { time, dt, still, viewport } = frame;
    const { uniforms, surface, shores } = this;
    this.now = time;
    if (surface) this.loaded = still ? 1 : Math.min(1, this.loaded + dt / FADE_IN);
    this.cover = clamp((focus - 0.25) / 0.6) * smootherstep(this.loaded);
    this.object.visible = focus > 0.01;
    if (!this.object.visible) return;

    uniforms.globe.value.copy(transform);
    uniforms.center.value.copy(center);
    uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
    uniforms.cameraWorld.value.copy(camera.matrixWorld);
    uniforms.resolution.value.set(viewport.width, viewport.height).multiplyScalar(viewport.pixelRatio);
    uniforms.time.value = still ? time + ALL_SHOWN : time;
    uniforms.opacity.value = focus;
    uniforms.zoom.value = zoom;
    uniforms.lineWidth.value = Math.min(1.5, (viewport.orientation === 'portrait' ? 0.7 : 0.85) + 0.16 * zoom);
    uniforms.pixelRatio.value = viewport.pixelRatio;
    uniforms.pixelsPerRadian.value = pixelsPerRadian * viewport.pixelRatio;
    uniforms.pointSize.value = pointSize * zoom ** 0.25;
    uniforms.pinScale.value = pinScaleAt(zoom);
    const pulseAge = time - this.pulseStart;
    uniforms.pulse.value.w = !still && pulseAge >= 0 && pulseAge < PULSE.duration ? pulseAge * PULSE.speed : -1;

    if (!surface || !shores) return;
    surface.mesh.visible = shores.mesh.visible = this.cover > 0;
    surface.mesh.material.uniforms.opacity!.value = this.cover;
    shores.mesh.material.uniforms.opacity!.value = this.cover;
    shores.mesh.geometry.instanceCount = this.shoresAt(zoom);
  }

  /** Frees the GPU. It can be shown again after that. */
  dispose(): void {
    if (this.surface && this.shores) this.object.remove(this.surface.mesh, this.shores.mesh);
    this.surface?.dispose();
    this.shores?.dispose();
    this.surface = this.shores = null;
    this.shoreSteps = [];
    this.loaded = this.cover = 0;
    this.lines.dispose();
    this.pins.dispose();
  }

  /** Shores are in the order in which they appear, so the ones that are still hidden cost nothing. */
  private shoresAt(zoom: number): number {
    let low = 0;
    let high = this.shoreSteps.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.shoreSteps[middle]!.zoom <= zoom) low = middle + 1;
      else high = middle;
    }
    return low ? this.shoreSteps[low - 1]!.count : 0;
  }
}
