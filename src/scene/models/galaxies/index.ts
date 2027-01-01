import { barred } from './barred';
import { cartwheel } from './cartwheel';
import { hoag } from './hoag';
import { sombrero } from './sombrero';
import type { Galaxy } from './types';
import { whirlpool } from './whirlpool';

/** In the order they appear in the picker. The first one is shown to begin with. */
export const GALAXIES = { whirlpool, barred, sombrero, hoag, cartwheel } satisfies Record<string, Galaxy>;

export type GalaxyId = keyof typeof GALAXIES;
export const GALAXY_IDS = Object.keys(GALAXIES) as GalaxyId[];
export type { Galaxy, StarPosition } from './types';
