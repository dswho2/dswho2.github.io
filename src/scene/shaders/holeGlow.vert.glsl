uniform vec3 center;
uniform float shadow;
varying vec2 vPlace;

// The glow ends this many times as far out as the shadow.
const float REACH = 3.6;

void main() {
  vPlace = position.xy * REACH;
  vec4 view = viewMatrix * vec4(center, 1.);
  view.xy += vPlace * shadow;
  gl_Position = projectionMatrix * view;
}
