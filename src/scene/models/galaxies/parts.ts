/** The pieces galaxies are assembled from. Every part thins out at its edge, so none of them ends in a hard line. */
import { TAU, wrapAngle } from '../../../lib/math';
import { hex, mix, type Rgb } from '../color';
import type { PointCloud } from '../PointCloud';
import type { StarPosition } from './types';

export const GOLD = hex('#ffd49a');
export const CREAM = hex('#fff0d8');
export const BLUE = hex('#86aaff');
export const ICE = hex('#cfe0ff');
export const PINK = hex('#ff5c8a');
const DIM = hex('#8d86b8');

/** A curve in the disc, from 0 at its inner end to 1 at its outer end. */
export type Path = (along: number) => StarPosition;

export const spiral =
  (innerRadius: number, outerRadius: number, pitch: number, startAngle: number): Path =>
  (along) => {
    const radius = innerRadius * Math.pow(outerRadius / innerRadius, along);
    const angle = startAngle + Math.log(radius / innerRadius) / Math.tan(pitch);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  };

/** Distant stars all around. */
export function addField(cloud: PointCloud, count: number): void {
  const { random } = cloud;
  for (let i = 0; i < count; i++) {
    const distance = Math.sqrt(random.next()) * 13;
    const angle = random.angle();
    const height = random.spread(4.5);
    const color = random.chance(0.3) ? GOLD : ICE;
    cloud.add(Math.cos(angle) * distance, height, Math.sin(angle) * distance, random.next() * 0.35, color);
  }
}

interface BulgeOptions {
  flatness?: number;
  x?: number;
  z?: number;
  color?: Rgb;
}

/** The bright, rounded middle. Also used for small companion galaxies. */
export function addBulge(
  cloud: PointCloud,
  count: number,
  radius: number,
  { flatness = 0.7, x = 0, z = 0, color = GOLD }: BulgeOptions = {},
): void {
  const { random } = cloud;
  for (let i = 0; i < count; i++) {
    const spread = radius * Math.pow(random.next(), 0.7) * 1.15;
    const dx = random.gaussian() * spread;
    const dy = random.gaussian() * spread * flatness;
    const dz = random.gaussian() * spread;
    const distance = Math.hypot(dx, dy, dz) / radius;
    const brightness = Math.max(0.1, 0.66 - distance * 0.27);
    cloud.add(x + dx, dy, z + dz, brightness, mix(CREAM, color, Math.min(1, distance)));
  }
}

/** The smooth haze of old stars that the arms sit in. */
export function addDisc(cloud: PointCloud, count: number, falloff: number, maxRadius = 6): void {
  const { random } = cloud;
  for (let placed = 0; placed < count; ) {
    const radius = -Math.log(1 - random.next() * 0.999) * falloff;
    if (radius > maxRadius) continue;
    placed++;
    const angle = random.angle();
    const brightness = (0.25 + 0.5 * random.next()) * Math.exp(-radius * 0.25);
    const color = mix(GOLD, DIM, Math.min(1, radius / 2.6));
    cloud.add(Math.cos(angle) * radius, random.gaussian() * 0.05, Math.sin(angle) * radius, brightness, color);
  }
}

interface ArmOptions {
  knots?: number;
  brightness?: number;
  innerColor?: Rgb;
}

/** Stars strung along a path. Some gather in clusters, and a few clusters glow pink with newborn stars. */
export function addArm(
  cloud: PointCloud,
  count: number,
  path: Path,
  width: (along: number) => number,
  { knots: knotCount = 260, brightness = 0.62, innerColor = GOLD }: ArmOptions = {},
): void {
  const { random } = cloud;
  const fade = (along: number) => (along > 0.72 ? (1 - along) / 0.28 : 1);
  const knots = Array.from({ length: knotCount }, () => {
    const along = Math.pow(random.next(), 0.9);
    const [x, z] = path(along);
    const spread = width(along) * 0.7;
    return {
      fade: fade(along),
      x: x + random.gaussian() * spread,
      z: z + random.gaussian() * spread,
      radius: 0.012 + random.next() ** 3 * 0.12,
      newborn: random.chance(0.22),
    };
  });
  for (let i = 0; i < count; i++) {
    if (random.chance(0.24)) {
      const knot = random.pick(knots);
      if (!random.chance(0.25 + 0.75 * knot.fade)) continue;
      cloud.add(
        knot.x + random.gaussian() * knot.radius,
        random.gaussian() * 0.03,
        knot.z + random.gaussian() * knot.radius,
        (knot.newborn ? 0.8 : brightness + 0.1) * (0.35 + 0.65 * knot.fade),
        knot.newborn ? PINK : random.chance(0.3) ? ICE : BLUE,
      );
    } else {
      const along = random.next();
      const strength = fade(along);
      if (!random.chance(0.15 + 0.85 * strength)) continue;
      const [x, z] = path(along);
      const spread = width(along) * (1 + 0.9 * (1 - strength)) * (random.chance(0.35) ? 2.6 : 1);
      cloud.add(
        x + random.gaussian() * spread,
        random.gaussian() * 0.035,
        z + random.gaussian() * spread,
        brightness * (0.4 + 0.6 * strength) * (0.55 + 0.45 * random.next()),
        mix(mix(innerColor, BLUE, Math.min(1, along * 2.2)), ICE, random.next() * 0.5),
      );
    }
  }
}

