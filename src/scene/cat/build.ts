import { clamp, lerp } from '../../lib/math';
import { Random } from '../models/random';
import { LEG, MARGIN, NOSE, type Spot } from './pose';
import { LENGTH } from './tail';

export type CatPictures = Record<'body' | 'leg' | 'paw' | 'head' | 'face', ImageData>;

/** Four numbers each for every dot. cat.vert.glsl says what they are. */
export interface Dots {
  place: Float32Array;
  look: Float32Array;
}

export interface CatParts {
  /** Dark dots behind the bright ones, which keep the globe from shining through. */
  backs: Record<'body' | 'leg' | 'tail' | 'paw' | 'head', Dots>;
  dots: Record<'body' | 'leg' | 'tail' | 'paw' | 'head' | 'face' | 'nose', Dots>;
  mask: Mask;
}

/** Where the cat is, without its tail, for the pointer. */
export interface Mask {
  cells: Uint8Array;
  columns: number;
  /** Pixels of the pictures per cell, both ways. */
  size: number;
}

const GAP = 2.7;
const BACK = { gap: 4.5, stray: 0, size: 17 };
const MASK_CELL = 4;
/** Half the width of the strip in which the dots of the tail are strewn. */
const TAIL_STRIP = 25;
/** How round the corners of the nose are, from 0 to 1. Rounding takes some away, which growing gives back. */
const NOSE_ROUNDING = 0.42;
const NOSE_GROWTH = 1.1;
/** Dots per pixel. */
const NOSE_DENSITY = 1.36;

interface Strewing {
  /** Between two dots, on average. */
  gap: number;
  /** How far dots come loose along the edge. */
  stray: number;
  size: number;
}

/** In the pictures gray is light, and alpha is what is cat. */
export function buildCat({ body, leg, paw, head, face }: CatPictures): CatParts {
  const random = new Random(7);
  const fur = { gap: GAP, stray: 22, size: 1 };
  return {
    backs: {
      body: strew(body, BACK, random),
      leg: strew(leg, BACK, random, LEG),
      tail: strewTail(BACK, random),
      paw: strew(paw, BACK, random),
      head: strew(head, BACK, random),
    },
    dots: {
      body: strew(body, fur, random),
      leg: strew(leg, fur, random, LEG),
      tail: strewTail({ ...fur, gap: GAP * 0.93 }, random),
      paw: strew(paw, fur, random),
      head: strew(head, fur, random),
      face: strew(face, { gap: 1.35, stray: 0.7, size: 0.66 }, random),
      nose: strewNose(random),
    },
    mask: createMask([body, leg, paw, head]),
  };
}

/** Two steps that never line up, which fills a square without clumps. A nudge hides the rows. */
const nextSpot = (i: number, nudgeX: number, nudgeY: number) =>
  [(i * 0.7548776662 + nudgeX + 1) % 1, (i * 0.5698402911 + nudgeY + 1) % 1] as const;

function strew(
  { data, width, height }: ImageData,
  { gap, stray, size }: Strewing,
  { next }: Random,
  leg: readonly [top: number, bottom: number] | null = null,
): Dots {
  const place: number[] = [];
  const look: number[] = [];
  const count = Math.floor((width * height) / gap / gap);
  for (let i = 1; i < count; i++) {
    const [u, v] = nextSpot(i, ((next() - 0.5) * gap * 1.8) / width, ((next() - 0.5) * gap * 1.8) / height);
    const k = (Math.floor(v * height) * width + Math.floor(u * width)) * 4;
    const alpha = data[k + 3]! / 255;
    if (alpha < 0.04) continue;
    const x = u * width - MARGIN;
    const y = v * height;
    // Near the edge, dots come loose.
    const far = stray * next() ** 3 * (alpha < 0.97 ? 1 : stray > 10 ? 0.55 : 0.2);
    const angle = next() * Math.PI * 2;
    place.push(x + Math.cos(angle) * far, y + Math.sin(angle) * far, leg ? clamp((y - leg[0]) / (leg[1] - leg[0])) : 0, size);
    look.push(data[k]! / 255, alpha * alpha * (1 - 0.6 * Math.min(1, far / (stray + 1))), next(), next());
  }
  return { place: new Float32Array(place), look: new Float32Array(look) };
}

