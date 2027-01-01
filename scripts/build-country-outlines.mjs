// Bakes the outline of every country with a city in the game, from Natural Earth 1:50m (public domain).
// Needed after a city from a new country is added to src/game/cities.json: npm run data:countries
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { encodeLines } from '../src/scene/data/codec.ts';
import { simplify, splitAtSeams } from './geometry.mjs';

const DETAIL = 0.05; // degrees a point may stray before it is kept
const SMALLEST_RING = 4; // points

const require = createRequire(import.meta.url);
const world = require('world-atlas/countries-50m.json');
const root = new URL('..', import.meta.url);
const cities = Object.values(JSON.parse(readFileSync(new URL('src/game/cities.json', root), 'utf8'))).flat();

const countries = feature(world, world.objects.countries).features.map(({ geometry }) => ({
  polygons: geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates,
}));

const isInside = (x, y, ring) =>
  ring.reduce((inside, [x1, y1], i) => {
    const [x0, y0] = ring.at(i - 1);
    return y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0 ? !inside : inside;
  }, false);

/** 0 inside. A port can fall just outside the simplified coast, so otherwise it is the distance to the coast. */
function distanceTo({ polygons }, { longitude, latitude }) {
  // Inside a hole is outside: Lesotho is a hole in South Africa.
  if (polygons.some((rings) => rings.filter((ring) => isInside(longitude, latitude, ring)).length % 2)) return 0;
  return Math.min(...polygons.flat(2).map(([x, y]) => Math.hypot(x - longitude, y - latitude)));
}

const outlines = [];
const numbers = new Map();
const index = {};
for (const city of cities) {
  const [nearest] = countries.map((country) => [country, distanceTo(country, city)]).sort(([, a], [, b]) => a - b);
  const [country, distance] = nearest;
  if (distance > 0.3) throw new Error(`No country found around ${city.name}.`);
  if (!numbers.has(country)) {
    const rings = country.polygons.flat().flatMap(splitAtSeams).map((ring) => simplify(ring, DETAIL));
    const kept = rings.filter((ring) => ring.length >= SMALLEST_RING);
    numbers.set(country, outlines.push(encodeLines(kept.length ? kept : rings)) - 1);
  }
  index[city.name] = numbers.get(country);
}

// One file with every outline, and a table with where each begins.
const starts = [0];
for (const bytes of outlines) starts.push(starts.at(-1) + bytes.length);
writeFileSync(new URL('src/game/data/countries.bin', root), Buffer.concat(outlines));
writeFileSync(new URL('src/game/data/countries.json', root), `${JSON.stringify({ starts, byCity: index })}\n`);
console.log(`${outlines.length} countries, ${(starts.at(-1) / 1024).toFixed(1)} kB`);
