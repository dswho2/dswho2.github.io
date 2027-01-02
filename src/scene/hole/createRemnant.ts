import { DataTexture, FloatType, RGBAFormat } from 'three';
import type { Remnant } from './remnant';

/** The debris as two textures, which are read dot by dot and never blended. */
export function createRemnant({ directions, dots, places, colors }: Remnant): { places: DataTexture; colors: DataTexture } {
  const textures = { places: new DataTexture(places, dots, directions, RGBAFormat, FloatType), colors: new DataTexture(colors, dots, directions) };
  textures.places.needsUpdate = textures.colors.needsUpdate = true;
  return textures;
}
