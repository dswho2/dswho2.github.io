import { decodeRuns } from '../../data/codec';
import { hex, mix, type Rgb } from '../color';
import { Behavior, PointCloud, type PointModel } from '../PointCloud';
import { addTower, BLUE_TEAM, Cell, foliage, landmarkPoints, RED_TEAM, packMap } from './parts';

const GRID = 320;
const SIZE = 4.5;
/** Width of the map in game units, which is what landmark positions are written in. */
const GAME_WIDTH = 14820;
const WALL_HEIGHT = 0.06;
const WALL_REACH = 6; // cells from open ground at which a wall is at full height

const TREE = hex('#3fa667');
const TREETOP = hex('#a9e08a');
const SAND = hex('#d8bd84');
const WATER = hex('#38c4d8');
const PATH = hex('#a3a866');

type Spot = readonly [x: number, y: number];
const BLUE_TOWERS: Spot[] = [
  [981, 10441], [1512, 6699], [1169, 4287], [5846, 6396], [5048, 4812], [3651, 3696],
  [10504, 1029], [6919, 1483], [4281, 1253], [1748, 2270], [2177, 1807],
];
const RED_TOWERS: Spot[] = [
  [4318, 13875], [7943, 13411], [10481, 13650], [8955, 8510], [9767, 10113], [11134, 11207],
  [13866, 4505], [13327, 8226], [13624, 10572], [12611, 13084], [13052, 12612],
];
const NEXUSES: { spot: Spot; color: Rgb }[] = [
  { spot: [1551, 1659], color: BLUE_TEAM },
  { spot: [13142, 12964], color: RED_TEAM },
];
const EPIC_CAMP = { radius: 0.04, points: 1310 };
const BUFF_CAMP = { radius: 0.018, points: 470 };
const CAMPS: { spot: Spot; color: Rgb; radius: number; points: number }[] = [
  { spot: [4950, 10400], color: hex('#b06cff'), ...EPIC_CAMP },
  { spot: [9900, 4350], color: hex('#ff9a4a'), ...EPIC_CAMP },
  { spot: [3800, 7900], color: BLUE_TEAM, ...BUFF_CAMP },
  { spot: [7800, 4000], color: RED_TEAM, ...BUFF_CAMP },
  { spot: [GAME_WIDTH - 3800, GAME_WIDTH - 7900], color: BLUE_TEAM, ...BUFF_CAMP },
  { spot: [GAME_WIDTH - 7800, GAME_WIDTH - 4000], color: RED_TEAM, ...BUFF_CAMP },
];

const toMap = ([x, y]: Spot) => ({ x: (x / GAME_WIDTH) * 2 - 1, z: 1 - (y / GAME_WIDTH) * 2 });

export function buildSummonersRift(count: number, file: Uint8Array): PointModel {
  const cloud = new PointCloud(count, 31);
  const cells = decodeRuns(file, GRID * GRID);
  addLandmarks(cloud);
  addGround(cloud, cells, wallHeights(cells));
  return packMap(cloud, SIZE);
}

function addLandmarks(cloud: PointCloud): void {
  const { random } = cloud;
  const tower = { height: 0.13, radius: 0.014, points: 530 };
  for (const spot of BLUE_TOWERS) addTower(cloud, { ...toMap(spot), ...tower, color: BLUE_TEAM });
  for (const spot of RED_TOWERS) addTower(cloud, { ...toMap(spot), ...tower, color: RED_TEAM });

  for (const { spot, color } of NEXUSES) {
    const { x, z } = toMap(spot);
    // A floating crystal, and a ring on the ground around it.
    for (let i = landmarkPoints(cloud, 1310); i > 0; i--) {
      const level = random.spread(1);
      const width = (1 - Math.abs(level)) * 0.045;
      const angle = random.angle();
      cloud.add(x + Math.cos(angle) * width, 0.13 + level * 0.12, z + Math.sin(angle) * width, 0.55, color);
    }
    for (let i = landmarkPoints(cloud, 1060); i > 0; i--) {
      const angle = random.angle();
      const radius = 0.1 + random.gaussian() * 0.004;
      cloud.add(x + Math.cos(angle) * radius, 0.01, z + Math.sin(angle) * radius, 0.5, color);
    }
  }
  for (const { spot, color, radius, points } of CAMPS) {
    const { x, z } = toMap(spot);
    for (let i = landmarkPoints(cloud, points); i > 0; i--) {
      const height = Math.abs(random.gaussian()) * radius * 1.2;
      cloud.add(x + random.gaussian() * radius, height, z + random.gaussian() * radius, 0.9, color);
    }
  }
}

