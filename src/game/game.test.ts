import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeLines } from '../scene/data/codec';
import { CITIES } from './cities';
import { citiesOf, dayNumber, untilTomorrow } from './daily';
import countries from './data/countries.json';
import { addGuess, parseProgress, startDay, type Progress } from './progress';
import { FULL_SCORE, judge, milesBetween, pointsFor, shareText, totalOf, WEIGHTS } from './score';

const all = Object.values(CITIES).flat();
const names = (day: number) => citiesOf(day).map(({ name }) => name);

describe('the cities', () => {
  it('are listed once, in places that exist, each with a fact', () => {
    expect(new Set(all.map(({ name }) => name)).size).toBe(all.length);
    for (const { name, latitude, longitude, fact } of all) {
      expect(Math.abs(latitude), name).toBeLessThan(90);
      expect(Math.abs(longitude), name).toBeLessThanOrEqual(180);
      expect(fact, name).toMatch(/^[A-Z].{15,120}\.$/);
    }
  });

  it('all have a country outline near them', () => {
    const bytes = new Uint8Array(readFileSync(new URL('./data/countries.bin', import.meta.url)));
    const byCity: Record<string, number> = countries.byCity;
    for (const { name, latitude, longitude } of all) {
      const country = byCity[name]!;
      const lines = decodeLines(bytes.subarray(countries.starts[country], countries.starts[country + 1]));
      const nearest = Math.min(...lines.flat().map(([x, y]) => Math.hypot(x - longitude, y - latitude)));
      expect(nearest, name).toBeLessThan(25);
    }
  });
});

describe('the daily five', () => {
  it('are the same for everyone on the same date, at any hour', () => {
    const morning = new Date(2027, 4, 9, 0, 1);
    const night = new Date(2027, 4, 9, 23, 59);
    expect(dayNumber(morning)).toBe(dayNumber(night));
    expect(names(dayNumber(morning))).toEqual(names(dayNumber(night)));
    // Changing the order would change a game that people are in the middle of.
    expect(names(1)).toMatchInlineSnapshot(`
      [
        "Prague",
        "Bogotá",
        "Kabul",
        "Phnom Penh",
        "Asmara",
      ]
    `);
  });

  it('never repeat within 60 days, whichever day you start', () => {
    for (let first = 1; first <= 400; first++) {
      const played = Array.from({ length: 60 }, (_, i) => names(first + i)).flat();
      expect(new Set(played).size, `from day ${first}`).toBe(played.length);
    }
  });

  it('change at midnight where the player is', () => {
    expect(dayNumber(new Date(2027, 0, 1, 12))).toBe(1);
    expect(dayNumber(new Date(2027, 0, 2, 0, 0))).toBe(2);
    expect(untilTomorrow(new Date(2027, 0, 1, 23, 59, 30))).toBe(30_000);
  });

  it('work on any date, even before the first game', () => {
    expect(names(-500)).toHaveLength(5);
  });
});

describe('the score', () => {
  const paris = { latitude: 48.858, longitude: 2.353 };

  it('measures along the globe', () => {
    expect(milesBetween(paris, { latitude: 51.507, longitude: -0.128 })).toBeCloseTo(213, 0);
    expect(milesBetween({ latitude: 0, longitude: 179 }, { latitude: 0, longitude: -179 })).toBeCloseTo(138, 0);
  });

  it('falls with distance', () => {
    expect([0, 25, 350, 1000, 3000].map(pointsFor)).toEqual([100, 100, 79, 50, 12]);
    expect(WEIGHTS.reduce((a, b) => a + b, 0) * 100).toBe(FULL_SCORE);
  });

  it('can be shared without naming a city', () => {
    const cities = citiesOf(3);
    const results = judge(cities, cities);
    expect(totalOf(results)).toBe(1000);
    const text = shareText(3, results, 'https://example.com/game/');
    expect(text).toBe('Five Cities, day 3\n🟢🟢🟢🟢🟢 1000/1000\nhttps://example.com/game/');
  });
});

describe('progress', () => {
  const guess = { latitude: 1, longitude: 2 };
  const play = (progress: Progress) => Array.from({ length: 5 }).reduce<Progress>((p) => addGuess(p, guess), progress);

  it('keeps the guesses of the day and allows no sixth', () => {
    const done = play(startDay(null, 7));
    expect(startDay(done, 7).guesses).toHaveLength(5);
    expect(addGuess(done, guess)).toBe(done);
  });

  it('counts days in a row and starts over after a gap', () => {
    const second = play(startDay(play(startDay(null, 7)), 8));
    expect(second.streak).toBe(2);
    expect(startDay(second, 9).streak).toBe(2);
    expect(startDay(second, 10).streak).toBe(0);
    expect(startDay(addGuess(startDay(second, 9), guess), 10).streak).toBe(0);
  });

  it('ignores damaged data', () => {
    for (const text of [null, '', '{', '[]', '{"day":1,"guesses":[{}],"streak":0,"finishedDay":null}']) {
      expect(parseProgress(text)).toBeNull();
    }
    const progress = startDay(null, 1);
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
  });
});
