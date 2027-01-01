import { mix } from '../color';
import { addArm, addBulge, addDisc, addField, addHalo, CREAM, GOLD, ICE, starsOnPaths, type Path } from './parts';
import type { Galaxy } from './types';

const BAR_HALF_LENGTH = 1.9;
const ARMS = [0, Math.PI].map((startAngle): Path => (along) => {
  const angle = startAngle + along * 3.5;
  const radius = 1.72 + 1.35 * Math.pow(along, 0.8) + 0.25 * Math.sin(along * 3);
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
});

export const barred: Galaxy = {
  name: 'NGC 1300',
  description: 'a barred spiral, Eridanus',
  tilt: 0.95,
  roll: -0.3,
  build(cloud) {
    const { random } = cloud;
    addField(cloud, cloud.share(0.035));
    addBulge(cloud, cloud.share(0.09), 0.26);
    addDisc(cloud, cloud.share(0.22), 1.45);
    for (let i = cloud.share(0.16); i > 0; i--) {
      const x = random.gaussian() * 0.82;
      if (Math.abs(x) > BAR_HALF_LENGTH) continue;
      const width = 0.09 + 0.12 * Math.exp(-x * x * 2);
      const brightness = 0.62 - (0.2 * Math.abs(x)) / 1.75;
      const z = random.gaussian() * width + 0.06 * Math.sin(x * 2);
      cloud.add(x, random.gaussian() * 0.06, z, brightness, mix(CREAM, GOLD, random.next()));
    }
    for (const arm of ARMS) {
      addArm(cloud, cloud.share(0.25), arm, (along) => 0.08 + 0.13 * along, { knots: 220, innerColor: ICE });
    }
    addHalo(cloud);
    cloud.mirror();
  },
  placeStars: starsOnPaths(ARMS, 0.05, 0.8),
};
