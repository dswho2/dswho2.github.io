import { useMemo, useState } from 'react';
import type { Place } from '../scene/models/earth';
import type { City } from './cities';
import { dailyCitiesAhead, pickCity } from './freePlay';
import { judge } from './score';
import type { Play } from './useGame';

export interface FreePlay extends Play {
  isOn: boolean;
  /** Cities guessed since it started. */
  count: number;
  /** Of their points, from 0 to 100. */
  average: number;
  start(): void;
  stop(): void;
}

interface State {
  city: City;
  /** The cities that do not come up: those already seen, and those of the next daily games. */
  avoided: ReadonlySet<City>;
  guess: Place | null;
  count: number;
  points: number;
}

/** One random city after another, for as long as the player likes. Nothing is saved and the daily score stays as it is. */
export function useFreePlay(day: number): FreePlay {
  const [state, setState] = useState<State | null>(null);
  const [pin, setPin] = useState<Place | null>(null);
  const { city, guess, count = 0, points = 0 } = state ?? {};
  const cities = useMemo(() => (city ? [city] : []), [city]);
  const results = useMemo(() => judge(cities, guess ? [guess] : [], [1]), [cities, guess]);

  const moveOn = (avoided: ReadonlySet<City>, score: Pick<State, 'count' | 'points'>) => {
    const next = pickCity(avoided);
    setState({ city: next, avoided: new Set([...avoided, next]), guess: null, ...score });
    setPin(null);
  };

  return {
    isOn: state !== null,
    count,
    average: count ? Math.round(points / count) : 0,
    cities,
    results,
    phase: guess ? 'reveal' : 'ask',
    round: 0,
    pin,
    movePin: (place) => {
      if (!guess) setPin(place);
    },
    lockIn: () => {
      if (!state || guess || !pin) return;
      const [result] = judge(cities, [pin], [1]);
      setState({ ...state, guess: pin, count: count + 1, points: points + result!.points });
    },
    next: () => {
      if (state) moveOn(state.avoided, { count, points });
    },
    start: () => moveOn(new Set(dailyCitiesAhead(day)), { count: 0, points: 0 }),
    stop: () => setState(null),
  };
}
