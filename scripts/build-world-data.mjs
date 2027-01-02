// Bakes the map of the game: countries, seas, islands and lakes from Natural Earth (public domain).
// Needed after a city on a small island is added to src/game/cities.json: npm run data:world
// Downloads about 7 MB from naturalearthdata.com's own storage the first time, into node_modules/.cache.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseZip } from 'shpjs';
import { feature } from 'topojson-client';
import { encodeLines } from '../src/scene/data/codec.ts';
import { boundsOf, isInside, polygonsOf, simplify, squareKilometers } from './geometry.mjs';

const require = createRequire(import.meta.url);
const root = new URL('..', import.meta.url);

/** The names on the map, where Natural Earth shortens them or uses another one than the list of cities. */
const COUNTRY_NAMES = {
  'Antigua and Barb.': 'Antigua and Barbuda',
  'Ashmore and Cartier Is.': 'Ashmore and Cartier Islands',
  'Bosnia and Herz.': 'Bosnia and Herzegovina',
  'Br. Indian Ocean Ter.': 'British Indian Ocean Territory',
  'British Virgin Is.': 'British Virgin Islands',
  'Cabo Verde': 'Cape Verde',
  'Cayman Is.': 'Cayman Islands',
  'Central African Rep.': 'Central African Republic',
  Congo: 'Republic of the Congo',
  'Cook Is.': 'Cook Islands',
  "Côte d'Ivoire": 'Ivory Coast',
  'Dem. Rep. Congo': 'DR Congo',
  'Dominican Rep.': 'Dominican Republic',
  'Eq. Guinea': 'Equatorial Guinea',
  'Faeroe Is.': 'Faroe Islands',
  'Falkland Is.': 'Falkland Islands',
  'Fr. Polynesia': 'French Polynesia',
  'Fr. S. Antarctic Lands': 'French Southern Lands',
  'Heard I. and McDonald Is.': 'Heard Island',
  Macao: 'Macau',
  Macedonia: 'North Macedonia',
  'Marshall Is.': 'Marshall Islands',
  'N. Cyprus': 'Northern Cyprus',
  'N. Mariana Is.': 'Northern Mariana Islands',
  'Pitcairn Is.': 'Pitcairn Islands',
  'S. Geo. and the Is.': 'South Georgia',
  'S. Sudan': 'South Sudan',
  'Solomon Is.': 'Solomon Islands',
  'St-Barthélemy': 'Saint Barthélemy',
  'St-Martin': 'Saint Martin',
  'St. Kitts and Nevis': 'Saint Kitts and Nevis',
  'St. Pierre and Miquelon': 'Saint Pierre and Miquelon',
  'St. Vin. and Gren.': 'Saint Vincent and the Grenadines',
  'São Tomé and Principe': 'São Tomé and Príncipe',
  'Timor-Leste': 'East Timor',
  'Turks and Caicos Is.': 'Turks and Caicos Islands',
  'U.S. Virgin Is.': 'U.S. Virgin Islands',
  'United States of America': 'United States',
  eSwatini: 'Eswatini',
  'W. Sahara': 'Western Sahara',
  'Wallis and Futuna Is.': 'Wallis and Futuna',
};
const SEA_NAMES = {
  'Bahía de Campeche': 'Bay of Campeche',
  'Golfe du Lion': 'Gulf of Lion',
  'Golfo de California': 'Gulf of California',
  'Golfo de Panamá': 'Gulf of Panama',
  'Golfo San Jorge': 'San Jorge Gulf',
};
const NOT_A_SEA = /River|Reef|Inner Sea|North Western/;

