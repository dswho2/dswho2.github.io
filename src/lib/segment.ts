export interface Spot {
  x: number;
  y: number;
}

/** How long a straight line between two spots is, and how far it turns from hanging straight down, in radians. */
export function segment(from: Spot, to: Spot): { length: number; lean: number } {
  const [x, y] = [to.x - from.x, to.y - from.y];
  return { length: Math.hypot(x, y), lean: Math.atan2(-x, y) };
}
