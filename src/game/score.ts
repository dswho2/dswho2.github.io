import { toRadians } from '../lib/math';
import type { Place } from '../scene/models/earth';
import type { City } from './cities';

const EARTH_RADIUS = 3958.8; // miles
/** The most points for each city of the day. One easy, two medium and two hard ones, so equal levels are worth the same. */
export const WORTH = [100, 200, 200, 250, 250] as const;
export const ROUNDS = WORTH.length;
export const FULL_SCORE = WORTH.reduce((total: number, worth) => total + worth, 0);

export interface Result {
  city: City;
  guess: Place;
  miles: number;
  /** How close it was, from 0 to 100. */
  accuracy: number;
  points: number;
  /** The most points it could have been. */
  worth: number;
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

/** From 0 to 100. Full marks within 25 miles, then a smooth fall: about 79 at 350 miles, 50 at 1,000 and 12 at 3,000. */
export const accuracyOf = (miles: number): number => Math.round(100 * Math.exp(-Math.max(0, miles - 25) / 1400));

export const judge = (cities: readonly City[], guesses: readonly Place[]): Result[] =>
  guesses.map((guess, i) => {
    const city = cities[i]!;
    const miles = milesBetween(guess, city);
    const accuracy = accuracyOf(miles);
    const worth = WORTH[i]!;
    return { city, guess, miles, accuracy, points: Math.round((accuracy * worth) / 100), worth };
  });

export const totalOf = (results: readonly Result[]): number =>
  results.reduce((total, { points }) => total + points, 0);

const light = (accuracy: number) => (accuracy >= 90 ? '🟢' : accuracy >= 60 ? '🟡' : accuracy >= 25 ? '🟠' : '🔴');

/** Says how it went without giving the cities away. */
export const shareText = (day: number, results: readonly Result[], address: string): string =>
  `Five Cities, day ${day}\n${results.map(({ accuracy }) => light(accuracy)).join('')} ${totalOf(results)}/${FULL_SCORE}\n${address}`;
