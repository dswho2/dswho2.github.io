import { clamp, toDegrees, toRadians } from '../../lib/math';
import { decodeLines, decodeRuns, type Line } from '../data/codec';
import { hex, mix, type Rgb } from './color';
import { Behavior, PointCloud, type PointModel } from './PointCloud';

export const GLOBE_RADIUS = 2.25;

const MASK_WIDTH = 1440;
const MASK_HEIGHT = 720;
const GRID_STEP = 15; // degrees
const LINE_HEIGHT = 0.006; // lifts coastlines just off the surface

const OCEAN = hex('#124080');
const SHALLOWS = hex('#33adc7');
const COASTLINE = hex('#edffe6');

/** Dark ocean, teal land and pale coastlines, all from one scale of brightness. */
function colorOf(brightness: number): Rgb {
  const step = (from: number, to: number) => {
    const t = clamp((brightness - from) / (to - from));
    return t * t * (3 - 2 * t);
  };
  return mix(mix(OCEAN, SHALLOWS, step(0, 0.6)), COASTLINE, step(0.6, 1));
}

/** In degrees. */
export interface Place {
  latitude: number;
  longitude: number;
}

/** Longitude 0 faces the viewer, north is up. */
export function toSphere({ latitude, longitude }: Place, radius: number): [x: number, y: number, z: number] {
  const phi = toRadians(latitude);
  const lambda = toRadians(longitude);
  return [
    Math.cos(phi) * Math.sin(lambda) * radius,
    Math.sin(phi) * radius,
    Math.cos(phi) * Math.cos(lambda) * radius,
  ];
}

export const toPlace = ({ x, y, z }: { x: number; y: number; z: number }): Place => ({
  latitude: toDegrees(Math.asin(y / Math.hypot(x, y, z))),
  longitude: toDegrees(Math.atan2(x, z)),
});

export interface EarthData {
  land: Uint8Array;
  coast: Uint8Array;
  borders: Uint8Array;
}

export function buildEarth(count: number, data: EarthData): PointModel {
  const cloud = new PointCloud(count, 11);
  const { random } = cloud;
  const mask = decodeRuns(data.land, MASK_WIDTH * MASK_HEIGHT);

  const isLand = (latitude: number, longitude: number): boolean => {
    const column = Math.min(MASK_WIDTH - 1, ((longitude + 180) * (MASK_WIDTH / 360)) | 0);
    const row = Math.min(MASK_HEIGHT - 1, ((90 - latitude) * (MASK_HEIGHT / 180)) | 0);
    return mask[row * MASK_WIDTH + column] === 1;
  };
  const place = (latitude: number, longitude: number, radius: number, brightness: number, behavior?: Behavior) =>
    cloud.add(...toSphere({ latitude, longitude }, radius), brightness, colorOf(brightness), behavior);
  /** Uniform over the sphere, not over the map, so the poles are no denser than the equator. */
  const randomLatitude = (reach = 1) => (Math.asin(random.spread(reach)) * 180) / Math.PI;

  for (let i = cloud.share(0.02); i > 0; i--) {
    const [x, y, z] = [random.spread(9), random.spread(9), random.spread(9)];
    if (Math.hypot(x, y, z) < 3.4) continue;
    const brightness = 0.05 + 0.2 * random.next();
    cloud.add(x, y, z, brightness, colorOf(brightness));
  }

  const trace = (lines: Line[], points: number, brightness: number, behavior?: Behavior) =>
    walkLines(lines, points, random.next, (latitude, longitude) =>
      place(latitude, longitude, GLOBE_RADIUS + LINE_HEIGHT, brightness, behavior),
    );
  trace(decodeLines(data.coast), cloud.share(0.3), 0.95);
  trace(decodeLines(data.borders), cloud.share(0.1), 0.62, Behavior.border);

  for (let i = cloud.share(0.06); i > 0; i--) {
    if (random.chance(0.45)) {
      place((Math.floor(random.next() * 11) - 5) * GRID_STEP, random.spread(180), GLOBE_RADIUS, 0.16);
    } else {
      place(randomLatitude(0.97), (Math.floor(random.next() * 24) - 12) * GRID_STEP, GLOBE_RADIUS, 0.16);
    }
  }

  while (!cloud.isFull) {
    const latitude = randomLatitude();
    const longitude = random.spread(180);
    const onLand = isLand(latitude, longitude);
    if (!onLand && !random.chance(0.06)) continue;
    place(latitude, longitude, GLOBE_RADIUS, onLand ? 0.3 + 0.16 * random.next() : 0.1);
  }
  return cloud.pack();
}

/** Drops points along the lines at an even spacing, measured over the ground. */
function walkLines(
  lines: Line[],
  points: number,
  random: () => number,
  place: (latitude: number, longitude: number) => void,
): void {
  const segments: { from: Line[number]; to: Line[number]; start: number; length: number }[] = [];
  let total = 0;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const from = line[i - 1]!;
      const to = line[i]!;
      const length = Math.hypot((to[0] - from[0]) * Math.cos(toRadians(from[1])), to[1] - from[1]);
      segments.push({ from, to, start: total, length });
      total += length;
    }
  }
  let current = 0;
  for (let i = 0; i < points; i++) {
    const distance = ((i + random()) / points) * total;
    while (current < segments.length - 1 && segments[current + 1]!.start < distance) current++;
    const { from, to, start, length } = segments[current]!;
    const t = length ? clamp((distance - start) / length) : 0;
    place(from[1] + (to[1] - from[1]) * t, from[0] + (to[0] - from[0]) * t);
  }
}
