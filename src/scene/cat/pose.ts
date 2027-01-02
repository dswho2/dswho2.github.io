/**
 * How the cat lies, measured in the pixels of its pictures. They start `MARGIN` pixels to the left of zero, and 820 of
 * them are one radius of the globe.
 */
export type Spot = readonly [x: number, y: number];

export const MARGIN = 100;
/** The height of the globe's top in the pictures, and the column that lies on it. */
const LEDGE = 378;
const MIDDLE = 400;
/** The cat lies a little flatter than the globe, so its face stays straight. */
const CURVE = 1300;
const GLOBE = 820;
/** How far it sinks into the globe. */
const SINK = 10;

/** From the larger photo that the drawing was made on. */
const fromPhoto = ([x, y]: Spot): Spot => [x * 0.57 - 25, y * 0.57 + 53];

export const SHOULDER = fromPhoto([712, 545]);
export const ELBOW = fromPhoto([728, 755]);
export const WRIST = fromPhoto([728, 905]);
/** Where the front leg starts and ends, from top to bottom. */
export const LEG = [fromPhoto([0, 520])[1], fromPhoto([0, 1025])[1]] as const;
/** How far down the leg its two joints begin and end. */
const ELBOW_BEND = [0.3, 0.62] as const;
const WRIST_BEND = [0.66, 0.88] as const;
/** From here on to the right is its head. */
export const HEAD = 485;
export const CHEST = 380;
export const NOSE = ([[911, 521], [914, 574], [967, 574]] as const).map(fromPhoto);

/** Where a point of the pictures is, seen from the middle of the globe. */
export function onGlobe([x, y]: Spot): [x: number, y: number] {
  const angle = (x - MIDDLE) / CURVE;
  const away = CURVE + LEDGE - y;
  return [Math.sin(angle) * away, CURVE - GLOBE + SINK - Math.cos(angle) * away];
}

/** The other way around. */
export function inPicture([x, y]: Spot): [x: number, y: number] {
  const down = y - (CURVE - GLOBE + SINK);
  return [Math.atan2(x, -down) * CURVE + MIDDLE, LEDGE + CURVE - Math.hypot(x, down)];
}

/** A point on the screen, seen from the middle of a globe of this size. */
export const toPose = (x: number, y: number, radius: number): [x: number, y: number] => [(x / radius) * GLOBE, (y / radius) * GLOBE];

const float = (x: number) => x.toFixed(3);
const vec2 = ([x, y]: Spot) => `vec2(${float(x)}, ${float(y)})`;

/** The same numbers for the shader. */
export const POSE_DEFINES = {
  LEDGE: float(LEDGE),
  MIDDLE: float(MIDDLE),
  CURVE: float(CURVE),
  GLOBE: float(GLOBE),
  SINK: float(SINK),
  SHOULDER: vec2(SHOULDER),
  ELBOW: vec2(ELBOW),
  WRIST: vec2(WRIST),
  ELBOW_BEND: vec2(ELBOW_BEND),
  WRIST_BEND: vec2(WRIST_BEND),
  CHEST: float(CHEST),
};
