// A rock face where height is time. Every point belongs to a fixed spot in the rock: as the wall scrolls, points that
// leave at one end come back at the other, so nothing slides along the surface.
uniform float canyonYear;   // the date at the middle of the screen
uniform float canyonReach;  // years from the middle of the wall to its edge
uniform vec2 canyonSpan;    // first and last year
uniform vec3 canyonStrata[STRATA]; // start, end and how much the layer stands out

// x: inside a job. y: how active that job is.
vec2 stratumAt(float year) {
  vec2 found = vec2(0.);
  for (int i = 0; i < STRATA; i++) {
    float inside = step(canyonStrata[i].x, year) * step(year, canyonStrata[i].y);
    found = max(found, vec2(inside, inside * canyonStrata[i].z));
  }
  return found;
}

Dot canyon() {
  float x = mix(-1.1, 6.6, seed.x * .5 + .5);
  float year = canyonYear - canyonReach + mod(seed.y * canyonReach - canyonYear, 2. * canyonReach);
  float edge = smoothstep(0., .06, 1. - abs(year - canyonYear) / canyonReach);
  float leftEdge = smoothstep(-1.1, .3, x);
  float above = step(canyonSpan.y, year);
  float rock = min(year, canyonSpan.y);
  float height = rock * UNITS_PER_YEAR;

  // Strata are not quite level.
  float wave = .05 * sin(x * .9 + 1.) + .035 * sin(x * 2.3) + .02 * sin(x * 5.1);
  float bed = rock + wave * smoothstep(-1., 1.5, x);
  vec2 stratum = stratumAt(bed);
  float band = noise(vec2(bed * 26., x * .25));
  float grain = noise(vec2(bed * 90., x * .8));
  float gully = noise(vec2(x * 1.5, bed * 1.1)) * .9 + noise(vec2(x * 4., bed * 3.)) * .3;
  float depth = stratum.x * .45 + stratum.y * .5 + band * .28 - gully * .9;

  vec3 color = mix(vec3(.72, .2, .13), vec3(1., .5, .22), band);
  color = mix(color, vec3(1., .78, .5), stratum.x * (.35 + .4 * grain));
  color = mix(color, vec3(1., .86, .6), stratum.y * .35);
  color *= mix(1., .45 + .75 * band, stratum.y);
  float brightness = (.22 + .95 * band * grain + .3 * gully) * (.5 + .4 * stratum.x + .75 * stratum.y);

  // Points above the last year become the plateau on top, with scrub growing on it.
  if (above > .5) {
    depth -= seed.w * seed.w * 7.;
    height += .1 * noise(vec2(x * 2., depth * 2.)) + (seed.z > .93 ? .12 * seed.w : 0.);
    color = mix(vec3(.45, .55, .25), vec3(.95, .85, .5), seed.z);
    brightness = .5 * (1. - seed.w * .7);
  }
  return Dot(vec3(x, height - canyonYear * UNITS_PER_YEAR, depth), brightness * leftEdge * edge, color, 1.);
}
