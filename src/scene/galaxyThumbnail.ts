import { GALAXIES, type GalaxyId } from './models/galaxies';
import { buildGalaxy } from './models/galaxies/build';
import { POSITION_RANGE } from './models/PointCloud';

const STARS = 6000;
const MAX_RADIUS = 4.3;
const SCALE = { x: 13, y: 9 }; // squashed a little, to fit a wide button

/** Draws a galaxy from the same recipe as the real thing, with far fewer stars. */
export function drawGalaxyThumbnail(canvas: HTMLCanvasElement, id: GalaxyId): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { positions, colors } = buildGalaxy(id, STARS);
  const { tilt, roll } = GALAXIES[id];
  const unit = POSITION_RANGE / 32767;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = 'lighter';
  for (let i = 0; i < positions.length; i += 4) {
    const x = positions[i]! * unit;
    const y = positions[i + 1]! * unit;
    const z = positions[i + 2]! * unit;
    if (Math.hypot(x, z) > MAX_RADIUS) continue;
    const up = y * Math.cos(tilt) - z * Math.sin(tilt);
    const left = canvas.width / 2 + (x * Math.cos(roll) - up * Math.sin(roll)) * SCALE.x;
    const top = canvas.height / 2 - (x * Math.sin(roll) + up * Math.cos(roll)) * SCALE.y;
    const opacity = Math.min(1, positions[i + 3]! * unit * 0.75);
    context.fillStyle = `rgba(${colors[i]}, ${colors[i + 1]}, ${colors[i + 2]}, ${opacity})`;
    context.fillRect(left, top, 1.3, 1.3);
  }
}
