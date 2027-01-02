import { describe, expect, it } from 'vitest';
import { CITIES, countryNameOf, type City } from './cities';
import { citiesOf, dayNumber, untilTomorrow } from './daily';
import { dailyCitiesAhead, pickCity } from './freePlay';
import { addGuess, parseProgress, startDay, type Progress } from './progress';
import { accuracyOf, FULL_SCORE, judge, milesBetween, shareText, totalOf } from './score';

const all = Object.values(CITIES).flat();
const names = (day: number) => citiesOf(day).map(({ name }) => name);

describe('the cities', () => {
  it('are listed once, in places that exist', () => {
    expect(new Set(all.map(({ name, region, country }) => `${name}, ${region}, ${country}`)).size).toBe(all.length);
    const unclear = all.filter(({ name, region, country }) => !region.trim() || region === name || region === country);
    expect(unclear.map(({ name }) => name)).toEqual(['New York']);
    expect(all.filter(({ name, local, lang }) => Boolean(local) !== Boolean(lang) || local === name)).toEqual([]);
    const misplaced = all.filter(({ latitude, longitude }) => Math.abs(latitude) >= 90 || Math.abs(longitude) > 180);
    expect(misplaced).toEqual([]);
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
        "San Salvador de Jujuy",
        "Seinäjoki",
        "Deventer",
        "Gaborone",
        "Gudur",
      ]
    `);
  });

  it('do not repeat a city for a year', () => {
    const lastSeen = new Map<City, number>();
    for (let day = 1; day <= 800; day++) {
      for (const city of citiesOf(day)) {
        expect(day - (lastSeen.get(city) ?? -Infinity), city.name).toBeGreaterThan(360);
        lastSeen.set(city, day);
      }
    }
  });

  it('are in five different countries', () => {
    for (let day = 1; day <= 800; day++) expect(new Set(citiesOf(day).map(countryNameOf)).size).toBe(5);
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

describe('free play', () => {
  it('keeps the next daily cities to itself', () => {
    const kept = new Set(dailyCitiesAhead(3));
    for (const day of [3, 4, 30, 63]) for (const city of citiesOf(day)) expect(kept.has(city)).toBe(true);
    for (let i = 0; i < 300; i++) expect(kept.has(pickCity(kept))).toBe(false);
  });

  it('mixes the levels like a day does', () => {
    const tierAt = (random: number) =>
      Object.entries(CITIES).find(([, cities]) => cities.includes(pickCity(new Set(), () => random)))![0];
    expect([0.1, 0.3, 0.5, 0.7, 0.9].map(tierAt)).toEqual(['easy', 'medium', 'medium', 'hard', 'hard']);
  });

  it('goes on when every city has been seen', () => {
    expect(pickCity(new Set(all))).toBeDefined();
  });
});

describe('the score', () => {
  const paris = { latitude: 48.858, longitude: 2.353 };

  it('measures along the globe', () => {
    expect(milesBetween(paris, { latitude: 51.507, longitude: -0.128 })).toBeCloseTo(213, 0);
    expect(milesBetween({ latitude: 0, longitude: 179 }, { latitude: 0, longitude: -179 })).toBeCloseTo(138, 0);
  });

  it('falls with distance', () => {
    expect([0, 25, 350, 1000, 3000, 6000, 12437, 12500].map(accuracyOf)).toEqual([100, 100, 90, 72, 33, 7, 0, 0]);
  });

  it('is worth the same for cities of the same level', () => {
    const cities = citiesOf(1);
    const results = judge(cities, cities.map(({ latitude, longitude }) => ({ latitude: latitude - 7, longitude })));
    expect(results.map(({ points }) => points)).toEqual([86, 172, 172, 215, 215]);
    expect(FULL_SCORE).toBe(1000);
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
