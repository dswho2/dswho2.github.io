import { Random } from '../models/random';

/** Around, and how many dots each direction has. */
const DIRECTIONS = 256;
const DOTS = 512;
/** The middle of the explosion in the picture, and how far its debris reaches. In shares of the picture. */
const MIDDLE = { x: 0.5, y: 0.5 };
const REACH = 0.48;

export interface Remnant {
  directions: number;
  dots: number;
  /** Place of each dot, with 1 as the reach of the debris, and how much light its direction has. */
  places: Float32Array;
  colors: Uint8Array;
}

/**
 * What a supernova leaves behind, as dots. Their places and colors come from Hubble's picture of the Crab Nebula
 * (NASA, ESA, J. Hester and A. Loll, Arizona State University). One row for each direction, so that every star of the
 * galaxy can find debris that flew its way.
 */
export function buildRemnant({ picture }: { picture: ImageData }): Remnant {
  const { data, width, height } = picture;
  const random = new Random(23);
  const light = (x: number, y: number) => {
    const at = (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4;
    return Math.max(data[at]!, data[at + 1]!, data[at + 2]!) / 255;
  };
  const rows = Array.from({ length: DIRECTIONS }, () => ({ pixels: [] as number[], sums: [] as number[], sum: 0, reach: 0 }));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const here = light(x, y);
      if (here < 0.06) continue;
      // Threads stand out from what is around them, so they get most of the dots.
      const around = (light(x - 4, y) + light(x + 4, y) + light(x, y - 4) + light(x, y + 4)) / 4;
      const weight = here ** 1.3 * (0.16 + 6 * Math.max(0, here - around));
      const [dx, dy] = [x / width - MIDDLE.x, MIDDLE.y - y / height];
      const angle = Math.atan2(dy, dx) / (Math.PI * 2);
      const row = rows[Math.floor((angle - Math.floor(angle)) * DIRECTIONS) % DIRECTIONS]!;
      row.sum += weight;
      row.pixels.push(y * width + x);
      row.sums.push(row.sum);
      if (here > 0.16) row.reach = Math.max(row.reach, Math.hypot(dx, dy) / REACH);
    }
  }
  const mean = rows.reduce((sum, row) => sum + row.sum, 0) / DIRECTIONS;
  const places = new Float32Array(DIRECTIONS * DOTS * 4);
  const colors = new Uint8Array(DIRECTIONS * DOTS * 4);
  rows.forEach(({ pixels, sums, sum, reach }, direction) => {
    let next = 0;
    for (let i = 0; i < DOTS; i++) {
      const goal = ((i + random.next()) / DOTS) * sum;
      while (next < sums.length - 1 && sums[next]! < goal) next++;
      const pixel = pixels[next]!;
      const [px, py] = [pixel % width, Math.floor(pixel / width)];
      const x = ((px + random.next()) / width - MIDDLE.x) / REACH;
      const y = (MIDDLE.y - (py + random.next()) / height) / REACH;
      // The picture is flat. The debris is a hollow cloud, so what is near the middle lies in front or behind.
      const away = Math.min(1, Math.hypot(x, y) / reach);
      const shell = Math.max(away, 0.55 + 0.45 * random.next());
      const z = Math.sqrt(shell ** 2 - away ** 2) * reach * 0.8 * (random.next() < 0.5 ? -1 : 1);
      const at = (direction * DOTS + i) * 4;
      places.set([x, y, z, Math.min(1.5, sum / mean)], at);
      colors.set([data[pixel * 4]!, data[pixel * 4 + 1]!, data[pixel * 4 + 2]!, 255], at);
    }
  });
  return { directions: DIRECTIONS, dots: DOTS, places, colors };
}
