uniform float fold; // 0 is flat, 1 is a boat
varying vec2 vUv;
varying vec3 vWorld;
varying float vHeight;

#include <fold>

void main() {
  vUv = uv;
  vec3 paper = folded(position.xy, fold);
  vHeight = paper.y;
  vec4 world = modelMatrix * vec4(paper, 1.);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
