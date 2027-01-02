// What becomes of a galaxy whose middle gives in. Every star falls inwards on its own path and ends up in one burning
// point, which becomes a black hole. Later the point goes off as a supernova, which throws the stars out into a new galaxy.
// The times come from hole/story.ts.
uniform sampler2D debris, debrisColor;
// MASS, NOVA and BLAST_REACH come from hole/constants.ts.

// A smooth step that starts and ends at rest.
float eased(float x) {
  x = clamp(x, 0., 1.);
  return x * x * x * (x * (x * 6. - 15.) + 10.);
}

vec3 onBall(float a, float b) {
  float z = a * 2. - 1.;
  return vec3(sqrt(max(0., 1. - z * z)) * vec2(cos(b * 2. * PI), sin(b * 2. * PI)), z);
}

// The share of dots that are stars right away.
const float GAS = .72;
// As the galaxies turn by themselves. Throwing one the other way does not change that.
const float CLOCKWISE = -1.;
const vec3 WARM = vec3(1., .74, .46), HOT = vec3(.74, .87, 1.);

Dot collapsing(Dot point, Layer layer, vec3 center, vec3 p, float size, vec3 up) {
  float height = dot(p, up);
  vec3 flatP = p - up * height;
  float r = length(flatP) / size + 1e-4;
  // The middle goes first and the edge last, as in a cloud that gives in under its own weight.
  float arrival = .3 + .7 * pow(min(1., r / 3.1), .8) - .07 * seed.z * min(1., r);
  float fallen = min(1., layer.infall / arrival);
  // A fall from rest: slow at first, and ever faster.
  float left = pow(1. - fallen * fallen, .667);
  // What turns keeps turning, and faster the closer it gets. So it arrives on a spiral. It has to outrun the arms: on
  // their way in, they look as if they turned the other way.
  float angle = CLOCKWISE * (3.4 * log(1.04 / (left + .04)) + 5.5 * pow(layer.infall, 1.6));
  float c = cos(angle), s = sin(angle);
  vec3 side = cross(up, flatP);
  flatP = (flatP * c + side * s) * left;

  // In the middle it piles up in a small ball, that burns and is pressed into a point.
  float core = mix(.12 + .26 * layer.infall, .02, layer.press);
  float whirl = time * 2.4 * CLOCKWISE + seed.w * 6.3;
  vec3 ball = onBall(fract(seed.z * 7.31 + seed.w * 3.7), fract(seed.x * 9.7 + whirl * .16)) * core * size * .36 * sqrt(-2. * log(fract(seed.z * 91.7) * .995 + .005));
  float arrived = smoothstep(.16, 0., left);
  point.position = center + flatP + up * height * left + ball * arrived;

  float squeezed = 1. - left;
  point.color = mix(point.color, WARM, smoothstep(.45, .85, squeezed) * .8);
  point.color = mix(point.color, mix(WARM, HOT, .25 + .75 * max(layer.press, seed.z * layer.infall)), smoothstep(.86, 1., squeezed));
  point.brightness += .5 * smoothstep(.3, .9, squeezed) * (1. - arrived);
  // So many share so little room there, that each has to give less light.
  point.brightness = mix(point.brightness, seed.w < mix(.09, .03, layer.press) ? .42 : -.06, arrived);
  return point;
}

