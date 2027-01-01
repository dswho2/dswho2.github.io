import { Random } from '../scene/models/random';
import { CITIES, type City, type Tier } from './cities';

/** The five of a day, easiest first. */
const LINE_UP: readonly { tier: Tier; count: number; seed: number }[] = [
  { tier: 'easy', count: 2, seed: 101 },
  { tier: 'medium', count: 2, seed: 202 },
  { tier: 'hard', count: 1, seed: 303 },
];

const DAY = 86_400_000; // milliseconds
const FIRST_DAY = Date.UTC(2027, 0, 1) / DAY;

/** Counts days from the first game, which was day 1. A new day starts at midnight where the player is. */
export const dayNumber = (now: Date): number =>
  Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY - FIRST_DAY + 1;

export const untilTomorrow = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();

/** Goes through each tier in a fixed shuffled order, so a city only returns once the whole tier has had its turn. */
export function citiesOf(day: number): City[] {
  return LINE_UP.flatMap(({ tier, count, seed }) => {
    const cities = CITIES[tier];
    const order = new Random(seed).permutation(cities.length);
    return Array.from({ length: count }, (_, i) => {
      const turn = (day - 1) * count + i;
      return cities[order[((turn % cities.length) + cities.length) % cities.length]!]!;
    });
  });
}
