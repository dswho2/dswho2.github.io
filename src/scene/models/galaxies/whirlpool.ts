import { hex } from '../color';
import { addArm, addBulge, addDisc, addField, addHalo, BLUE, spiral, starsOnPaths } from './parts';
import type { Galaxy } from './types';

const ARMS = [0.4, Math.PI + 0.4].map((startAngle) => spiral(0.5, 3.4, 0.3, startAngle));
const SPURS = 22;

export const whirlpool: Galaxy = {
  name: 'Whirlpool Galaxy',
  description: 'Messier 51, Canes Venatici',
  tilt: 1.05,
  roll: 0.25,
  build(cloud) {
    const { random } = cloud;
    addField(cloud, cloud.share(0.035));
    addBulge(cloud, cloud.share(0.06), 0.3);
    addDisc(cloud, cloud.share(0.27), 1.35);
    for (const arm of ARMS) addArm(cloud, cloud.share(0.26), arm, (along) => 0.08 + 0.13 * along);
    // Feathers: short spurs peeling off the arms.
    for (let i = 0; i < SPURS; i++) {
      const [x, z] = ARMS[i % 2]!(0.15 + random.next() * 0.75);
      const radius = Math.hypot(x, z);
      const angle = Math.atan2(z, x);
      const length = 0.5 + random.next() * 0.5;
      const spur = (along: number) => {
        const r = radius * (1 + along * 0.42);
        return [Math.cos(angle + along * length) * r, Math.sin(angle + along * length) * r] as const;
      };
      addArm(cloud, cloud.share(0.004), spur, () => 0.035, { knots: 8, brightness: 0.5, innerColor: BLUE });
    }
    // The companion galaxy, NGC 5195, at the tip of one arm.
    const [x, z] = ARMS[0]!(1);
    addBulge(cloud, cloud.share(0.05), 0.24, { flatness: 0.8, x: x * 1.06, z: z * 1.06, color: hex('#ffb877') });
    addHalo(cloud);
    cloud.mirror();
  },
  placeStars: starsOnPaths(ARMS, 0.42, 0.9),
};
