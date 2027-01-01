import { TAU } from '../../../lib/math';
import { hex, mix, type Rgb } from '../color';
import { Behavior, PointCloud, type PointModel } from '../PointCloud';
import { addTower, BLUE_TEAM, RED_TEAM, type Tower, packMap } from './parts';

const SIZE = 4.6;
/** Half the length of the bridge. */
const REACH = 1.36;

const BRIDGE_BLUE = hex('#86b4ff');
const BRIDGE_SAND = hex('#e6d3a4');
const BRIDGE_PINK = hex('#eaa2d4');
const STONE = hex('#b9a78c');
const SNOW = hex('#f2f8ff');
const DEEP = hex('#2746b8');
const ICE = hex('#58a8ff');
const SWIRL = hex('#6f86ff');
const RED_POOL = hex('#a05ad8');

/** Half the width of the bridge, which opens out at both ends. */
const halfWidth = (along: number): number =>
  0.165 + 0.085 * Math.min(1, Math.max(0, Math.max(-0.56 - along, along - 0.68) / 0.06));

const deckColor = (along: number): Rgb =>
  mix(BRIDGE_SAND, along < 0 ? BRIDGE_BLUE : BRIDGE_PINK, Math.min(1, Math.abs(along) / 0.95));

/** The bridge runs corner to corner: `along` its length and `across` it. */
const toMap = (along: number, across: number) => ({
  x: (along + across) * Math.SQRT1_2,
  z: (across - along) * Math.SQRT1_2,
});

/** Modeled by hand, with proportions read off the in-game minimap. */
export function buildHowlingAbyss(count: number): PointModel {
  const cloud = new PointCloud(count, 33);
  addDeck(cloud);
  addParapets(cloud);
  addPiers(cloud);
  addIce(cloud);
  addWind(cloud);
  addBuildings(cloud);
  addSnowAndDepths(cloud);
  return packMap(cloud, SIZE);
}

function place(cloud: PointCloud, along: number, across: number, y: number, brightness: number, color: Rgb): void {
  const { x, z } = toMap(along, across);
  cloud.add(x, y, z, brightness, color);
}

/** Paving slabs with a channel of light down the middle. */
function addDeck(cloud: PointCloud): void {
  const { random } = cloud;
  for (let i = cloud.share(0.4); i > 0; i--) {
    const along = random.spread(REACH);
    const across = random.spread(halfWidth(along));
    const fromMiddle = Math.abs(across);
    const channel = Math.abs(along - 0.06) > 0.66 ? 0.055 : 0.014;
    if (fromMiddle < channel) {
      const brightness = fromMiddle > channel - 0.006 ? 0.85 : 0.42;
      place(cloud, along, across, -0.006, brightness, along < 0 ? BLUE_TEAM : RED_POOL);
      continue;
    }
    const rowOffset = (Math.floor(along * 9) % 2) * 0.5;
    const isJoint = Math.abs((along * 9) % 1) < 0.06 || Math.abs((across * 13 + rowOffset) % 1) < 0.07;
    place(cloud, along, across, 0, isJoint ? 0.16 : 0.42 + 0.2 * random.next(), deckColor(along));
  }
}

/** Low walls along both sides, broken here and there, with snow on top. */
function addParapets(cloud: PointCloud): void {
  const { random } = cloud;
  for (let i = cloud.share(0.13); i > 0; i--) {
    const along = random.spread(REACH);
    const side = random.sign();
    const isBroken = Math.sin(along * 31 + side * 2) > 0.86;
    const height = isBroken ? 0.015 : Math.sin(along * 90) > 0 ? 0.075 : 0.055;
    const y = random.next() * height;
    const snowy = y > 0.05;
    place(cloud, along, side * (halfWidth(along) + random.next() * 0.026), y, snowy ? 0.9 : 0.4, snowy ? SNOW : STONE);
  }
}

/** Piers and arches going down into the dark. */
function addPiers(cloud: PointCloud): void {
  const { random } = cloud;
  for (let i = cloud.share(0.1); i > 0; i--) {
    const pier = Math.floor(random.next() * 7) - 3;
    const along = pier * 0.4 + random.spread(0.055);
    const depth = Math.pow(random.next(), 1.5);
    const across = random.sign() * (halfWidth(along) + 0.03 * random.next());
    place(cloud, along, across, -0.95 * depth, 0.5 * (1 - depth) + 0.06, mix(STONE, DEEP, depth));
  }
  for (let i = cloud.share(0.07); i > 0; i--) {
    const along = random.spread(REACH);
    const inArch = (((along / 0.4) % 1) + 1.5) % 1 - 0.5;
    const y = (-0.04 - 1.3 * inArch * inArch) * (random.chance(0.6) ? 1 : random.next());
    place(cloud, along, random.sign() * (halfWidth(along) + 0.02 * random.next()), y, 0.34, STONE);
  }
}

