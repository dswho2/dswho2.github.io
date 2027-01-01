import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeLines, decodeRuns, encodeLines, encodeRuns } from '../data/codec';
import { buildEarth, toPlace, toSphere } from './earth';
import { GALAXIES, GALAXY_IDS } from './galaxies';
import { buildGalaxy } from './galaxies/build';
import { buildHowlingAbyss } from './maps/howlingAbyss';
import { buildSummonersRift } from './maps/summonersRift';
import { buildTwistedTreeline } from './maps/twistedTreeline';
import { POSITION_RANGE, type PointModel } from './PointCloud';

const COUNT = 20_000;
const data = (name: string) => new Uint8Array(readFileSync(new URL(`../data/${name}.bin`, import.meta.url)));
const earthData = { land: data('earth-land'), coast: data('earth-coast'), borders: data('earth-borders') };

const builders: Record<string, () => PointModel> = {
  earth: () => buildEarth(COUNT, earthData),
  summonersRift: () => buildSummonersRift(COUNT, data('rift-cells')),
  twistedTreeline: () => buildTwistedTreeline(COUNT, data('treeline-cells')),
  howlingAbyss: () => buildHowlingAbyss(COUNT),
  ...Object.fromEntries(GALAXY_IDS.map((id) => [id, () => buildGalaxy(id, COUNT)])),
};

describe.each(Object.entries(builders))('%s', (_, build) => {
  const model = build();

  it('fills every point with a visible one', () => {
    expect(model.positions).toHaveLength(COUNT * 4);
    let lit = 0;
    for (let i = 3; i < model.positions.length; i += 4) if (model.positions[i]! > 0) lit++;
    expect(lit / COUNT).toBeGreaterThan(0.98);
  });

  it('fits the range that positions are stored in', () => {
    let clipped = 0;
    for (const value of model.positions) if (Math.abs(value) === 32767) clipped++;
    expect(clipped).toBe(0);
  });

  it('comes out the same every time', () => {
    expect(build()).toEqual(model);
  });

  it('looks the same when it is thinned out', () => {
    const meanRadius = (points: number) => {
      let sum = 0;
      for (let i = 0; i < points * 4; i += 4) sum += Math.hypot(model.positions[i]!, model.positions[i + 2]!);
      return ((sum / points) * POSITION_RANGE) / 32767;
    };
    expect(meanRadius(COUNT * 0.35) / meanRadius(COUNT)).toBeCloseTo(1, 1);
  });
});

describe('galaxy stars', () => {
  it.each(GALAXY_IDS)('%s has a separate spot for any number of projects', (id) => {
    for (const count of [1, 2, 7, 11, 30]) {
      const stars = GALAXIES[id].placeStars(count);
      expect(new Set(stars.map(String)).size).toBe(count);
    }
  });
});

describe('the land mask', () => {
  const mask = decodeRuns(earthData.land, 1440 * 720);
  const isLand = (latitude: number, longitude: number) =>
    mask[Math.floor((90 - latitude) * 4) * 1440 + Math.floor((longitude + 180) * 4)] === 1;

  it('has continents and oceans where they belong', () => {
    expect(isLand(39, -98), 'Kansas').toBe(true);
    expect(isLand(-25, 134), 'Australia').toBe(true);
    expect(isLand(65, 100), 'Siberia').toBe(true);
    expect(isLand(-85, 0), 'Antarctica').toBe(true);
    expect(isLand(0, -140), 'Pacific').toBe(false);
    expect(isLand(65, -179.9) && isLand(-20, -175), 'rows at the date line').toBe(false);
  });

  it('puts north up and east to the right', () => {
    expect(toSphere({ latitude: 90, longitude: 0 }, 1)[1]).toBeCloseTo(1);
    expect(toSphere({ latitude: 0, longitude: 90 }, 1)[0]).toBeCloseTo(1);
    const [x, y, z] = toSphere({ latitude: -33, longitude: 151 }, 2);
    expect(toPlace({ x, y, z }).latitude).toBeCloseTo(-33);
    expect(toPlace({ x, y, z }).longitude).toBeCloseTo(151);
  });
});

describe('the data formats', () => {
  it('survive a round trip', () => {
    const values = [0, 0, 0, 5, 1, 1, ...Array<number>(300).fill(2)];
    expect([...decodeRuns(encodeRuns(values), values.length)]).toEqual(values);
    const lines: [number, number][][] = [[[-180, 90], [179.99, -89.5]], [[0.01, 0], [0, 0.01], [-0.01, 0]]];
    expect(decodeLines(encodeLines(lines))).toEqual(lines);
  });
});
