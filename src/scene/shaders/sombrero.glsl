// How stars move inside the Sombrero Galaxy, next to its outer ring, which turns with the whole model.
// Measured: the ring goes at about 380 km/s, the disc inside it at 230 to 280. That's slower, but on far smaller circles,
// so the inside gets around several times while the ring does once (arXiv 1107.1238, 2308.06750).
// Positive angles are counterclockwise, seen from above.

// Radians per second on a circle of this size.
float orbitSpeed(float radius) {
  return DRIFT_SPEED * min(7., pow(radius / DUST_RADIUS, -.75));
}

vec3 turned(vec3 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}

// The disc inside the ring turns the same way as the ring. Each star follows its orbit for a while and then starts over
// unseen. Otherwise the brighter patches would be wound up into threads.
Dot inDisc(Dot point) {
  const float LIFE = 18.;
  float phase = fract(time / LIFE + seed.w * 7.3);
  float ahead = orbitSpeed(length(point.position.xz)) - DRIFT_SPEED;
  point.position = turned(point.position, -(phase - .5) * LIFE * ahead);
  point.brightness = mix(-.06, point.brightness * 1.15, smoothstep(0., .12, phase) * smoothstep(1., .88, phase));
  return point;
}

// The round middle hardly turns as a whole: about 100 km/s, while its stars swarm at more than 200 on orbits tilted every
// way. Two out of three go along with the disc.
Dot inBulge(Dot point) {
  vec3 p = point.position;
  float radius = length(p) + 1e-4;
  vec3 here = p / radius;
  vec3 flatAxis = normalize(vec3(0., 1., 0.) - here * here.y + 1e-4);
  // As much tilt as keeps the bulge as thick as it is.
  float lean = .81 * (fract(seed.w * 53.1) * 2. - 1.);
  vec3 axis = flatAxis * sqrt(1. - lean * lean) + cross(here, flatAxis) * lean;
  float speed = orbitSpeed(radius) * (fract(seed.w * 17.9) < .66 ? -1. : 1.) + DRIFT_SPEED;
  float angle = time * speed;
  point.position = radius * (here * cos(angle) + cross(axis, here) * sin(angle));
  return point;
}

// The dust lane only lines up from one side, so it stays where it is while the stars pass behind it.
float behindDust(vec3 p, float spin) {
  p = turned(p, spin);
  float across = abs(p.x) / DUST_RADIUS;
  if (across >= 1. || p.y * sin(DUST_TILT) + p.z * cos(DUST_TILT) > 2.6 || seed.w < .05) return 0.;
  float above = p.y * cos(DUST_TILT) - p.z * sin(DUST_TILT) + sqrt(1. - across * across) * DUST_RADIUS * sin(DUST_TILT);
  return smoothstep(-.045, -.025, above) * smoothstep(.16, .14, above);
}
