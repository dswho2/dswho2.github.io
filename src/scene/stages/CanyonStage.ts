import { Vector3 } from 'three';
import { CANYON_REST } from '../../lib/framing';
import { clamp, damping } from '../../lib/math';
import { Observable } from '../../lib/observable';
import { stratumAt, UNITS_PER_YEAR, type Timeline } from '../../lib/timeline';
import { color } from '../color';
import { Form, Layer } from '../Layer';
import type { SectionBox } from '../ScrollMap';
import type { Frame, Stage } from './Stage';

/** World height of the slab of rock that exists at any moment. A bit more than the screen shows. */
const REACH = { landscape: 4.1, portrait: 6.2 } as const;
/** Where the time axis stands, to the left of the wall and a little in front of it. */
const AXIS = { x: -1.15, z: 0.55 };

/** Work: a canyon wall in which height is time and every job is a layer of rock. */
export class CanyonStage implements Stage {
  readonly layer = new Layer(Form.canyon);
  readonly shot = { position: new Vector3(-0.6, 0.5, 8.2), target: new Vector3(0.35, -0.15, 0), portraitRetreat: 1.6 };
  readonly background = color('#190a07');
  readonly density = 0.8;
  readonly active = new Observable(0);
  readonly timeline: Timeline;
  /** The date at the middle of the screen. */
  year: number;
  /** How much each layer stands out, 0 to 1. Eased, so that the light moves from one to the next. */
  readonly emphasis: number[];
  private section: SectionBox = { top: 0, height: 1 };

  constructor(timeline: Timeline) {
    this.timeline = timeline;
    this.year = timeline.firstStop;
    this.emphasis = timeline.strata.map(() => 0);
  }

  setSection(section: SectionBox): void {
    this.section = section;
  }

  /** Years from the middle of the wall to its edge. */
  reach({ viewport }: Frame): number {
    return REACH[viewport.orientation] / UNITS_PER_YEAR;
  }

  update({ dt, still, viewport, scroll }: Frame): void {
    const { firstStop, travel, strata } = this.timeline;
    const { start, length } = this.scrollRange(viewport.height);
    this.year = firstStop - travel * clamp((scroll - start) / length);
    this.active.set(stratumAt(strata, this.year));
    const ease = still ? 1 : damping(7, dt);
    this.emphasis.forEach((value, i) => {
      this.emphasis[i] = value + ((i === this.active.value ? 1 : 0) - value) * ease;
    });
    this.layer.transform.makeTranslation(viewport.orientation === 'portrait' ? -0.15 : 0.75, 0, 0);
  }

  /** The scroll position that brings a job to the middle of the screen. */
  scrollFor(index: number, screenHeight: number): number {
    const { firstStop, travel, strata } = this.timeline;
    const { start, length } = this.scrollRange(screenHeight);
    return start + (length * (firstStop - strata[index]!.middle)) / (travel || 1);
  }

  /** Where a date sits on the time axis. */
  axisPosition(year: number, out = new Vector3()): Vector3 {
    return out.set(AXIS.x, (year - this.year) * UNITS_PER_YEAR, AXIS.z).applyMatrix4(this.layer.transform);
  }

  private scrollRange(screenHeight: number): { start: number; length: number } {
    const { top, height } = this.section;
    return {
      start: top + screenHeight * CANYON_REST,
      length: Math.max(1, height - screenHeight * (1 + 2 * CANYON_REST)),
    };
  }
}
