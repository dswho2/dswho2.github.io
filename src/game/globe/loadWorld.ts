import { TextureLoader, type Texture } from 'three';
import satelliteUrl from '../data/satellite.webp?url';
import worldUrl from '../data/world.bin?url';
import table from '../data/world.json';
import { Atlas } from './Atlas';

export interface World {
  atlas: Atlas;
  satellite: Texture;
}

async function loadAtlas(): Promise<Atlas> {
  const response = await fetch(worldUrl);
  if (!response.ok) throw new Error(`Could not load ${worldUrl}: ${response.status}`);
  return new Atlas(new Uint8Array(await response.arrayBuffer()), table);
}

let world: Promise<World> | null = null;

/** Everything the map is made of, about half a megabyte. Loaded once, when the game first opens. */
export function loadWorld(): Promise<World> {
  world ??= Promise.all([loadAtlas(), new TextureLoader().loadAsync(satelliteUrl)]).then(
    ([atlas, satellite]) => ({ atlas, satellite }),
    (error: unknown) => {
      // The next visit to the game tries again.
      world = null;
      throw error;
    },
  );
  return world;
}
