import type { Place } from '../scene/models/earth';
import tiers from './cities.json';

export interface City extends Place {
  name: string;
  country: string;
}

export type Tier = keyof typeof tiers;

export const CITIES: Record<Tier, readonly City[]> = tiers;
