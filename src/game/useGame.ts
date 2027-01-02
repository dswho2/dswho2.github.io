import { useMemo, useState } from 'react';
import type { Place } from '../scene/models/earth';
import type { City } from './cities';
import { citiesOf, dayNumber } from './daily';
import { addGuess, loadProgress, saveProgress } from './progress';
import { judge, ROUNDS, type Result } from './score';

/** What the daily game and free play have in common. */
export interface Play {
  cities: readonly City[];
  results: readonly Result[];
  /** `ask` until a guess is locked in, then `reveal`, and `end` after the last round. */
  phase: 'ask' | 'reveal' | 'end';
  round: number;
  /** Where the pin is, before it is locked in. */
  pin: Place | null;
  movePin(place: Place): void;
  lockIn(): void;
  next(): void;
}

export interface Game extends Play {
  day: number;
  streak: number;
  /** Starts over with the cities of today, once the day has changed. */
  newDay(): void;
}

const today = () => loadProgress(dayNumber(new Date()));

/** The rules of a day's game. Progress is saved after every guess, so a reload carries on where it was. */
export function useGame(): Game {
  const [progress, setProgress] = useState(today);
  const [pin, setPin] = useState<Place | null>(null);
  const [isRevealing, setIsRevealing] = useState(false);
  const { day, guesses, streak } = progress;
  const cities = useMemo(() => citiesOf(day), [day]);
  const results = useMemo(() => judge(cities, guesses), [cities, guesses]);
  const phase = isRevealing ? 'reveal' : guesses.length === ROUNDS ? 'end' : 'ask';

  return {
    day,
    cities,
    results,
    streak,
    phase,
    round: isRevealing ? guesses.length - 1 : Math.min(guesses.length, ROUNDS - 1),
    pin,
    movePin: (place) => {
      if (phase === 'ask') setPin(place);
    },
    lockIn: () => {
      if (phase !== 'ask' || !pin) return;
      const updated = addGuess(progress, pin);
      saveProgress(updated);
      setProgress(updated);
      setIsRevealing(true);
    },
    next: () => {
      setPin(null);
      setIsRevealing(false);
    },
    newDay: () => {
      setPin(null);
      setIsRevealing(false);
      setProgress(today());
    },
  };
}
