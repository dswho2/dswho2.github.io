import { buildCat } from '../cat/build';
import { buildHole } from '../hole/build';
import { buildRemnant } from '../hole/remnant';
import { buildWhale } from '../sea/whale/shape';

/** Everything that takes too long to build where it would hold up the page. */
export const CRAFTS = { cat: buildCat, hole: buildHole, remnant: buildRemnant, whale: buildWhale };

export type CraftName = keyof typeof CRAFTS;
export type CraftInput<K extends CraftName> = Parameters<(typeof CRAFTS)[K]>[0];
export type CraftResult<K extends CraftName> = ReturnType<(typeof CRAFTS)[K]>;
