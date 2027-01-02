/** How fast galaxies turn by themselves, clockwise. Radians per second. */
export const DRIFT_SPEED = 0.045;

/** The dust around the Sombrero. It hides what lies behind the near side of the rim, seen at this tilt. */
export const DUST = { radius: 3.42, tilt: 0.4 };

/** The same numbers for the shader. */
export const GALAXY_DEFINES = {
  DRIFT_SPEED: DRIFT_SPEED.toFixed(4),
  DUST_RADIUS: DUST.radius.toFixed(3),
  DUST_TILT: DUST.tilt.toFixed(3),
};
