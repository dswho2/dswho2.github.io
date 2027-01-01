// Dots on and above the globe: pins, arcs and borders.
attribute vec3 tint;
attribute vec3 timing; // when it appears, its size, and 1 if it twinkles
uniform float time, opacity, pointSize;
varying vec4 vColor;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  float toward = dot(normalize(world.xyz - modelMatrix[3].xyz), normalize(cameraPosition - world.xyz));
  float age = time - timing.x;
  // Each dot lands a little larger than it ends up.
  float landing = 1. - clamp(age * 5., 0., 1.);
  float twinkle = 1. - timing.z * .35 * (.5 + .5 * sin(time * 5. + timing.x * 40.));
  vec4 view = viewMatrix * world;
  vColor = vec4(tint, opacity * step(0., age) * smoothstep(-.02, .1, toward) * twinkle);
  gl_Position = vColor.a > 0. ? projectionMatrix * view : vec4(2., 2., 2., 1.);
  gl_PointSize = pointSize * timing.y * (7.5 / -view.z) * (1. + 1.5 * landing);
}
