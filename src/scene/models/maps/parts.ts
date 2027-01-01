import { hex } from '../color';
import type { Rgb } from '../color';
import { ACROSS, type PointCloud, type PointModel } from '../PointCloud';

export const BLUE_TEAM = hex('#58a6ff');
export const RED_TEAM = hex('#ff5a4d');

/** Cell values in the traced map files. */
export const Cell = { wall: 0, lane: 1, river: 2, jungle: 3, base: 4, outside: 5 } as const;

/** Point counts for landmarks were tuned on a cloud of this size, and grow or shrink with the real one. */
const TUNED_FOR = 290_000;
export const landmarkPoints = (cloud: PointCloud, count: number): number => (count * cloud.capacity) / TUNED_FOR;

export interface Tower {
  x: number;
  z: number;
  color: Rgb;
  height: number;
  radius: number;
  points: number;
}

export function addTower(cloud: PointCloud, { x, z, color, height, radius, points }: Tower): void {
  const { random } = cloud;
  for (let i = landmarkPoints(cloud, points); i > 0; i--) {
    const level = random.next();
    const angle = random.angle();
    const isTop = level > 0.78;
    const width = radius * (level > 0.8 ? 1.5 : 1);
    cloud.add(x + Math.cos(angle) * width, level * height, z + Math.sin(angle) * width, isTop ? 1.03 : 0.55, color);
  }
}

/** A mottled pattern, used for treetops. */
export const foliage = (x: number, y: number): number =>
  0.5 + 0.5 * Math.sin(x * 310 + Math.sin(y * 190) * 2) * Math.sin(y * 290);

/** Models are written about 2 units wide and enlarged here. Maps are lit a little brighter than the other shapes. */
export function packMap(cloud: PointCloud, size: number): PointModel {
  cloud.scale(size);
  cloud.brighten(1.12, 0.03);
  return cloud.pack(ACROSS);
}
