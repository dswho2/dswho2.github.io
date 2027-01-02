import { layoutScale } from '../lib/framing';
import type { Viewport } from '../scene/stages/Stage';
import type { Box } from './useBoxes';

export interface Star {
  index: number;
  /** Position on screen, and the width of its label in pixels. */
  x: number;
  y: number;
  width: number;
}

export interface StarLabel {
  index: number;
  x: number;
  y: number;
  /** The side of the star that its name is on. */
  side: 'left' | 'right';
  /** `dot` shows the star without its name, `hidden` shows neither. */
  state: 'named' | 'dot' | 'hidden';
}

interface Surroundings {
  viewport: Viewport;
  details: Box;
  picker: Box;
}

const EDGE = 8;
const LINE_HEIGHT = 25;

/**
 * Decides what each star shows, so that names never run into each other or into the text on the page. The selected star
 * comes first, and keeps its name unless the text on a tall screen would cover it. The others are served from top to bottom.
 */
export function layOutStarLabels(stars: Star[], selected: number, surroundings: Surroundings): StarLabel[] {
  const taken: { from: number; to: number; y: number }[] = [];
  const lineHeight = LINE_HEIGHT * layoutScale(surroundings.viewport);
  const order = [...stars].sort(
    (a, b) => Number(b.index === selected) - Number(a.index === selected) || a.y - b.y,
  );
  return order.map(({ index, x, y, width }) => {
    const side = x + width > surroundings.viewport.width - EDGE ? 'left' : 'right';
    const from = side === 'left' ? x - width : x;
    const to = from + width;
    if (isCovered({ x, y, from, to }, index === selected, surroundings)) return { index, x, y, side, state: 'hidden' };
    // A name too long for either side would be cut off.
    if (from < 0) return { index, x, y, side, state: 'dot' };
    const collides = taken.some((other) => from < other.to && to > other.from && Math.abs(y - other.y) < lineHeight);
    if (!collides) taken.push({ from, to, y });
    return { index, x, y, side, state: collides ? 'dot' : 'named' };
  });
}

function isCovered(
  { x, y, from, to }: { x: number; y: number; from: number; to: number },
  isSelected: boolean,
  { viewport, details, picker }: Surroundings,
): boolean {
  const scale = layoutScale(viewport);
  if (x < 0 || x > viewport.width - 10 || y > picker.top - 20 * scale) return true;
  // The galaxy's name, in the top right corner.
  if (x > viewport.width * 0.66 && y < (viewport.orientation === 'portrait' ? 118 : 168) * scale) return true;
  const overDetails =
    from < details.left + details.width &&
    to > details.left &&
    y > details.top - 18 * scale &&
    y < details.top + details.height + 12 * scale;
  // On tall screens the text sits right below the galaxy and names the selected project itself.
  return overDetails && (!isSelected || viewport.orientation === 'portrait');
}