interface RingOptions {
  knots?: number;
  /** Share of clusters that are pink. */
  newborn?: number;
  /** Share of stars that sit in clusters. */
  clustered?: number;
  brightness?: number;
  color?: Rgb;
}

export function addRing(
  cloud: PointCloud,
  count: number,
  radius: number,
  width: number,
  { knots: knotCount = 90, newborn = 0.25, clustered = 0.28, brightness = 0.5, color = BLUE }: RingOptions = {},
): void {
  const { random } = cloud;
  const knots = Array.from({ length: knotCount }, () => {
    const angle = random.angle();
    return {
      x: Math.cos(angle) * (radius + random.gaussian() * width * 0.7),
      z: Math.sin(angle) * (radius + random.gaussian() * width * 0.7),
      radius: 0.03 + random.next() ** 3 * 0.13,
      newborn: random.chance(newborn),
    };
  });
  for (let i = 0; i < count; i++) {
    if (random.chance(clustered)) {
      const knot = random.pick(knots);
      cloud.add(
        knot.x + random.gaussian() * knot.radius,
        random.gaussian() * 0.03,
        knot.z + random.gaussian() * knot.radius,
        0.72,
        knot.newborn ? PINK : random.chance(0.3) ? ICE : BLUE,
      );
    } else {
      const angle = random.angle();
      const distance = radius + random.gaussian() * width * (random.chance(0.25) ? 2.2 : 1);
      cloud.add(
        Math.cos(angle) * distance,
        random.gaussian() * 0.04,
        Math.sin(angle) * distance,
        brightness * (0.5 + 0.5 * random.next()),
        mix(color, ICE, random.next() * 0.5),
      );
    }
  }
}

/** Uses up the points that are left as faint halo stars, so that every cloud ends up full. */
export function addHalo(cloud: PointCloud): void {
  const { random } = cloud;
  while (!cloud.isFull) {
    const distance = Math.abs(random.gaussian()) * 2.6;
    const angle = random.angle();
    const height = random.gaussian() * 0.35;
    cloud.add(Math.cos(angle) * distance, height, Math.sin(angle) * distance, 0.12 * random.next(), ICE);
  }
}

// Star spots run clockwise as seen by the viewer, the same way the mirrored arms trail and "next" turns the dial.

/** Star spots on spiral arms, alternating between the inner and the outer part of the disc. */
export function starsOnPaths(paths: readonly Path[], from: number, to: number) {
  const samples = 160;
  const spots = paths.flatMap((path) =>
    Array.from({ length: samples }, (_, i) => path(from + ((to - from) * i) / (samples - 1))),
  );
  const radii = spots.map(([x, z]) => Math.hypot(x, z));
  const inner = Math.min(...radii);
  const outer = Math.max(...radii);
  return (count: number): StarPosition[] =>
    Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * TAU;
      const radius = inner + (outer - inner) * (i % 2 ? 0.3 : 0.72);
      const misfit = ([x, z]: StarPosition, j: number) =>
        Math.abs(wrapAngle(Math.atan2(z, x) - angle)) * 6 + Math.abs(radii[j]! - radius);
      let best = 0;
      spots.forEach((spot, j) => {
        if (misfit(spot, j) < misfit(spots[best]!, best)) best = j;
      });
      const [x, z] = spots[best]!;
      return [x, -z];
    });
}

export const starsOnRing =
  (radius: number, startAngle = 0.3) =>
  (count: number): StarPosition[] =>
    Array.from({ length: count }, (_, i) => {
      const angle = startAngle + (i / count) * TAU;
      return [Math.cos(angle) * radius, -Math.sin(angle) * radius];
    });
