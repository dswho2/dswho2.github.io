import { toRadians } from '../lib/math';
import type { Place } from '../scene/models/earth';
import type { City } from './cities';

const EARTH_RADIUS = 3958.8; // miles
/** Later cities are harder and count for more. Five perfect guesses make 1,000. */
export const WEIGHTS = [1, 1, 2, 3, 3] as const;
export const ROUNDS = WEIGHTS.length;
export const FULL_SCORE = 1000;

export interface Result {
  city: City;
  guess: Place;
  miles: number;
  /** Out of 100, before the weight. */
  points: number;
  weight: number;
}

/** Along the surface of the globe. */
export function milesBetween(a: Place, b: Place): number {
  const phiA = toRadians(a.latitude);
  const phiB = toRadians(b.latitude);
  const h =
    Math.sin((phiB - phiA) / 2) ** 2 +
    Math.cos(phiA) * Math.cos(phiB) * Math.sin(toRadians(b.longitude - a.longitude) / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Full marks within 25 miles, then a smooth fall: about 79 at 350 miles, 50 at 1,000 and 12 at 3,000. */
export const pointsFor = (miles: number): number => Math.round(100 * Math.exp(-Math.max(0, miles - 25) / 1400));

export const judge = (cities: readonly City[], guesses: readonly Place[]): Result[] =>
  guesses.map((guess, i) => {
    const city = cities[i]!;
    const miles = milesBetween(guess, city);
    return { city, guess, miles, points: pointsFor(miles), weight: WEIGHTS[i]! };
  });

export const totalOf = (results: readonly Result[]): number =>
  results.reduce((total, { points, weight }) => total + points * weight, 0);

const light = (points: number) => (points >= 90 ? '🟢' : points >= 60 ? '🟡' : points >= 25 ? '🟠' : '🔴');

/** Says how it went without giving the cities away. */
export const shareText = (day: number, results: readonly Result[], address: string): string =>
  `Five Cities, day ${day}\n${results.map(({ points }) => light(points)).join('')} ${totalOf(results)}/${FULL_SCORE}\n${address}`;
