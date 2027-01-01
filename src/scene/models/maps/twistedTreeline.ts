import { decodeRuns } from '../../data/codec';
import { hex, mix } from '../color';
import { Behavior, PointCloud, type PointModel } from '../PointCloud';
import { addTower, BLUE_TEAM, Cell, foliage, landmarkPoints, RED_TEAM, packMap } from './parts';

const COLUMNS = 300;
const ROWS = 140;
const SIZE = 5.1;
/** Rows are stored from the near edge of the map back, in cells of the same width. */
const NEAR_EDGE = 0.467;
const DEPTH = 0.933;

const LANE_LEFT = hex('#8fc8ff');
const LANE_RIGHT = hex('#c3a8ff');
const JUNGLE_LEFT = hex('#3f6be0');
const JUNGLE_RIGHT = hex('#7a4fd0');
const STONE = hex('#a9a4b8');
const BARK = hex('#6f7a52');
const MOSS = hex('#c9dc96');
const GHOST = hex('#63f0bf');
const VENOM = hex('#b45cff');

export function buildTwistedTreeline(count: number, file: Uint8Array): PointModel {
  const cloud = new PointCloud(count, 32);
  addLandmarks(cloud);
  addGround(cloud, decodeRuns(file, COLUMNS * ROWS));
  return packMap(cloud, SIZE);
}

/** Landmarks were read off a 600 pixel wide picture of the map. */
const toMap = (x: number, y: number) => ({ x: x / 300 - 1, z: (y - 324) / 300 });

function addLandmarks(cloud: PointCloud): void {
  const { random } = cloud;
  const tower = { height: 0.09, radius: 0.011, points: 240 };
  const nexus = { height: 0.12, radius: 0.035, points: 700 };
  const altar = { height: 0.05, radius: 0.02, points: 420, color: GHOST };
  for (const [x, y] of [[85, 245], [115, 278], [115, 367], [85, 400]] as const) {
    addTower(cloud, { ...toMap(x, y), ...tower, color: BLUE_TEAM });
    addTower(cloud, { ...toMap(600 - x, y), ...tower, color: RED_TEAM });
  }
  addTower(cloud, { ...toMap(40, 322), ...nexus, color: BLUE_TEAM });
  addTower(cloud, { ...toMap(560, 322), ...nexus, color: RED_TEAM });
  addTower(cloud, { ...toMap(118, 322), ...altar });
  addTower(cloud, { ...toMap(482, 322), ...altar });

  const lair = toMap(300, 214);
  for (let i = landmarkPoints(cloud, 1100); i > 0; i--) {
    const height = Math.abs(random.gaussian()) * 0.035;
    cloud.add(lair.x + random.gaussian() * 0.03, height, lair.z + random.gaussian() * 0.018, 0.9, VENOM);
  }
  for (let i = landmarkPoints(cloud, 5200); i > 0; i--) {
    const x = random.gaussian() * 0.62;
    const z = random.gaussian() * 0.3;
    cloud.add(x, 0.1 + random.next() * 0.14, z, 0.16 * random.next(), GHOST, Behavior.mist);
  }
}

function addGround(cloud: PointCloud, cells: Uint8Array): void {
  const { random } = cloud;
  const cellAt = (column: number, row: number): number =>
    column < 0 || row < 0 || column >= COLUMNS || row >= ROWS ? Cell.outside : cells[row * COLUMNS + column]!;
  const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

  while (!cloud.isFull) {
    const x = random.next();
    const y = random.next();
    const column = (x * COLUMNS) | 0;
    const row = (y * ROWS) | 0;
    const traced = cellAt(column, row);
    // Base stone only belongs at the two ends. In the middle it is a misread wall.
    const cell = traced === Cell.base && x > 0.2 && x < 0.8 ? Cell.wall : traced;
    if (cell === Cell.outside) continue;
    const onEdge = neighbors.some(([dx, dy]) => {
      const other = cellAt(column + dx, row + dy);
      return other !== cell && (other === Cell.wall || other === Cell.outside || cell === Cell.wall);
    });

    let density: number;
    let brightness: number;
    let color;
    let height = 0;
    if (cell === Cell.wall) {
      const tuft = foliage(x * 1.3, y * 0.7);
      density = onEdge ? 1 : 0.62;
      height = 0.045 + tuft * 0.02;
      if (onEdge && random.chance(0.5)) height *= random.next();
      brightness = 0.3 + 0.4 * tuft + (onEdge ? 0.3 : 0);
      color = mix(BARK, MOSS, tuft * 0.6 + (onEdge ? 0.35 : 0));
    } else if (cell === Cell.lane) {
      density = 0.8;
      brightness = 0.5;
      color = mix(LANE_LEFT, LANE_RIGHT, x);
    } else if (cell === Cell.jungle) {
      density = 0.5;
      brightness = 0.5;
      color = mix(JUNGLE_LEFT, JUNGLE_RIGHT, x);
    } else {
      // Rings of paving around each nexus.
      const fromNexus = Math.hypot(x < 0.5 ? x - 0.07 : x - 0.93, (y - 0.5) * 0.47);
      density = 0.62;
      brightness = Math.sin(fromNexus * 190) > 0.2 ? 0.6 : 0.3;
      color = mix(STONE, x < 0.5 ? BLUE_TEAM : RED_TEAM, 0.35);
    }
    if (!random.chance(density)) continue;
    const behavior = cell === Cell.jungle ? Behavior.water : Behavior.still;
    cloud.add(x * 2 - 1, height, NEAR_EDGE - y * DEPTH, brightness * (0.75 + 0.4 * random.next()), color, behavior);
  }
}
