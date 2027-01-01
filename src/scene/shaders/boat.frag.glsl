// Folded, the page is drawn in dots like everything else. As it opens it turns into the page itself.
uniform sampler2D page;
uniform float time, fold, risen, opacity, hover, pageDetail;
uniform bool afloat;
varying vec2 vUv;
varying vec3 vWorld;

const vec2 DOTS = vec2(54., 70.);
const int SIGHT_STEPS = 14;

#include <water>

float hash(vec2 p) {
  p = fract(p * vec2(.1031, .1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 19.19);
}

// 1 where a wave stands between the boat and the camera.
float hiddenByWaves(vec3 toCamera, float distance) {
  float reach = min(distance - 1.2, 10.), hidden = 0.;
  for (int i = 1; i <= SIGHT_STEPS; i++) {
    vec3 p = vWorld + toCamera * (.35 + reach * float(i) / float(SIGHT_STEPS));
    hidden = max(hidden, smoothstep(-.02, .1, swell(p.x, p.z, time) - p.y));
  }
  return hidden;
}

void main() {
  float visible = opacity;
  float distance = distance(cameraPosition, vWorld);
  vec3 toCamera = (cameraPosition - vWorld) / distance;
  float fade = 1.;
  if (afloat) {
    visible *= smoothstep(-.015, .005, vWorld.y - undisturbed(vWorld.xz) - splashes(vWorld.xz));
    visible *= 1. - .93 * hiddenByWaves(toCamera, distance);
    fade = exp(-max(0., distance - 5.) * .03);
  }

  vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (dot(normal, toCamera) < 0.) normal = -normal;
  float light = .52 + .78 * max(0., dot(normal, normalize(vec3(-.45, .8, .55)))) + .12 * dot(normal, toCamera) + hover * .22;

  vec2 grid = vUv * DOTS, cell = floor(grid);
  vec2 jitter = (vec2(hash(cell), hash(cell + 7.)) - .5) * .34;
  float paperInCell = smoothstep(.5, .98, textureLod(page, (cell + .5) / DOTS, pageDetail).r);
  float radius = mix(.24, .47, paperInCell) * (.85 + .3 * hash(cell + 3.));
  float soft = (fwidth(grid.x) + fwidth(grid.y)) * .35;
  float inDot = smoothstep(radius + soft, radius - soft, length(fract(grid) - .5 - jitter));
  vec3 dark = vec3(.2, .045, .07) * (.5 + light * .7);
  vec3 lit = mix(vec3(1., .47, .3), vec3(1., .93, .84), clamp(light * 1.05, 0., 1.)) * (.5 + .85 * light);
  vec3 dotted = mix(dark, lit, inDot * (.5 + .5 * paperInCell));

  float flatness = (1. - smoothstep(0., .3, fold)) * smoothstep(.55, .95, risen);
  vec3 paper = vec3(1., .945, .89) * min(1., .72 + .3 * light) * mix(.1, 1., texture2D(page, vUv).r);
  vec3 color = mix(dotted, paper, flatness);

  vec2 inset = min(vUv, 1. - vUv) * 2. * vec2(HALF_WIDTH, HALF_HEIGHT);
  float edge = min(inset.x, inset.y);
  color += (1. - flatness) * lit * .5 * smoothstep(.014, .004, edge);
  visible *= smoothstep(0., fwidth(edge) * 1.2, edge);
  if (visible < .02) discard;
  gl_FragColor = vec4(color * fade, visible);
}