async function download(path) {
  const folder = new URL('node_modules/.cache/natural-earth/', root);
  const file = new URL(`${path.split('/').at(-1)}.zip`, folder);
  if (!existsSync(file)) {
    const response = await fetch(`https://naturalearth.s3.amazonaws.com/${path}.zip`);
    if (!response.ok) throw new Error(`Could not download ${path}: ${response.status}`);
    mkdirSync(folder, { recursive: true });
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  return (await parseZip(readFileSync(file))).features.filter(({ geometry }) => geometry);
}

/** Leaves out what would round to the same place. */
const round = (line, units) => {
  const rounded = line.map(([x, y]) => [Math.round(x * units) / units, Math.round(y * units) / units]);
  return rounded.filter(([x, y], i) => i === 0 || x !== rounded[i - 1][0] || y !== rounded[i - 1][1]);
};

// Countries share their borders, so the file holds each piece of border once and a list of pieces per country.
const topology = require('world-atlas/countries-50m.json');
const [scaleX, scaleY] = topology.transform.scale;
const [moveX, moveY] = topology.transform.translate;
const arcs = topology.arcs.map((steps) => {
  let x = 0;
  let y = 0;
  const line = steps.map(([dx, dy]) => [(x += dx) * scaleX + moveX, (y += dy) * scaleY + moveY]);
  const rounded = round(line, 100);
  return rounded.length > 1 ? rounded : [rounded[0], rounded[0]];
});
const { geometries } = topology.objects.countries;
/**
 * These are part of another shape here, but nobody who taps South America means to say France.
 * West, south, east and north.
 */
const OVERSEAS = {
  France: {
    'French Guiana': [-56, 0, -50, 7],
    Guadeloupe: [-62, 15.7, -60.9, 16.6],
    Martinique: [-61.4, 14.3, -60.7, 15],
    Réunion: [55, -21.5, 56, -20.7],
    Mayotte: [44.9, -13.1, 45.4, -12.5],
  },
  'Indian Ocean Ter.': {
    'Christmas Island': [105, -11, 106, -10],
    'Cocos Islands': [96, -13, 97.5, -11],
  },
};

const countries = geometries.map(({ type, arcs: pieces, properties: { name } }) => ({
  name: COUNTRY_NAMES[name] ?? name,
  polygons: type === 'Polygon' ? [pieces] : pieces,
}));
const shapeOf = ({ polygons }) => polygonsOf(feature(topology, { type: 'MultiPolygon', arcs: polygons }).geometry);
for (const [parentName, parts] of Object.entries(OVERSEAS)) {
  const parent = countries.find(({ name }) => name === parentName);
  const names = shapeOf(parent).map(([[[x, y]]]) =>
    Object.keys(parts).find((name) => {
      const [west, south, east, north] = parts[name];
      return x > west && x < east && y > south && y < north;
    }),
  );
  for (const name of Object.keys(parts)) {
    const polygons = parent.polygons.filter((_, i) => names[i] === name);
    if (!polygons.length) throw new Error(`${name} is not on the map.`);
    countries.push({ name, polygons });
  }
  parent.polygons = parent.polygons.filter((_, i) => !names[i]);
  if (!parent.polygons.length) countries.splice(countries.indexOf(parent), 1);
}
const shapes = countries.map(shapeOf);

const cities = Object.values(JSON.parse(readFileSync(new URL('src/game/cities.json', root), 'utf8'))).flat();

// Smaller seas first, so that the Red Sea wins over the Indian Ocean.
const nameSea = (name) => {
  if (name !== name.toUpperCase()) return SEA_NAMES[name] ?? name;
  return name.toLowerCase().replace(/(^| )./g, (start) => start.toUpperCase());
};
const seas = (await download('50m_physical/ne_50m_geography_marine_polys'))
  .filter(({ properties }) => properties.name && !NOT_A_SEA.test(properties.name))
  .sort((a, b) => b.properties.scalerank - a.properties.scalerank)
  .map(({ properties, geometry }) => ({
    name: nameSea(properties.name),
    rings: polygonsOf(geometry).flat().map((ring) => round(ring, 5)).filter((ring) => ring.length > 3),
  }));

// The countries come from a coarser map, which leaves out the smallest islands. They are added from a finer one.
const known = shapes.flat(2).map((ring) => ({ ring, bounds: boundsOf(ring) }));
const isKnownLand = ([x, y]) =>
  known.filter(({ ring, bounds: [w, s, e, n] }) => x >= w && x <= e && y >= s && y <= n && isInside(x, y, ring)).length % 2 === 1;
const describe = ([west, south, east, north]) => ({ x: (west + east) / 2, y: (south + north) / 2, size: Math.max(east - west, north - south) });
const knownIslands = known.map(({ bounds }) => describe(bounds)).filter(({ size }) => size < 4);

function isNewIsland(ring) {
  const { x, y, size } = describe(boundsOf(ring));
  if (size > 6 || isKnownLand([x, y])) return false;
  const sample = ring.filter((_, i) => i % Math.ceil(ring.length / 12) === 0);
  if (sample.filter(isKnownLand).length > sample.length / 2) return false;
  // The same island can lie a little to the side on the coarser map.
  const squeeze = Math.cos((y * Math.PI) / 180);
  return !knownIslands.some((other) => {
    const isSimilar = other.size > size * 0.4 && other.size < size * 2.5;
    return isSimilar && Math.hypot((other.x - x) * squeeze, other.y - y) < Math.max(size, other.size) / 2;
  });
}

const fineLand = [...(await download('10m_physical/ne_10m_land')), ...(await download('10m_physical/ne_10m_minor_islands'))].flatMap(
  ({ geometry }) => polygonsOf(geometry).map(([outline]) => outline),
);
/** In km². Smaller ones are not worth their bytes, unless a city is on them. */
const SMALLEST = { lake: 150, island: 40 };
const hasCity = (ring) => {
  const [west, south, east, north] = boundsOf(ring);
  return cities.some(({ latitude: y, longitude: x }) => x > west && x < east && y > south && y < north && isInside(x, y, ring));
};
const islands = fineLand
  .filter((ring) => isNewIsland(ring) && (squareKilometers(ring) >= SMALLEST.island || hasCity(ring)))
  .map((ring) => round(simplify(ring, Math.min(0.01, describe(boundsOf(ring)).size * 0.06)), 500))
  .filter((ring) => ring.length > 3);

const lakes = (await download('10m_physical/ne_10m_lakes'))
  .flatMap(({ geometry }) => polygonsOf(geometry))
  .filter(([shore]) => squareKilometers(shore) >= SMALLEST.lake)
  .flatMap(([shore, ...inside]) => [shore, ...inside.filter((ring) => squareKilometers(ring) >= SMALLEST.island)])
  .map((ring) => round(simplify(ring, 0.012), 100))
  .filter((ring) => ring.length > 3);

const parts = {
  borders: encodeLines(arcs),
  seas: encodeLines(seas.flatMap(({ rings }) => rings), 5),
  islands: encodeLines(islands, 500),
  lakes: encodeLines(lakes),
};
writeFileSync(new URL('src/game/data/world.bin', root), Buffer.concat(Object.values(parts)));
const table = {
  sizes: Object.fromEntries(Object.entries(parts).map(([name, bytes]) => [name, bytes.length])),
  countries: countries.map(({ name, polygons }) => ({ name, rings: polygons.flat() })),
  seas: seas.map(({ name, rings }) => ({ name, rings: rings.length })),
};
writeFileSync(new URL('src/game/data/world.json', root), `${JSON.stringify(table)}\n`);
console.log(table.sizes, { countries: countries.length, seas: seas.length, islands: islands.length, lakes: lakes.length });
