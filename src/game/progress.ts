import type { Place } from '../scene/models/earth';
import { ROUNDS } from './score';

/** What is remembered between visits: the guesses of the last day played, and how many days in a row were finished. */
export interface Progress {
  day: number;
  guesses: Place[];
  streak: number;
  /** The last day on which all five were guessed. */
  finishedDay: number | null;
}

const KEY = 'five-cities';

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const isPlace = (value: unknown): value is Place => {
  const { latitude, longitude } = (value ?? {}) as Partial<Place>;
  return isNumber(latitude) && isNumber(longitude);
};

/** Reads what was saved. Anything damaged counts as nothing. */
export function parseProgress(text: string | null): Progress | null {
  if (!text) return null;
  try {
    const { day, guesses, streak, finishedDay } = JSON.parse(text) as Partial<Progress>;
    const isValid =
      isNumber(day) &&
      Array.isArray(guesses) &&
      guesses.length <= ROUNDS &&
      guesses.every(isPlace) &&
      isNumber(streak) &&
      (finishedDay === null || isNumber(finishedDay));
    return isValid ? { day, guesses, streak, finishedDay } : null;
  } catch {
    return null;
  }
}

/** Carries on with today's game, or starts it. The streak survives if yesterday was finished. */
export function startDay(saved: Progress | null, day: number): Progress {
  if (!saved) return { day, guesses: [], streak: 0, finishedDay: null };
  if (saved.day === day) return saved;
  const keepsStreak = saved.finishedDay === day - 1;
  return { day, guesses: [], streak: keepsStreak ? saved.streak : 0, finishedDay: saved.finishedDay };
}

export function addGuess(progress: Progress, guess: Place): Progress {
  if (progress.guesses.length === ROUNDS) return progress;
  const guesses = [...progress.guesses, guess];
  if (guesses.length < ROUNDS) return { ...progress, guesses };
  return { ...progress, guesses, streak: progress.streak + 1, finishedDay: progress.day };
}

// Storage can be switched off or full. The game then works for one visit.

export function loadProgress(day: number): Progress {
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    // Nothing to load.
  }
  return startDay(parseProgress(text), day);
}

export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Nowhere to save.
  }
}
