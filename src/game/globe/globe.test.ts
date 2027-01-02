import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITIES, countryNameOf } from '../cities';
import type { Line } from '../../scene/data/codec';
import type { Place } from '../../scene/models/earth';
import table from '../data/world.json';
import { Atlas, inSentence, nameSpot } from './Atlas';
import { findShores, lakeZoom } from './shores';

const atlas = new Atlas(new Uint8Array(readFileSync(new URL('../data/world.bin', import.meta.url))), table);
const at = (latitude: number, longitude: number) => ({ latitude, longitude });
const named = (name: string) => atlas.countries.find((country) => country.name === name)!;

const cities = Object.values(CITIES).flat();

describe('the atlas', () => {
  it('has the country of every city', () => {
    const missing = cities.filter((city) => !atlas.countries.some(({ name }) => name === countryNameOf(city)));
    expect(missing).toEqual([]);
  });

  it('finds that country where the city is', () => {
    const elsewhere = cities.filter((city) => atlas.regionAt(city) !== atlas.countryOf(city));
    // Borders are simplified. These are next to one.
    expect(elsewhere.map(({ name }) => name)).toMatchInlineSnapshot(`
      [
        "Jerusalem",
        "Nicosia",
        "El Paso",
        "Macau",
        "Laredo",
        "Görlitz",
        "Saint-Louis",
        "Melilla",
        "Brownsville",
        "Sault Ste. Marie",
        "Savannakhet",
        "San Andrés",
        "Móng Cái",
        "Konstanz",
        "Drobeta-Turnu Severin",
        "Narva",
        "Nusaybin",
        "Magong",
        "Mandera",
        "Yacuiba",
        "Bekobod",
        "Ruili",
        "Ceuta",
        "Kawthaung",
        "Karimganj",
        "Ayn al Arab",
      ]
    `);
  });

  it('writes the names of countries in full', () => {
    const shortened = atlas.countries.map(({ name }) => name).filter((name) => /\.(?!S\.)(?! Virgin)|^St\b/.test(name));
    expect(shortened).toEqual([]);
  });

  it.each([
    ['Libya', 27, 17],
    ['Bahamas', 25.06, -77.34],
    ['Christmas Island', -10.49, 105.63],
    ['France', 46.5, 2.5],
    ['French Guiana', 4, -53],
    ['Lesotho', -29.5, 28.2], // a hole in South Africa
    ['South Africa', -29, 25],
    ['Réunion', -21.1, 55.5],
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
  const shores = findShores(atlas);
  const isAround = (line: Line, { latitude, longitude }: Place) => {
    const [xs, ys] = [line.map(([x]) => x), line.map(([, y]) => y)];
    return (
      longitude > Math.min(...xs) - 0.03 &&
      longitude < Math.max(...xs) + 0.03 &&
      latitude > Math.min(...ys) - 0.03 &&
      latitude < Math.max(...ys) + 0.03
    );
  };

  it.each([
    ['Superior', 47.5, -88],
    ['Michigan', 44, -87],
    ['Huron', 44.8, -82.4],
    ['Erie', 42.2, -81.2],
    ['Ontario', 43.7, -77.9],
    ['Victoria', -1, 33],
  ])('of Lake %s always show', (_name, latitude, longitude) => {
    expect(atlas.lakes.filter((line) => isAround(line, at(latitude, longitude))).map(lakeZoom)).toContain(0);
  });

  it.each(['Valletta', 'Singapore', 'Malé', 'Nassau', 'Bridgetown', 'Honolulu', 'Macau'])(
    'around %s show long before the closest zoom',
    (name) => {
      const city = cities.find((candidate) => candidate.name === name)!;
      const around = shores.filter(({ line }) => isAround(line, city));
      expect(Math.min(...around.map(({ zoom }) => zoom))).toBeLessThanOrEqual(2.75);
    },
  );

  it('come in the order in which they appear', () => {
    expect(shores.every(({ zoom }, i) => !i || zoom >= shores[i - 1]!.zoom)).toBe(true);
  });
});
