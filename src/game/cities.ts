import type { Place } from '../scene/models/earth';
import tiers from './cities.json';

export interface City extends Place {
  name: string;
  /** Its name in its own language, and the code of that language. Left out where it is the same. */
  local?: string;
  lang?: string;
  /** Its state, province or other part of the country. */
  region: string;
  country: string;
}

export type Tier = keyof typeof tiers;

/** These belong to France, but have their own outlines on the map. */
const FRENCH_TERRITORIES = new Set(['French Guiana', 'Guadeloupe', 'Martinique', 'Mayotte', 'Réunion']);

/** What the map calls the country of a city. "The Bahamas" is "Bahamas" there. */
export const countryNameOf = ({ region, country }: City): string =>
  country === 'France' && FRENCH_TERRITORIES.has(region) ? region : country.replace(/^The /, '');

export const CITIES: Record<Tier, readonly City[]> = tiers;
