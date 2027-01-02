import { toRadians } from '../../lib/math';
import type { Line } from '../../scene/data/codec';
import type { Atlas } from './Atlas';

const KM_PER_DEGREE = 111.2;
/**
 * From this size on a shore always shows. Smaller ones wait until the globe is closer, the smallest until `latest`.
 * Size is the side of a square with the same area, in km. Lake Ontario is about 140, so half of it always shows.
 */
const LAKES = { always: 80, latest: 6 };
const ISLANDS = { always: 24, latest: 4 };
const FALLOFF = 0.62;

export interface Shore {
  line: Line;
  /** The zoom at which it has fully appeared. 0 for one that always shows. */
  zoom: number;
}

/** Infinite for a line that does not close, which is a piece of a longer coast. */
function sizeOf(line: Line): number {
  const [x0, y0] = line[0]!;
  const [lastX, lastY] = line.at(-1)!;
  if (Math.hypot(x0 - lastX, y0 - lastY) > 0.05) return Infinity;
  let area = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    area += (ax - x0) * (by - y0) - (bx - x0) * (ay - y0);
  }
  return Math.sqrt((Math.abs(area) / 2) * Math.cos(toRadians(y0))) * KM_PER_DEGREE;
}

function zoomFor(line: Line, { always, latest }: typeof LAKES): number {
  const size = sizeOf(line);
  return size >= always ? 0 : Math.min(latest, (always / Math.max(size, 0.01)) ** FALLOFF);
}

export const islandZoom = (line: Line): number => zoomFor(line, ISLANDS);

/** Every shore on the map, in the order in which they appear. */
export const findShores = ({ coasts, islands, lakes }: Atlas): Shore[] =>
  [
    ...[...coasts, ...islands].map((line) => ({ line, zoom: islandZoom(line) })),
    ...lakes.map((line) => ({ line, zoom: zoomFor(line, LAKES) })),
  ].sort((a, b) => a.zoom - b.zoom);
