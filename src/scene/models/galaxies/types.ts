import type { PointCloud } from '../PointCloud';

export interface Galaxy {
  name: string;
  /** Catalog number or type, and the constellation it is in. */
  description: string;
  /** Radians the disc leans toward the viewer, and then to the side. */
  tilt: number;
  roll: number;
  /** Fills the cloud. The disc lies in the xz plane and is about 3.5 units from center to edge. */
  build(cloud: PointCloud): void;
  /** Spots for the project stars, evenly spaced in angle so that each turn of the dial is the same size. */
  placeStars(count: number): StarPosition[];
}

export type StarPosition = readonly [x: number, z: number];
