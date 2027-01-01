import type { Place } from '../scene/models/earth';
import tiers from './cities.json';

export interface City extends Place {
  name: string;
  country: string;
  /** One sentence, shown after the guess. */
  fact: string;
  /** Title of its Wikipedia article, where that is not the name. */
  article?: string;
}

export type Tier = keyof typeof tiers;

export const CITIES: Record<Tier, readonly City[]> = tiers;
