import { GALAXIES, type GalaxyId } from '.';
import { AROUND, PointCloud, type PointModel } from '../PointCloud';

export function buildGalaxy(id: GalaxyId, count: number): PointModel {
  const cloud = new PointCloud(count, 21);
  GALAXIES[id].build(cloud);
  return cloud.pack(AROUND);
}