/** Crystals rising from the chasm walls, and icicles under the edge of the bridge. */
function addIce(cloud: PointCloud): void {
  const { random } = cloud;
  const crystals = Array.from({ length: 74 }, () => ({
    along: random.spread(1.25),
    across: random.sign() * (0.44 + random.next() * 0.75),
    base: -0.75 + random.next() * 0.25,
    height: 0.25 + random.next() * random.next() * 0.75,
    radius: 0.02 + random.next() * 0.05,
  }));
  for (let i = cloud.share(0.13); i > 0; i--) {
    const crystal = random.pick(crystals);
    const level = 1 - Math.sqrt(random.next());
    // More than half the points sit on the six edges, which keeps the facets crisp.
    const angle = ((Math.floor(random.next() * 6) + (random.chance(0.55) ? 0 : random.next())) * TAU) / 6;
    const width = crystal.radius * (1 - level);
    place(
      cloud,
      crystal.along + Math.cos(angle) * width,
      crystal.across + Math.sin(angle) * width,
      crystal.base + crystal.height * level,
      0.22 + 0.7 * level * level,
      mix(ICE, SNOW, level * level),
    );
  }
  const icicles = 120;
  for (let i = cloud.share(0.03); i > 0; i--) {
    const icicle = (random.next() * icicles) | 0;
    const along = ((icicle / icicles) * 2 - 1) * REACH;
    const drop = random.next();
    const length = 0.05 + (0.11 * ((icicle * 37) % 10)) / 10;
    place(
      cloud,
      along + random.gaussian() * 0.004 * (1 - drop),
      (icicle % 2 ? -1 : 1) * (halfWidth(along) + 0.024),
      -0.02 - drop * length,
      0.75 - 0.5 * drop,
      SNOW,
    );
  }
}

/** Curls of wind along the bottom of the drop. */
function addWind(cloud: PointCloud): void {
  const { random } = cloud;
  const curls = Array.from({ length: 15 }, () => ({
    along: random.spread(1.2),
    across: random.sign() * (0.5 + random.next() * 0.65),
    size: 0.12 + random.next() * 0.2,
    start: random.angle(),
    direction: random.sign(),
  }));
  for (let i = cloud.share(0.1); i > 0; i--) {
    const curl = random.pick(curls);
    const out = random.next();
    const radius = curl.size * (0.12 + out * 1.1) + random.gaussian() * 0.008;
    const angle = curl.start + curl.direction * out * 7;
    const along = curl.along + Math.cos(angle) * radius;
    place(cloud, along, curl.across + Math.sin(angle) * radius, -0.8, 0.5 * (1 - out * 0.6), SWIRL);
  }
}

function addBuildings(cloud: PointCloud): void {
  const build = (along: number, across: number, rest: Omit<Tower, 'x' | 'z'>) =>
    addTower(cloud, { ...toMap(along, across), ...rest });
  const tower = { height: 0.13, radius: 0.013, points: 420 };
  const nexus = { height: 0.17, radius: 0.04, points: 900 };
  for (const [along, across] of [[-0.24, -0.09], [-0.5, 0.09], [-0.78, -0.13], [-0.78, 0.13]] as const) {
    build(0.06 + along, across, { ...tower, color: BLUE_TEAM });
    build(0.06 - along, -across, { ...tower, color: RED_TEAM });
  }
  build(-0.98, 0, { ...nexus, color: BLUE_TEAM });
  build(1.1, 0, { ...nexus, color: RED_TEAM });
}

function addSnowAndDepths(cloud: PointCloud): void {
  const { random } = cloud;
  while (!cloud.isFull) {
    if (random.chance(0.4)) {
      const brightness = 0.3 + 0.5 * random.next();
      cloud.add(random.spread(1.15), random.next() * 0.8, random.spread(1.05), brightness, SNOW, Behavior.snow);
    } else {
      const along = random.spread(1.3);
      const across = random.sign() * (0.3 + random.next() * 0.95);
      const y = -0.85 + 0.06 * Math.sin(along * 9 + across * 7);
      place(cloud, along, across, y, 0.1 + 0.12 * random.next(), DEEP);
    }
  }
}
