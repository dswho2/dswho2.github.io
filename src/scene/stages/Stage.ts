import type { Color, PerspectiveCamera, Vector3, Vector4 } from 'three';
import type { Orientation } from '../../lib/framing';
import type { ModelAttributes, Layer } from '../Layer';
import type { ModelId } from '../models/registry';
import type { PointModel } from '../models/PointCloud';
import type { Turntable } from '../Turntable';

export interface Viewport {
  width: number;
  height: number;
  orientation: Orientation;
}

/** Everything that changes from one frame to the next. */
export interface Frame {
  /** Seconds since the scene started. Stands still when motion is reduced. */
  time: number;
  dt: number;
  /** True when the visitor prefers reduced motion. Changes then happen at once and nothing moves by itself. */
  still: boolean;
  viewport: Viewport;
  /** Scroll position of the page, smoothed. */
  scroll: number;
}

export interface LoadedModel {
  model: PointModel;
  attributes: ModelAttributes;
}

/** What a stage may ask of the scene. */
export interface StageContext {
  load(id: ModelId): Promise<LoadedModel>;
  /** Draws a frame soon. Only matters when motion is reduced, because nothing is drawn in between then. */
  invalidate(): void;
}

/** The scene already reports models that fail to load, and a stage without one simply stays empty. */
export const ignoreFailure = (): void => undefined;

export interface Shot {
  position: Vector3;
  target: Vector3;
  /** Extra distance to the camera on tall screens. */
  portraitRetreat: number;
}

/** Something on a stage that can be dragged. */
export interface Handle {
  turntable: Turntable;
  /** Turns a pointer movement, in CSS pixels, into radians. */
  toTurn(from: Point, to: Point): { dx: number; dy: number };
  /** True when buttons on top of it, such as star labels, can start a drag too. */
  includesButtons?: boolean;
  onDrag?(): void;
  onRelease?(dragged: boolean): void;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * One section's share of the background: a shape, how it is lit and filmed, and how it moves.
 * To add a section, write a stage, register it in `stages/index.ts` and give the section that `data-stage` name.
 */
export interface Stage {
  readonly layer: Layer;
  readonly shot: Shot;
  readonly background: Color;
  readonly density: number;
  /** Called once, for the sections nearest to the visitor first. */
  load?(context: StageContext): void;
  /** Called for each frame in which any of the stage is on screen. */
  update(frame: Frame): void;
  /** A point to light up: its position, and how strongly. */
  getHighlight?(frame: Frame, camera: PerspectiveCamera, out: Vector4): void;
  /** What a pointer at this spot can take hold of, if anything. */
  getHandle?(point: Point, frame: Frame, camera: PerspectiveCamera): Handle | null;
}