/** Walls are lowest where they meet open ground and rise toward their middle. */
function wallHeights(cells: Uint8Array): Float32Array {
  const heights = new Float32Array(cells.length);
  for (let row = 0; row < GRID; row++) {
    for (let column = 0; column < GRID; column++) {
      if (cells[row * GRID + column] !== Cell.wall) continue;
      let nearest = WALL_REACH + 1;
      for (let dy = -WALL_REACH; dy <= WALL_REACH; dy++) {
        for (let dx = -WALL_REACH; dx <= WALL_REACH; dx++) {
          const x = column + dx;
          const y = row + dy;
          if (x < 0 || y < 0 || x >= GRID || y >= GRID || cells[y * GRID + x] === Cell.wall) continue;
          nearest = Math.min(nearest, Math.hypot(dx, dy));
        }
      }
      heights[row * GRID + column] = Math.min(1, 0.45 + nearest * 0.11) * WALL_HEIGHT;
    }
  }
  return heights;
}

/** Share of spots that keep their point, brightness and color for each kind of open ground. */
function groundStyle(cell: number, x: number, y: number) {
  switch (cell) {
    case Cell.lane:
      return { density: 0.85, brightness: 0.5, color: SAND };
    case Cell.river:
      return { density: 0.95, brightness: 0.5, color: WATER };
    case Cell.jungle:
      return { density: 0.5, brightness: 0.42, color: PATH };
    default:
      return { density: 0.62, brightness: 0.5, color: mix(x + y < 1 ? BLUE_TEAM : RED_TEAM, SAND, 0.25) };
  }
}

function addGround(cloud: PointCloud, cells: Uint8Array, heights: Float32Array): void {
  const { random } = cloud;
  const isWall = (column: number, row: number) => cells[row * GRID + column] === Cell.wall;
  while (!cloud.isFull) {
    const x = random.next();
    const y = random.next();
    const column = (x * GRID) | 0;
    const row = (y * GRID) | 0;
    const index = row * GRID + column;
    const wall = isWall(column, row);

    // The two corners without a base are rounded off.
    const corner = Math.hypot(Math.max(0, Math.abs(x - 0.5) - 0.36), Math.max(0, Math.abs(y - 0.5) - 0.36));
    if (wall && corner > 0.12 && Math.abs(x - y) > 0.55) continue;

    const inside = row > 0 && column > 0 && row < GRID - 1 && column < GRID - 1;
    const onEdge =
      inside &&
      (isWall(column + 1, row) !== wall ||
        isWall(column - 1, row) !== wall ||
        isWall(column, row + 1) !== wall ||
        isWall(column, row - 1) !== wall);

    let height = heights[index]!;
    let style;
    if (wall) {
      const tuft = foliage(x, y);
      const rim = onEdge ? 0.3 : 0;
      height += tuft * 0.022;
      if (onEdge && random.chance(0.5)) height *= random.next();
      style = {
        density: onEdge ? 1 : 0.5,
        brightness: 0.32 + 0.45 * tuft + rim,
        color: mix(TREE, TREETOP, tuft * 0.6 + rim),
      };
    } else {
      style = groundStyle(cells[index]!, x, y);
    }
    if (!random.chance(style.density)) continue;
    const brightness = style.brightness * (0.75 + 0.4 * random.next());
    const behavior = cells[index] === Cell.river ? Behavior.water : Behavior.still;
    cloud.add(x * 2 - 1, height, 1 - y * 2, brightness, style.color, behavior);
  }
}
