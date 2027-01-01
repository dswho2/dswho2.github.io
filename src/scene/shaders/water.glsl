// The surface of the sea. The boat rides on it, so `sea/water.ts` has the same three formulas. A test compares them.
uniform vec3 seaPointer; // x, z and strength
uniform vec4 rings[MAX_RINGS]; // x, z, start time and height
uniform int ringCount;

float swell(float x, float z, float t) {
  return sin(x * .42 + t * .55 + sin(z * .3 + t * .2) * 1.3) * .75 + sin(z * .75 - t * .5 + x * .25) * .38;
}

// The faint ring the pointer leaves where it touches the water.
float pointerRipple(float away, float t) {
  return .2 * cos(away * 2.4 - t * 2.6) * exp(-away * away * .2);
}

// A wave that travels outwards from a splash.
float ring(float away, float age) {
  float front = away - 2.3 * age;
  return exp(-front * front * 1.5) * cos(front * 4.2) * exp(-age * .75) / (1. + away * .3);
}

float undisturbed(vec2 place) {
  return swell(place.x, place.y, time) + seaPointer.z * pointerRipple(distance(place, seaPointer.xy), time);
}

float splashes(vec2 place) {
  float height = 0.;
  for (int i = 0; i < MAX_RINGS; i++) {
    if (i >= ringCount) break;
    height += rings[i].w * ring(distance(place, rings[i].xy), time - rings[i].z);
  }
  return height;
}
