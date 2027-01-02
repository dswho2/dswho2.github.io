import { hex, mix } from '../color';
import { Behavior } from '../PointCloud';
import { DUST } from './motion';
import { addField, addHalo, CREAM, GOLD, ICE, PINK, starsOnRing } from './parts';
import type { Galaxy } from './types';

const RIM = 3.45;

const clumping = (radius: number, angle: number): number =>
  0.55 + 0.45 * Math.sin(angle * 7 - radius * 6 + 2 * Math.sin(angle * 3 + radius)) * Math.sin(angle * 13 + radius * 9);

export const sombrero: Galaxy = {
  name: 'Sombrero Galaxy',
  description: 'Messier 104, Virgo',
  tilt: DUST.tilt,
  roll: -0.16,
  build(cloud) {
    const { random } = cloud;
    addField(cloud, cloud.share(0.035));
    // A bulge far larger than the disc would suggest.
    for (let i = cloud.share(0.4); i > 0; i--) {
      const spread = Math.pow(random.next(), 0.6) * 1.3;
      const x = random.gaussian() * spread;
      const y = random.gaussian() * spread * 0.66;
      const z = random.gaussian() * spread;
      const distance = Math.hypot(x, y, z);
      const color = mix(CREAM, GOLD, Math.min(1, distance * 0.8));
      cloud.add(x, y, z, Math.max(0.08, 0.55 - distance * 0.16), color, Behavior.bulge);
    }
    for (let i = cloud.share(0.34); i > 0; i--) {
      const radius = 0.6 + 2.6 * Math.pow(random.next(), 0.55);
      const angle = random.angle();
      const brightness = 0.24 + 0.34 * clumping(radius, angle);
      const y = random.gaussian() * 0.022;
      const color = mix(GOLD, ICE, radius / 5);
      cloud.add(Math.cos(angle) * radius, y, Math.sin(angle) * radius, brightness, color, Behavior.disc);
    }
    const knots = Array.from({ length: 150 }, () => ({
      angle: random.angle(),
      radius: DUST.radius + random.gaussian() * 0.09,
      newborn: random.chance(0.3),
    }));
    for (let i = cloud.share(0.19); i > 0; i--) {
      if (random.chance(0.3)) {
        const knot = random.pick(knots);
        cloud.add(
          Math.cos(knot.angle) * knot.radius + random.gaussian() * 0.035,
          random.gaussian() * 0.014,
          Math.sin(knot.angle) * knot.radius + random.gaussian() * 0.035,
          0.75,
          knot.newborn ? PINK : ICE,
        );
      } else {
        const angle = random.angle();
        const radius = RIM + random.gaussian() * 0.11;
        const brightness = 0.2 + 0.5 * clumping(radius, angle) * random.next();
        const color = mix(hex('#ffb98a'), ICE, random.next());
        cloud.add(Math.cos(angle) * radius, random.gaussian() * 0.016, Math.sin(angle) * radius, brightness, color);
      }
    }
    addHalo(cloud);
  },
  placeStars: starsOnRing(RIM, 0.25),
};
