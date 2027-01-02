export const TAU = Math.PI * 2;

export const clamp = (x: number, min = 0, max = 1): number => Math.min(max, Math.max(min, x));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const smootherstep = (x: number): number => x * x * x * (x * (x * 6 - 15) + 10);

/** 0 before `from`, 1 after `to`, smooth in between. */
export const ramp = (from: number, to: number, x: number): number => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** How far to move toward a target this frame, so that easing looks the same at any frame rate. */
export const damping = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** The same angle, within half a turn of zero. */
export const wrapAngle = (angle: number): number => angle - TAU * Math.round(angle / TAU);

export const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

export const toDegrees = (radians: number): number => (radians * 180) / Math.PI;
