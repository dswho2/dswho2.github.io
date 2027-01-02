import { toRadians } from '../../lib/math';
import type { Line } from '../../scene/data/codec';
import { CITIES } from '../cities';
import type { Atlas } from './Atlas';

const KM_PER_DEGREE = 111.2;

/**
 * Which shores get a line, by the area inside them in km². From `always` on they show at any zoom. From there the limit
 * falls in proportion to the zoom, down to `smallest` at `CLOSE`. Anything below that never gets a line.
 */
/** The smallest lake that should always show is Ontario, at 19,650 on this map. */
const LAKES = { always: 19_000, smallest: 270 };
const ISLANDS = { always: 2600, smallest: 40 };
const CLOSE = 6;
/** An island with a city on it gets its line no later than this, however small it is. */
const CITY_ZOOM = 2.75;
const LARGEST_CITY_ISLAND = 3200;
const NEAR = 0.03; // degrees that a city can lie outside the simplified shore

export const NEVER = Infinity;

export interface Shore {
  line: Line;
  /** The zoom at which it has fully appeared. 0 for one that always shows. */
  zoom: number;
}

/** In km². Infinite for a line that does not close, which is a piece of a longer coast. */
function areaOf(line: Line): number {
  const [x0, y0] = line[0]!;
  const [lastX, lastY] = line.at(-1)!;
  if (Math.hypot(x0 - lastX, y0 - lastY) > 0.05) return Infinity;
  let doubled = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    doubled += (ax - x0) * (by - y0) - (bx - x0) * (ay - y0);
  }
  return (Math.abs(doubled) / 2) * Math.cos(toRadians(y0)) * KM_PER_DEGREE ** 2;
}

function zoomFor(area: number, { always, smallest }: typeof LAKES): number {
  if (area >= always) return 0;
  if (area < smallest) return NEVER;
  return 1 + ((CLOSE - 1) * Math.log(always / area)) / Math.log(always / smallest);
}

const cities = Object.values(CITIES).flat();

function hasCity(line: Line): boolean {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of line) {
    west = Math.min(west, x - NEAR);
    east = Math.max(east, x + NEAR);
    south = Math.min(south, y - NEAR);
    north = Math.max(north, y + NEAR);
  }
  return cities.some(({ latitude, longitude }) => longitude > west && longitude < east && latitude > south && latitude < north);
}

export function islandZoom(line: Line): number {
  const area = areaOf(line);
  const zoom = zoomFor(area, ISLANDS);
  return zoom > CITY_ZOOM && area < LARGEST_CITY_ISLAND && hasCity(line) ? CITY_ZOOM : zoom;
}

export const lakeZoom = (line: Line): number => zoomFor(areaOf(line), LAKES);

/** Every shore that gets a line, in the order in which they appear. */
export const findShores = ({ coasts, islands, lakes }: Atlas): Shore[] =>
  [
    ...[...coasts, ...islands].map((line) => ({ line, zoom: islandZoom(line) })),
    ...lakes.map((line) => ({ line, zoom: lakeZoom(line) })),
  ]
    .filter(({ zoom }) => zoom !== NEVER)
    .sort((a, b) => a.zoom - b.zoom);
