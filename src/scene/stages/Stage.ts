import type { Color, Object3D, PerspectiveCamera, Vector3, Vector4 } from 'three';
import type { Orientation } from '../../lib/framing';
import type { ModelAttributes, Layer } from '../Layer';
import type { ModelId } from '../models/registry';
import type { PointModel } from '../models/PointCloud';

export interface Viewport {
  width: number;
  height: number;
  orientation: Orientation;
  /** Pixels on the canvas per CSS pixel. Goes down when frames run late. */
  pixelRatio: number;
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
  /** Gets something that will be drawn later ready on the GPU, so that the page does not stall when it appears. */
  prepare(object: Object3D): Promise<void>;
  /** True when motion is reduced. */
  readonly isStill: boolean;
  /** How many points to draw compared to a large screen, from 0 to 1. */
  readonly detail: number;
}

/** The scene already reports models that fail to load, and a stage without one simply stays empty. */
export const ignoreFailure = (): void => undefined;

export interface Shot {
  position: Vector3;
  target: Vector3;
  /** Extra distance to the camera on tall screens. */
  portraitRetreat: number;
}

/** Something on a stage that reacts to the pointer. */
export interface Handle {
  grab(): void;
  /** Called for each movement once it is clearly a drag and not a tap. Points are in CSS pixels. */
  drag(from: Point, to: Point, seconds: number): void;
  /** A cancelled gesture is one that the browser took over, to scroll the page for example. */
  release(outcome: 'tap' | 'drag' | 'cancel', point: Point): void;
  /** Shows a hand as the cursor. */
  isGrabbable?: boolean;
  /** Shows a pointing finger instead, until it is dragged. */
  isPressable?: boolean;
  /** True when buttons on top of it, such as star labels, can start a drag too. */
  includesButtons?: boolean;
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
  /** Anything drawn on top of the points. Shown while the stage is. */
  readonly objects?: readonly Object3D[];
  /** How little the camera and the points follow the pointer: 0 as usual, 1 not at all. */
  readonly calm?: number;
  /** Called once, for the sections nearest to the visitor first. */
  load?(context: StageContext): void;
  /** Called for each frame in which any of the stage is on screen. */
  update(frame: Frame): void;
  /**
   * Called after the camera has been placed, for things that depend on it. `pointSize` is the size of an average point,
   * and `presence` how much of the screen belongs to this stage.
   */
  afterFilming?(frame: Frame, camera: PerspectiveCamera, pointSize: number, presence: number): void;
  /** A point to light up: its position, and how strongly. */
  getHighlight?(frame: Frame, camera: PerspectiveCamera, out: Vector4): void;
  /** What a pointer at this spot can take hold of, if anything. */
  getHandle?(point: Point, frame: Frame, camera: PerspectiveCamera): Handle | null;
  dispose?(): void;
}