/** Dots along a straight tail and across it. The shader bends it. */
function strewTail({ gap, stray, size }: Strewing, { next }: Random): Dots {
  const count = Math.floor((LENGTH * TAIL_STRIP * 2) / gap / gap);
  const place = new Float32Array(count * 4);
  const look = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [along, across] = nextSpot(i + 1, ((next() - 0.5) * gap * 1.8) / LENGTH, ((next() - 0.5) * gap * 0.9) / TAIL_STRIP);
    const far = stray * 0.55 * next() ** 3;
    const angle = next() * Math.PI * 2;
    place.set([along, across * 2 - 1, Math.cos(angle) * far, Math.sin(angle) * far], i * 4);
    look.set([(next() + next() - 1) * 0.16, size, next(), next()], i * 4);
  }
  return { place, look };
}

/** A triangle with round corners: a smaller one, and everything around it up to a distance. */
function strewNose({ next }: Random): Dots {
  const sides = NOSE.map((_, i) => distance(NOSE[(i + 1) % 3]!, NOSE[(i + 2) % 3]!));
  const around = sides.reduce((sum, side) => sum + side);
  const [a, b, c] = NOSE as [Spot, Spot, Spot];
  const radius = (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / around) * NOSE_GROWTH;
  const rounding = radius * NOSE_ROUNDING;
  // Shrunk toward the middle of the circle that fits inside, so that every side moves in equally.
  const middle = [0, 1].map((k) => NOSE.reduce((sum, corner, i) => sum + corner[k]! * sides[i]!, 0) / around);
  const core = NOSE.map(([x, y]): Spot => {
    const scale = NOSE_GROWTH * (1 - NOSE_ROUNDING);
    return [lerp(middle[0]!, x, scale), lerp(middle[1]!, y, scale)];
  });

  const [left, right, top, bottom] = [0, 1].flatMap((k) => {
    const values = core.map((corner) => corner[k]!);
    return [Math.min(...values) - rounding, Math.max(...values) + rounding];
  }) as [number, number, number, number];
  const place: number[] = [];
  const look: number[] = [];
  for (let i = Math.floor((right - left) * (bottom - top) * NOSE_DENSITY); i > 0; i--) {
    const spot: Spot = [lerp(left, right, next()), lerp(top, bottom, next())];
    if (distanceToTriangle(spot, core) > rounding) continue;
    place.push(...spot, 0, 0.62);
    look.push(0.05 + 0.4 * next(), 0.8, next(), 0.55 + 0.45 * next());
  }
  return { place: new Float32Array(place), look: new Float32Array(look) };
}

const distance = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** 0 inside. */
function distanceToTriangle([x, y]: Spot, corners: readonly Spot[]): number {
  let nearest = Infinity;
  let side = 0;
  corners.forEach(([fromX, fromY], i) => {
    const [toX, toY] = corners[(i + 1) % 3]!;
    const [edgeX, edgeY] = [toX - fromX, toY - fromY];
    const along = clamp(((x - fromX) * edgeX + (y - fromY) * edgeY) / (edgeX * edgeX + edgeY * edgeY));
    nearest = Math.min(nearest, Math.hypot(x - fromX - edgeX * along, y - fromY - edgeY * along));
    side += Math.sign(edgeX * (y - fromY) - edgeY * (x - fromX));
  });
  return Math.abs(side) === 3 ? 0 : nearest;
}

function createMask(pictures: readonly ImageData[]): Mask {
  const { width, height } = pictures[0]!;
  const columns = Math.ceil(width / MASK_CELL);
  const cells = new Uint8Array(columns * Math.ceil(height / MASK_CELL));
  for (const { data } of pictures) {
    for (let y = 0; y < height; y += MASK_CELL) {
      for (let x = 0; x < width; x += MASK_CELL) {
        if (data[(y * width + x) * 4 + 3]! > 90) cells[(y / MASK_CELL) * columns + x / MASK_CELL] = 1;
      }
    }
  }
  return { cells, columns, size: MASK_CELL };
}
