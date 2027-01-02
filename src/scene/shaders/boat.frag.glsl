// Folded paper with the page's print faintly on it. As it opens it turns into the page.
uniform sampler2D page;
uniform float time, fold, risen, opacity, hover, pageDetail;
uniform bool afloat;
varying vec2 vUv;
varying vec3 vWorld;
varying float vHeight;

#include <water>
#include <hidden>

void main() {
  float visible = opacity;
  float distance = distance(cameraPosition, vWorld);
  vec3 toCamera = (cameraPosition - vWorld) / distance;
  float fade = 1.;
  if (afloat) {
    visible *= smoothstep(-.015, .005, vWorld.y - undisturbed(vWorld.xz) - splashes(vWorld.xz));
    visible *= 1. - .93 * hiddenByWaves(vWorld, toCamera, distance);
    fade = exp(-max(0., distance - 5.) * .03);
  }

  vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (dot(normal, toCamera) < 0.) normal = -normal;
  vec3 light = lightOn(normal, vHeight, hover);
  float print = textureLod(page, vUv, max(0., pageDetail - 1.5)).r;
  vec3 boat = vec3(1., .96, .9) * mix(.72, 1., print) * light;

  float flatness = (1. - smoothstep(0., .3, fold)) * smoothstep(.55, .95, risen);
  float facing = .72 + .3 * (.52 + .78 * max(0., dot(normal, normalize(vec3(-.45, .8, .55)))));
  vec3 flatPaper = vec3(1., .945, .89) * min(1., facing) * mix(.1, 1., texture2D(page, vUv).r);
  vec3 color = mix(boat, flatPaper, flatness);

  vec2 inset = min(vUv, 1. - vUv) * 2. * vec2(HALF_WIDTH, HALF_HEIGHT);
  float edge = min(inset.x, inset.y);
  visible *= smoothstep(0., fwidth(edge) * 1.2, edge);
  if (visible < .02) discard;
  gl_FragColor = vec4(color * fade, visible);
}
