import { CITIES, type City, type Tier } from './cities';
import { citiesBetween } from './daily';

/** The same mix as in the daily five. */
const MIX: readonly Tier[] = ['easy', 'medium', 'medium', 'hard', 'hard'];
/** Cities of the daily game stay out from today until this many days ahead, so that nobody meets them early. */
const DAYS_KEPT = 60;

/** Any city that is not among these. `random` gives numbers from 0 up to 1. */
export function pickCity(avoided: ReadonlySet<City>, random: () => number = Math.random): City {
  const tier = CITIES[MIX[Math.floor(random() * MIX.length)]!];
  const left = tier.filter((city) => !avoided.has(city));
  const choice = left.length ? left : tier;
  return choice[Math.floor(random() * choice.length)]!;
}

export const dailyCitiesAhead = (day: number): City[] => citiesBetween(day, day + DAYS_KEPT).flat();
