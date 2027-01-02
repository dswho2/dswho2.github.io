import { nameSpot, type Atlas, type Crossing, type Region } from './globe/Atlas';
import type { Tag } from './GlobeTags';
import type { Result } from './score';

/** Seconds after a guess is locked in. */
export const REVEAL_TIMING = { flight: 0.45, flightDuration: 1, landing: 1.45 };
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

/** When the line gets to a country. */
export const crossingTime = ({ progress }: Crossing) => REVEAL_TIMING.flight + progress * REVEAL_TIMING.flightDuration;

/** The names on the globe after a guess. Without a map there are only the two pins. */
export function revealTags({ city, guess }: Result, findings: Findings | null): Tag[] {
  const names = findings?.crossed.map((crossing): Tag => {
    const { place, width } = nameSpot(crossing.country);
    return { kind: 'country', label: crossing.country.name, place, width, delay: crossingTime(crossing) + NAME_DELAY };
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
    { kind: 'answer', label: city.name, place: city, partner: guess, delay: REVEAL_TIMING.landing + 0.05 },
    ...(names ?? []),
  ];
}

