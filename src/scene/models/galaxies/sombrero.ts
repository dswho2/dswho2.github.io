import { hex, mix, type Rgb } from '../color';
import { Behavior } from '../PointCloud';
import { addField, addHalo, CREAM, GOLD, ICE, PINK, starsOnRing } from './parts';
import type { Galaxy } from './types';

const TILT = 0.4;
const RIM = 3.45;
const DUST_RADIUS = 3.42;

/** The dust lane hides what lies behind the near side of the rim. */
function isBehindDust(x: number, y: number, z: number): boolean {
  const screenY = y * Math.cos(TILT) - z * Math.sin(TILT);
  const depth = y * Math.sin(TILT) + z * Math.cos(TILT);
  const across = Math.abs(x) / DUST_RADIUS;
  if (depth > 2.6 || across >= 1) return false;
  const lane = -Math.sqrt(1 - across * across) * DUST_RADIUS * Math.sin(TILT);
  return screenY > lane - 0.035 && screenY < lane + 0.15;
}

const clumping = (radius: number, angle: number): number =>
  0.55 + 0.45 * Math.sin(angle * 7 - radius * 6 + 2 * Math.sin(angle * 3 + radius)) * Math.sin(angle * 13 + radius * 9);

export const sombrero: Galaxy = {
  name: 'Sombrero Galaxy',
  description: 'Messier 104, Virgo',
  tilt: TILT,
  roll: -0.16,
  build(cloud) {
    const { random } = cloud;
    // The dust lane only lines up from one side, so everything it covers holds still while the dial turns.
    const add = (x: number, y: number, z: number, brightness: number, color: Rgb) => {
      if (!isBehindDust(x, y, z) || random.chance(0.05)) cloud.add(x, y, z, brightness, color, Behavior.fixed);
    };
    addField(cloud, cloud.share(0.035));
    // A bulge far larger than the disc would suggest.
    for (let i = cloud.share(0.42); i > 0; i--) {
      const spread = Math.pow(random.next(), 0.6) * 1.3;
      const x = random.gaussian() * spread;
      const y = random.gaussian() * spread * 0.66;
      const z = random.gaussian() * spread;
      const distance = Math.hypot(x, y, z);
      add(x, y, z, Math.max(0.08, 0.55 - distance * 0.16), mix(CREAM, GOLD, Math.min(1, distance * 0.8)));
    }
    for (let i = cloud.share(0.36); i > 0; i--) {
      const radius = 0.6 + 2.6 * Math.pow(random.next(), 0.55);
      const angle = random.angle();
      const brightness = 0.24 + 0.34 * clumping(radius, angle);
      const y = random.gaussian() * 0.022;
      add(Math.cos(angle) * radius, y, Math.sin(angle) * radius, brightness, mix(GOLD, ICE, radius / 5));
    }
    const knots = Array.from({ length: 150 }, () => ({
      angle: random.angle(),
      radius: DUST_RADIUS + random.gaussian() * 0.09,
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
