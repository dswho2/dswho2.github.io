import { Random } from '../scene/models/random';
import { CITIES, countryNameOf, type City, type Tier } from './cities';

/** The five of a day, easiest first. */
const LINE_UP: readonly { tier: Tier; count: number; seed: number }[] = [
  { tier: 'easy', count: 1, seed: 101 },
  { tier: 'medium', count: 2, seed: 202 },
  { tier: 'hard', count: 2, seed: 303 },
];

const DAY = 86_400_000; // milliseconds
const FIRST_DAY = Date.UTC(2027, 0, 1) / DAY;

/** Counts days from the first game, which was day 1. A new day starts at midnight where the player is. */
export const dayNumber = (now: Date): number =>
  Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY - FIRST_DAY + 1;

export const untilTomorrow = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();

/** Deals the cities of one tier in a fixed shuffled order. None returns before the whole tier has had its turn. */
class Deck {
  private readonly cities: readonly City[];
  private readonly order: Uint32Array;
  private turn = 0;
  /** Passed over because of their country. They go first as soon as they can. */
  private readonly waiting: City[] = [];

  constructor(cities: readonly City[], seed: number) {
    this.cities = cities;
    this.order = new Random(seed).permutation(cities.length);
  }

  /** The next city that is not in one of these countries. */
  deal(countries: ReadonlySet<string>): City {
    const index = this.waiting.findIndex((city) => !countries.has(countryNameOf(city)));
    if (index >= 0) return this.waiting.splice(index, 1)[0]!;
    for (;;) {
      const city = this.cities[this.order[this.turn++ % this.order.length]!]!;
      if (!countries.has(countryNameOf(city))) return city;
      this.waiting.push(city);
    }
  }
}

/**
 * The cities of each day in a span, all in different countries. Which ones are left depends on all days before, so it
 * deals those too. That takes a few milliseconds for ten years. Days before the first have the same cities as the first.
 */
export function citiesBetween(firstDay: number, lastDay: number): City[][] {
  const decks = LINE_UP.map(({ tier, count, seed }) => ({ deck: new Deck(CITIES[tier], seed), count }));
  const days: City[][] = [];
  for (let day = 1; day === 1 || day <= lastDay; day++) {
    const countries = new Set<string>();
    const dealt = decks.flatMap(({ deck, count }) =>
      Array.from({ length: count }, () => {
        const city = deck.deal(countries);
        countries.add(countryNameOf(city));
        return city;
      }),
    );
    if (day >= firstDay || day >= lastDay) days.push(dealt);
  }
  return days;
}

export const citiesOf = (day: number): City[] => citiesBetween(day, day)[0]!;
