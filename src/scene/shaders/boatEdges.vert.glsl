// A smooth line along the edges and folds of the boat, made of small dots that overlap. The canvas has no antialiasing.
uniform float time, fold, risen, opacity, hover, lineWidth;
uniform bool afloat;
varying vec3 vColor;
varying float vVisible;

#include <fold>
#include <water>
#include <hidden>

void main() {
  vec3 paper = folded(position.xy, fold);
  // Measured towards the middle of the sheet, so that the normal belongs to one facet.
  vec2 inwards = vec2(position.x > 0. ? -.004 : .004, position.y > 0. ? -.004 : .004);
  vec3 across = folded(position.xy + vec2(inwards.x, 0.), fold) - paper;
  vec3 up = folded(position.xy + vec2(0., inwards.y), fold) - paper;
  vec3 world = (modelMatrix * vec4(paper, 1.)).xyz;
  vec3 normal = normalize(mat3(modelMatrix) * cross(across, up));
  float distance = distance(cameraPosition, world);
  vec3 toCamera = (cameraPosition - world) / distance;
  if (dot(normal, toCamera) < 0.) normal = -normal;

  vColor = lightOn(normal, paper.y, hover) * vec3(1.06, 1.02, .95);
  vVisible = opacity * (1. - smoothstep(.1, .5, risen));
  if (afloat) {
    vVisible *= smoothstep(-.01, .02, world.y - undisturbed(world.xz) - splashes(world.xz));
    vVisible *= 1. - .93 * hiddenByWaves(world, toCamera, distance);
    vColor *= exp(-max(0., distance - 5.) * .03);
  }
  // A little towards the camera, so that the paper does not cut them in half.
  gl_Position = vVisible > .01 ? projectionMatrix * viewMatrix * vec4(world + toCamera * .02, 1.) : vec4(2., 2., 2., 1.);
  gl_PointSize = lineWidth;
}
