// Bakes Natural Earth 1:50m (public domain) into the small binary files the globe is built from.
// Only needed when the source data or the level of detail changes: npm run data:earth
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { feature, mesh } from 'topojson-client';
import { encodeLines, encodeRuns } from '../src/scene/data/codec.ts';

const MASK_WIDTH = 1440;
const MASK_HEIGHT = 720;
const COAST_DETAIL = 0.05; // degrees a point may stray before it is kept
const BORDER_DETAIL = 0.06;

const require = createRequire(import.meta.url);
const land = require('world-atlas/land-50m.json');
const countries = require('world-atlas/countries-50m.json');
const output = (name) => new URL(`../src/scene/data/${name}`, import.meta.url);

/** Douglas-Peucker, with longitude squeezed to match the distance it covers at that latitude. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const pending = [[0, points.length - 1]];
  while (pending.length) {
    const [from, to] = pending.pop();
    const [x0, y0] = points[from];
    const squeeze = Math.cos((y0 * Math.PI) / 180) || 0.01;
    const dx = (points[to][0] - x0) * squeeze;
    const dy = points[to][1] - y0;
    const length = Math.hypot(dx, dy);
    let farthest = 0;
    let index = 0;
    for (let i = from + 1; i < to; i++) {
      const u = (points[i][0] - x0) * squeeze;
      const v = points[i][1] - y0;
      const distance = length < 1e-9 ? Math.hypot(u, v) : Math.abs(u * dy - v * dx) / length;
      if (distance > farthest) [farthest, index] = [distance, i];
    }
    if (farthest > tolerance) {
      keep[index] = 1;
      pending.push([from, index], [index, to]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Drops the artificial segments along the date line and the south pole. */
function splitAtSeams(line) {
  const parts = [[line[0]]];
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1];
    const [x1, y1] = line[i];
    const onDateLine = Math.abs(x0) > 179.95 && Math.abs(x1) > 179.95;
    const onPole = y0 < -89 && y1 < -89;
    if (onDateLine || onPole || Math.abs(x0 - x1) > 180) parts.push([]);
    parts.at(-1).push(line[i]);
  }
  return parts.filter((part) => part.length > 1);
}

const pack = (lines, tolerance) => encodeLines(lines.flatMap(splitAtSeams).map((line) => simplify(line, tolerance)));

/** Rings that cross the date line are unwrapped first. Otherwise whole rows of land and sea swap. */
function unwrapRing(ring) {
  const points = [[...ring[0]]];
  for (const [longitude, latitude] of ring.slice(1)) {
    const previous = points.at(-1)[0];
    points.push([longitude - 360 * Math.round((longitude - previous) / 360), latitude]);
  }
  const [first, last] = [points[0], points.at(-1)];
  // A ring that circles the pole never closes, so it is closed underneath the map.
  if (Math.abs(last[0] - first[0]) > 180) points.push([last[0], -90.5], [first[0], -90.5], [...first]);
  return points;
}

function rasterizeLand() {
  const source = feature(land, land.objects.land);
  const polygons = (source.features ?? [source]).flatMap(({ geometry }) =>
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates,
  );
  const rings = polygons.flat().map(unwrapRing);
  const mask = new Uint8Array(MASK_WIDTH * MASK_HEIGHT);
  const toColumn = (longitude) => Math.ceil(((longitude + 180) * MASK_WIDTH) / 360 - 0.5);
  for (let row = 0; row < MASK_HEIGHT; row++) {
    const latitude = 90 - ((row + 0.5) * 180) / MASK_HEIGHT;
    for (const ring of rings) {
      const crossings = [];
      for (let i = 1; i < ring.length; i++) {
        const [x0, y0] = ring[i - 1];
        const [x1, y1] = ring[i];
        if (y0 > latitude !== y1 > latitude) crossings.push(x0 + ((latitude - y0) / (y1 - y0)) * (x1 - x0));
      }
      crossings.sort((a, b) => a - b);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        for (let column = toColumn(crossings[i]); column < toColumn(crossings[i + 1]); column++) {
          mask[row * MASK_WIDTH + (((column % MASK_WIDTH) + MASK_WIDTH) % MASK_WIDTH)] ^= 1;
        }
      }
    }
  }
  return mask;
}

const files = {
  'earth-land.bin': encodeRuns(rasterizeLand()),
  'earth-coast.bin': pack(mesh(land).coordinates, COAST_DETAIL),
  'earth-borders.bin': pack(mesh(countries, countries.objects.countries, (a, b) => a !== b).coordinates, BORDER_DETAIL),
};
for (const [name, bytes] of Object.entries(files)) {
  writeFileSync(output(name), bytes);
  console.log(name, `${(bytes.length / 1024).toFixed(1)} kB`);
}
