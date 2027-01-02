import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat } from 'three';
import type { LensTable } from './lens';

/** The table as a texture. Half floats, because not every phone can blend between full ones. */
export function createLens({ data, distances, angles }: LensTable): DataTexture {
  const texture = new DataTexture(Uint16Array.from(data, DataUtils.toHalfFloat), distances, angles, RedFormat, HalfFloatType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}
