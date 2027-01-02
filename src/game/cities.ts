import type { Place } from '../scene/models/earth';
import tiers from './cities.json';

export interface City extends Place {
  name: string;
  country: string;
}

export type Tier = keyof typeof tiers;

/** "Hawaii, United States" is on the map as "United States", and "The Bahamas" as "Bahamas". */
export const countryNameOf = ({ country }: City): string => country.split(', ').at(-1)!.replace(/^The /, '');

export const CITIES: Record<Tier, readonly City[]> = tiers;
