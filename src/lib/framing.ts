import { toRadians } from './math';
import { UNITS_PER_YEAR } from './timeline';

/** Tall screens get a wider lens and a camera that stands further back. */
export const FIELD_OF_VIEW = { landscape: 42, portrait: 58 } as const;
export type Orientation = keyof typeof FIELD_OF_VIEW;

/** How much larger text and spacing are than on a laptop. The same as the size of a rem in styles.css, over 16. */
export const layoutScale = ({ width, height }: { width: number; height: number }): number =>
  Math.max(1, width <= height ? width / 800 : Math.min(width, Math.max(1.6 * height, 1200)) / 1440);

/** From the camera to the canyon wall. */
export const CANYON_DISTANCE = { landscape: 8.2, portrait: 9.8 } as const;

/** The work section holds still for this much of a screen at each end, while it arrives and leaves. */
export const CANYON_REST = 0.05;

/** Height of a world unit at a distance, as a share of the screen height. */
export const screensPerUnit = (distance: number, orientation: Orientation): number =>
  1 / (2 * distance * Math.tan(toRadians(FIELD_OF_VIEW[orientation] / 2)));

/**
 * Height of the work section in screens. The scroll distance equals the height of the rock on screen, so the wall moves
 * one pixel for each pixel scrolled. Changing one without the other makes the scroll stutter.
 */
export function canyonSectionScreens(travelYears: number, orientation: Orientation): number {
  const rock = travelYears * UNITS_PER_YEAR * screensPerUnit(CANYON_DISTANCE[orientation], orientation);
  return 1 + 2 * CANYON_REST + Math.max(0.4, rock);
}
