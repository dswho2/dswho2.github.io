import { clamp } from '../lib/math';

/** Where a section sits on the page, in pixels. */
export interface SectionBox {
  top: number;
  height: number;
}

/** The stretch of scrolling during which a section has the screen to itself. */
export interface Hold {
  start: number;
  end: number;
}

export interface ScrollPosition {
  /** The section being left, or the last but one when the page is at its end. */
  index: number;
  /** 0 while section `index` has the screen, 1 when the next one does. */
  progress: number;
}

/** Sections less than this much taller than the screen have a midpoint instead of a hold. */
const MIN_HOLD = 0.6;
/** A little slack at both ends of a transition, so each section settles before the next one starts to move. */
const SLACK = 0.1;

export class ScrollMap {
  readonly sections: readonly SectionBox[];
  readonly holds: readonly Hold[];

  constructor(sections: readonly SectionBox[], screenHeight: number, pageHeight: number) {
    this.sections = sections;
    const lastScroll = Math.max(0, pageHeight - screenHeight);
    this.holds = sections.map(({ top, height }, i) => {
      if (i === 0) return { start: 0, end: 0 };
      if (i === sections.length - 1) return { start: lastScroll, end: lastScroll };
      const extra = Math.max(0, height - screenHeight);
      if (extra > screenHeight * MIN_HOLD) return { start: top, end: top + extra };
      return { start: top + extra / 2, end: top + extra / 2 };
    });
  }

  locate(scroll: number): ScrollPosition {
    let index = 0;
    while (index < this.holds.length - 2 && scroll >= this.holds[index + 1]!.start) index++;
    const from = this.holds[index]!.end;
    const to = this.holds[index + 1]!.start;
    const travelled = clamp((scroll - from) / (to - from || 1));
    return { index, progress: clamp((travelled - SLACK) / (1 - 2 * SLACK)) };
  }

  /** How far a section is from having the screen, in pixels. */
  distanceTo(index: number, scroll: number): number {
    const { start, end } = this.holds[index]!;
    return Math.max(0, start - scroll, scroll - end);
  }
}
