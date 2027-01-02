/** The black hole, in units of the galaxy it replaces. */
const MASS = 0.094;
/** How far the camera is above its disc, and how far the whole picture leans. Radians. */
export const TILT = 0.08;
const ROLL = 0.175;
/** Half the width of its shadow. */
export const SHADOW = 5.2 * MASS;
/** The distances from the hole that the table in lens.ts covers, in masses. */
export const LENS = { nearest: 5, farthest: 33 };

/** Seconds from the supernova until the new galaxy has come to rest. */
export const NOVA = 5;
/** How far the gas of the supernova flies. */
const BLAST_REACH = 2.35;

/** The same numbers for the shaders. */
export const HOLE_DEFINES = {
  MASS: MASS.toFixed(4),
  NOVA: NOVA.toFixed(2),
  BLAST_REACH: BLAST_REACH.toFixed(2),
  HOLE_TILT: TILT.toFixed(4),
  HOLE_ROLL: ROLL.toFixed(4),
  LENS_NEAREST: LENS.nearest.toFixed(1),
  LENS_RANGE: (LENS.farthest - LENS.nearest).toFixed(1),
};
