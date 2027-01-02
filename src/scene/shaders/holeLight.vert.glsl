uniform vec3 center;
uniform float radius;
varying vec2 vPlace;

// The light ends this many times as far out as it is wide.
const float REACH = 7.;

void main() {
  vPlace = position.xy * REACH;
  vec4 view = viewMatrix * vec4(center, 1.);
  view.xy += vPlace * radius;
  gl_Position = projectionMatrix * view;
}
