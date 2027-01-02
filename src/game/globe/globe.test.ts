import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITIES } from '../cities';
import table from '../data/world.json';
import { Atlas, inSentence, nameSpot } from './Atlas';
import { findShores, islandZoom } from './shores';

const atlas = new Atlas(new Uint8Array(readFileSync(new URL('../data/world.bin', import.meta.url))), table);
const at = (latitude: number, longitude: number) => ({ latitude, longitude });
const named = (name: string) => atlas.countries.find((country) => country.name === name)!;

/** The list names some places more closely, or with their article. */
const OTHER_NAMES: Record<string, string> = {
  Honolulu: 'United States',
  Nassau: 'Bahamas',
  Longyearbyen: 'Norway',
};

describe('the atlas', () => {
  it('knows the country of every city, by the name that the game shows', () => {
    for (const city of Object.values(CITIES).flat()) {
      expect(atlas.countryOf(city)?.name, city.name).toBe(OTHER_NAMES[city.name] ?? city.country);
      const isOnBorder = city.name === 'Nicosia';
      if (!isOnBorder) expect(atlas.regionAt(city)?.name, city.name).toBe(atlas.countryOf(city).name);
    }
  });

  it.each([
    ['Libya', 27, 17],
    ['France', 46.5, 2.5],
    ['French Guiana', 4, -53],
    ['Lesotho', -29.5, 28.2], // a hole in South Africa
    ['South Africa', -29, 25],
    ['Russia', 66, -172], // past the date line
    ['Antarctica', -89, 10],
    ['Mediterranean Sea', 34, 18],
  ])('finds %s', (name, latitude, longitude) => {
    expect(atlas.regionAt(at(latitude, longitude))?.name).toBe(name);
  });

  it('lists the countries on the way, in order', () => {
    const names = atlas.route(at(41.9, 12.5), at(52.5, 13.4)).map(({ country }) => country.name);
    expect(names[0]).toBe('Italy');
    expect(names).toEqual(['Italy', 'Austria', 'Germany', 'Czechia']);
    const pacific = atlas.route(at(35.7, 139.7), at(37.8, -122.4));
    expect(pacific.map(({ country }) => country.name)).not.toContain('United Kingdom');
  });

  it('puts the name of a country inside it', () => {
    for (const name of ['France', 'United States', 'Russia', 'Brazil', 'Fiji', 'Algeria']) {
      expect(atlas.regionAt(nameSpot(named(name)).place), name).toBe(named(name));
    }
  });

  it('writes names as part of a sentence', () => {
    expect(inSentence(named('Libya'))).toBe('Libya');
    expect(inSentence(named('United States'))).toBe('the United States');
    expect(inSentence(atlas.regionAt(at(-20, 80)))).toBe('the Indian Ocean');
    expect(inSentence(null)).toBe('the open sea');
  });
});

describe('shores', () => {
  const closestTo = (latitude: number, longitude: number) =>
    atlas.lakes.filter((line) => line.length > 3).filter((line) => {
      const xs = line.map(([x]) => x);
      const ys = line.map(([, y]) => y);
      return longitude > Math.min(...xs) && longitude < Math.max(...xs) && latitude > Math.min(...ys) && latitude < Math.max(...ys);
    });
  const shores = findShores(atlas);
  const zoomOf = (line: unknown) => shores.find((shore) => shore.line === line)!.zoom;

  it.each([
    ['Superior', 47.5, -88],
    ['Ontario', 43.7, -77.9],
    ['Victoria', -1, 33],
    ['Ladoga', 60.8, 31.5],
    ['Titicaca', -15.8, -69.4],
  ])('of Lake %s always show', (_name, latitude, longitude) => {
    expect(closestTo(latitude, longitude).map(zoomOf)).toContain(0);
  });

  it('of every island show well before the closest zoom', () => {
    expect(Math.max(...atlas.islands.map(islandZoom))).toBeLessThanOrEqual(4);
    expect(shores.every(({ zoom }, i) => !i || zoom >= shores[i - 1]!.zoom)).toBe(true);
  });
});
