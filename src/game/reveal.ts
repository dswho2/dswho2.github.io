import { Flight } from './flight';
import { nameSpot, type Atlas, type Crossing, type Region } from './globe/Atlas';
import type { Tag } from './GlobeTags';
import type { Result } from './score';

/** Seconds after a guess is locked in. The view follows the line, so a long way takes more time. */
const REVEAL_TIMING = { flight: 0.5, shortest: 1, perRadian: 0.8 };
/** In the finale all five follow each other, each a little faster. */
export const FINALE_TIMING = { first: 0.3, step: 0.35, flightDuration: 0.7 };
const NAME_DELAY = 0.2;
const ON_THE_CITY = 15; // miles

/** What a guess has to do with the countries on the map. */
export interface Findings {
  /** Where the guess is. Null far out at sea, where nothing has a name. */
  guessed: Region | null;
  cityCountry: Region;
  isRightCountry: boolean;
  /** The countries between the two. */
  crossed: readonly Crossing[];
}

export function investigate(atlas: Atlas, { city, guess, miles }: Result): Findings {
  const cityCountry = atlas.countryOf(city);
  // Borders are simplified, and Nicosia has one running through it. A guess on the city is in its country either way.
  const guessed = miles <= ON_THE_CITY ? cityCountry : atlas.regionAt(guess);
  return {
    guessed,
    cityCountry,
    isRightCountry: guessed === cityCountry,
    crossed: atlas.route(guess, city).filter(({ country }) => country !== guessed && country !== cityCountry),
  };
}

/** The line that shows after a guess. */
export const revealFlight = ({ guess, city }: Result): Flight =>
  new Flight(guess, city, REVEAL_TIMING.flight, (angle) => REVEAL_TIMING.shortest + angle * REVEAL_TIMING.perRadian);

/** The names on the globe after a guess. Without a map there are only the two pins. */
export function revealTags(result: Result, findings: Findings | null): Tag[] {
  const { city, guess } = result;
  const flight = revealFlight(result);
  const names = findings?.crossed.map((crossing): Tag => {
    const { place, width } = nameSpot(crossing.country);
    return { kind: 'country', label: crossing.country.name, place, width, delay: flight.timeAt(crossing.progress) + NAME_DELAY };
  });
  return [
    {
      kind: 'guess',
      label: 'You',
      detail: findings ? (findings.guessed?.name ?? 'Open sea') : undefined,
      place: guess,
      partner: city,
      delay: 0,
    },
    { kind: 'answer', label: city.name, place: city, partner: guess, delay: flight.landing + 0.05 },
    ...(names ?? []),
  ];
}

