const int SIGHT_STEPS = 14;

// 1 where a wave stands between a spot on the boat and the camera.
float hiddenByWaves(vec3 spot, vec3 toCamera, float distance) {
  float reach = min(distance - 1.2, 10.), hidden = 0.;
  for (int i = 1; i <= SIGHT_STEPS; i++) {
    vec3 p = spot + toCamera * (.35 + reach * float(i) / float(SIGHT_STEPS));
    hidden = max(hidden, smoothstep(-.02, .1, swell(p.x, p.z, time) - p.y));
  }
  return hidden;
}

// The key light comes from the upper left, and the sea throws some red light back from below.
vec3 lightOn(vec3 normal, float height, float hover) {
  float key = max(0., dot(normal, normalize(vec3(-.5, .42, .75))));
  float bounce = max(0., -normal.y * .6 + .35) * smoothstep(.75, -.05, height);
  vec3 cream = vec3(1., .91, .82), ember = vec3(1., .3, .2);
  return cream * (.34 + .74 * key + hover * .16) + ember * bounce * .5;
}