Dot exploding(Dot point, Layer layer, vec3 center, vec3 p, float size, vec3 up) {
  float age = layer.nova;
  float heat = exp(-age * 1.15);
  vec3 away = onBall(fract(seed.z * 7.31), fract(seed.x * 9.7 + seed.y * 3.1));

  // Every star flies from the blast straight to its own place, fast at first and then ever slower.
  // No two are equally fast, so the arms arrive as rays. What lands far outside, like a companion galaxy, stays together.
  float uneven = .55 * (1. - smoothstep(3., 3.6, length(p) / size) * .75);
  float flown = 1. - exp(-age * 1.5 * (1. + uneven * (seed.w / GAS - .5)));
  // The new galaxy comes out spinning, and slows down until only its usual drift is left.
  float left = max(0., 1. - age / NOVA);
  float turn = -CLOCKWISE * (.7 * (1. - flown) + 2.8 * left * left * left);
  // It is a ball of fire before it is flat.
  vec3 home = p * cos(turn) + cross(up, p) * sin(turn) + up * dot(up, p) * (1. - cos(turn));
  vec3 puff = away * size * .42 * sqrt(fract(seed.y * 91.3)) * flown * (1. - eased(age / 2.2));
  vec3 star = home * flown + puff;
  float shine = mix(.05, point.brightness, smoothstep(.15, .95, flown));
  vec3 cooled = mix(mix(point.color, HOT, smoothstep(.3, .7, heat)), WARM, .5 * smoothstep(.15, .35, heat) * (1. - smoothstep(.35, .6, heat)));

  if (seed.w > GAS) {
    // These show the gas first, which outruns the stars and thins out into the dark. They are back as stars once it's gone.
    vec3 toCamera = normalize(cameraPosition - center);
    vec3 right = normalize(cross(vec3(0., 1., 0.), toCamera));
    vec2 at = vec2(fract(seed.z * 37.7 + seed.x * 11.3), fract(seed.y * 53.7 + seed.x * 5.1));
    vec4 found = texture2D(debris, at);
    vec3 tint = texture2D(debrisColor, at).rgb;
    float reach = BLAST_REACH * size * (1.25 * (1. - exp(-age * 1.7)) + .12 * age);
    // What is nearer would look larger, so it is set closer to the line of sight. From here the gas looks like the picture.
    float nearer = 1. - found.z * reach / distance(cameraPosition, center);
    vec3 gas = ((right * found.x + cross(toCamera, right) * found.y) * nearer + toCamera * found.z) * reach;
    float light = max(tint.r, max(tint.g, tint.b));
    float glow = (.1 + .6 * light * light) * smoothstep(.1, .5, age);
    tint = mix(pow(tint / max(.2, light), vec3(1.5)), HOT, min(1., 1.3 * exp(-age * 2.2)));
    if (seed.w > .95) {
      // The blast wave runs ahead of everything.
      gas = away * size * BLAST_REACH * (1.75 * (1. - exp(-age * 1.9)) + .25 * age) * (1. + .16 * (seed.z - .5) * seed.y);
      glow = .55 * exp(-age * 1.5) * smoothstep(0., .1, age);
      tint = HOT;
    }
    float gone = smoothstep(.7, 2., age - .3 * seed.z);
    bool isBack = gone >= 1.;
    star = isBack ? star : gas;
    cooled = isBack ? cooled : tint;
    shine = isBack ? mix(-.06, shine, smoothstep(2., 3.4, age - .3 * seed.z)) : mix(glow, -.06, gone);
  }
  point.position = center + star;
  point.brightness = shine;
  point.color = cooled;
  return point;
}

Dot fall(Dot point, Layer layer) {
  vec3 center = layer.transform[3].xyz;
  vec3 p = point.position - center;
  float size = length(layer.transform[0].xyz);
  vec3 up = normalize(layer.transform[1].xyz);
  if (layer.nova > 0.) return exploding(point, layer, center, p, size, up);

  bool isFar = seed.w > .95;
  if (layer.birth > 0. && isFar) {
    // A few stars far behind the hole show up again, pushed outwards by it.
    vec3 toCamera = normalize(cameraPosition - center);
    vec3 sky = p - toCamera * dot(p, toCamera);
    float away = length(sky) * 1.5 + .2;
    float grown = eased(layer.birth * 1.3) * (1. - eased(layer.drain));
    away = .5 * (away + sqrt(away * away + 2.2 * size * grown));
    point.position = center + normalize(sky + 1e-4) * away * size;
    point.brightness = (.28 + .3 * step(.985, seed.w)) * grown - .06 * (1. - grown);
    return point;
  }
  point = collapsing(point, layer, center, p, size, up);
  // Nothing of it is left once the hole has opened.
  point.brightness = mix(point.brightness, -.06, smoothstep(0., .03, layer.birth));
  return point;
}
