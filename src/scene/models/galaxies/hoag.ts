import { TAU } from '../../../lib/math';
import { addArm, addBulge, addDisc, addField, addHalo, addRing, BLUE, starsOnRing } from './parts';
import type { Galaxy } from './types';

const RING_RADIUS = 2.55;
const WISPS = 5;

export const hoag: Galaxy = {
  name: 'Hoag’s Object',
  description: 'a ring galaxy, Serpens',
  tilt: 1.12,
  roll: 0.2,
  build(cloud) {
    addField(cloud, cloud.share(0.04));
    addBulge(cloud, cloud.share(0.2), 0.5, { flatness: 0.9 });
    addDisc(cloud, cloud.share(0.03), 1.6);
    addRing(cloud, cloud.share(0.5), RING_RADIUS, 0.19, { knots: 330, newborn: 0.07 });
    for (let i = 0; i < WISPS; i++) {
      const wisp = (along: number) => {
        const angle = (i * TAU) / WISPS + along * 1.7;
        const radius = 2.2 + along * 0.85;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
      };
      addArm(cloud, cloud.share(0.045), wisp, () => 0.07, { knots: 30, innerColor: BLUE });
    }
    addHalo(cloud);
    cloud.mirror();
  },
  placeStars: starsOnRing(RING_RADIUS),
};
