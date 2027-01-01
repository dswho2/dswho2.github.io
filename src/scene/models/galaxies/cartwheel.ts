import { TAU } from '../../../lib/math';
import { hex } from '../color';
import { addArm, addBulge, addDisc, addField, addHalo, addRing, GOLD, starsOnRing } from './parts';
import type { Galaxy } from './types';

const RIM_RADIUS = 3.15;
const SPOKES = 11;

export const cartwheel: Galaxy = {
  name: 'Cartwheel Galaxy',
  description: 'ESO 350-40, Sculptor',
  tilt: 0.98,
  roll: -0.22,
  build(cloud) {
    const { random } = cloud;
    addField(cloud, cloud.share(0.035));
    addBulge(cloud, cloud.share(0.08), 0.26);
    addRing(cloud, cloud.share(0.1), 0.95, 0.07, { color: GOLD, clustered: 0.15, brightness: 0.6 });
    addRing(cloud, cloud.share(0.45), RIM_RADIUS, 0.1, { knots: 380, newborn: 0.38, clustered: 0.42 });
    addDisc(cloud, cloud.share(0.06), 1.5, 3);
    for (let i = 0; i < SPOKES; i++) {
      const start = (i * TAU) / SPOKES + random.gaussian() * 0.12;
      const bend = 0.3 + random.next() * 0.5;
      const spoke = (along: number) => {
        const angle = start + bend * along * along;
        const radius = 1 + 2.1 * along;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
      };
      addArm(cloud, cloud.share(0.019), spoke, () => 0.055, { knots: 14, brightness: 0.42, innerColor: GOLD });
    }
    // Two small neighbors, one of which may have punched through the middle.
    addBulge(cloud, cloud.share(0.02), 0.13, { flatness: 0.6, x: 4.5, z: -1.2, color: hex('#a9c0ff') });
    addBulge(cloud, cloud.share(0.02), 0.14, { flatness: 0.8, x: 4.25, z: -2.2 });
    addHalo(cloud);
    cloud.mirror();
  },
  placeStars: starsOnRing(RIM_RADIUS),
};
