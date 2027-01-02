// A galaxy that falls into a black hole. Every star ends up in a thin disc seen almost from the side, and is then drawn
// where its light would appear after passing the hole. `lens` holds how far from the middle that is, for a distance in
// the disc and an angle to the line of sight. See lens.ts.
uniform sampler2D lens;

// MASS, HOLE_TILT, HOLE_ROLL and the size of the lens come from hole/constants.ts.
const float DISC_START = 6.6;  // in masses
const float DISC_END = 29.;

vec3 turned(vec3 v, vec3 axis, float angle) {
  return v * cos(angle) + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1. - cos(angle));
}

Dot fall(Dot point, Layer layer) {
  vec3 center = layer.transform[3].xyz;
  vec3 p = point.position - center;
  if (layer.collapse < 0.) {
    point.position += p * -layer.collapse * .35;
    point.brightness *= 1. - layer.collapse * 1.5;
    return point;
  }
  float size = length(layer.transform[0].xyz);
  vec3 up = normalize(layer.transform[1].xyz);
  float height = dot(p, up);
  vec3 flatP = p - up * height;
  float r = length(flatP) + 1e-4;
  float u = clamp(layer.collapse * 1.75 - min(r / size, 5.) * .15, 0., 1.);
  u = u * u * (3. - 2. * u);

  // Where the camera looks from, and the disc it will see.
  vec3 toCamera = normalize(cameraPosition - center);
  vec3 right = turned(normalize(cross(vec3(0., 1., 0.), toCamera)), toCamera, HOLE_ROLL);
  vec3 over = cross(toCamera, right);
  vec3 normal = over * cos(HOLE_TILT) + toCamera * sin(HOLE_TILT);
  float settled = smoothstep(.1, .85, layer.collapse);
  vec3 axis = normalize(mix(up, normal, settled));

  // A few stars stay behind the hole, pushed outwards by it.
  if (seed.w > .9) {
    vec3 sky = p - toCamera * dot(p, toCamera);
    float away = length(sky) * 1.5 + .2;
    away = .5 * (away + sqrt(away * away + 2.2 * size));
    point.position = mix(point.position, center + normalize(sky + 1e-4) * away * size, u);
    point.brightness = mix(point.brightness, .22 + .3 * step(.97, seed.w), u);
    return point;
  }

  float spread = pow(fract(seed.z * 7.31 + seed.w * 3.7), 1.5);
  float orbit = mix(DISC_START, DISC_END, spread);
  vec3 sideways = normalize(cross(axis, toCamera));
  vec3 ahead = cross(sideways, axis);
  float angle = atan(dot(flatP, ahead), dot(flatP, sideways));
  angle += u * 6. + seed.x * PI * u + u * time * 9. / pow(orbit, 1.5);
  // The far side is drawn out over the hole, so it gets more of the stars.
  angle -= .62 * cos(angle) * u;
  float radius = mix(r, orbit * MASS * size, u);
  vec3 onDisc = (sideways * cos(angle) + ahead * sin(angle)) * radius + axis * height * (1. - u);

  // Light bends around the hole.
  vec3 toward = normalize(onDisc);
  float cosine = clamp(dot(toward, toCamera), -1., 1.);
  vec3 sky = normalize(toward - toCamera * cosine + 1e-5);
  float gamma = acos(cosine);
  bool isEcho = seed.w > .7;
  bool isRing = seed.w > .84;
  if (isEcho) orbit = mix(DISC_START, 11., spread);
  if (isEcho) {
    // The same disc once more, by light that went around the other side.
    gamma = 2. * PI - gamma;
    sky = -sky;
  }
  float reach = texture2D(lens, vec2((orbit - LENS_NEAREST) / LENS_RANGE, gamma / (2. * PI))).r * MASS * size;
  if (isRing) reach = (5.2 + .09 * seed.y * seed.y) * MASS * size;
  vec3 place = mix(onDisc, sky * reach, smoothstep(.35, 1., u));

  // Streaks, drawn out along the orbits.
  float streak = noise(vec2(orbit * 5.5, angle * .8 + 3.)) * .65 + noise(vec2(orbit * 17., angle * 1.7)) * .55;
  float glow = mix(1.15, .2, pow(spread, .55)) * (.25 + 1.1 * streak * streak + .2 * streak);
  glow *= smoothstep(1., .8, spread);
  // The far half is spread over the long arc above the hole, the near half is packed into a thin band.
  glow *= mix(.55, 1.5, smoothstep(1.2, 2., gamma));
  if (isEcho) glow = .75 + .6 * streak;
  if (isRing) glow = .6;
  // Only a shimmer over the disc itself, which is drawn by HoleDots.
  glow *= isEcho ? .0 : .05;
  // The side that comes towards us is a little brighter.
  glow *= 1. - .22 * cos(angle);
  // Nothing is left of them once those dots are there.
  glow = mix(glow, -.06, smoothstep(.75, 1., layer.collapse));
  vec3 heat = mix(vec3(1., .62, .22), vec3(1., .4, .08), smoothstep(.04, .55, spread));
  heat = mix(heat, vec3(.7, .1, .03), smoothstep(.5, 1., spread));
  if (isEcho) heat = vec3(1., .5, .14);
  return Dot(center + place, mix(point.brightness, glow, u) + u * (1. - u) * 1.4, mix(point.color, heat, u), 1.);
}
