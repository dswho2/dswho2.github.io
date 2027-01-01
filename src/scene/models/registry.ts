/** Builds any model by id. This runs inside the worker, and the data files are fetched only when a model needs them. */
import bordersUrl from '../data/earth-borders.bin?url';
import coastUrl from '../data/earth-coast.bin?url';
import landUrl from '../data/earth-land.bin?url';
import riftUrl from '../data/rift-cells.bin?url';
import treelineUrl from '../data/treeline-cells.bin?url';
import { buildEarth } from './earth';
import type { GalaxyId } from './galaxies';
import { buildGalaxy } from './galaxies/build';
import type { MapId } from './maps';
import { buildHowlingAbyss } from './maps/howlingAbyss';
import { buildSummonersRift } from './maps/summonersRift';
import { buildTwistedTreeline } from './maps/twistedTreeline';
import type { PointModel } from './PointCloud';

export type ModelId = 'earth' | `galaxy/${GalaxyId}` | `map/${MapId}`;

async function load(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

const BUILDERS: Record<Exclude<ModelId, `galaxy/${string}`>, (count: number) => PointModel | Promise<PointModel>> = {
  earth: async (count) => {
    const [land, coast, borders] = await Promise.all([landUrl, coastUrl, bordersUrl].map(load));
    return buildEarth(count, { land: land!, coast: coast!, borders: borders! });
  },
  'map/summonersRift': async (count) => buildSummonersRift(count, await load(riftUrl)),
  'map/twistedTreeline': async (count) => buildTwistedTreeline(count, await load(treelineUrl)),
  'map/howlingAbyss': buildHowlingAbyss,
};

export async function buildModel(id: ModelId, count: number): Promise<PointModel> {
  if (id.startsWith('galaxy/')) return buildGalaxy(id.slice('galaxy/'.length) as GalaxyId, count);
  return BUILDERS[id as keyof typeof BUILDERS](count);
}
