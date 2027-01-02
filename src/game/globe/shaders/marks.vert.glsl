// The dots that make up a pin.
attribute vec3 offset; // from the ground below the pin, which shrinks as the globe comes closer
attribute vec3 tint;
attribute vec3 timing; // when it appears, its size, and 1 if it twinkles
uniform mat4 globe;
uniform vec3 center;
uniform float time, opacity, pointSize, pinScale;
varying vec4 vColor;

void main() {
  vec4 world = globe * vec4(position + offset * pinScale, 1.);
  float facing = dot(normalize(world.xyz - center), normalize(cameraPosition - world.xyz));
  float age = time - timing.x;
  // Each dot lands a little larger than it ends up.
  float landing = 1. - clamp(age * 5., 0., 1.);
  float twinkle = 1. - timing.z * .35 * (.5 + .5 * sin(time * 5. + timing.x * 40.));
  vec4 view = viewMatrix * world;
  vColor = vec4(tint, opacity * step(0., age) * smoothstep(-.02, .1, facing) * twinkle);
  gl_Position = vColor.a > 0. ? projectionMatrix * view : vec4(2., 2., 2., 1.);
  gl_PointSize = pointSize * timing.y * (1. + 1.5 * landing);
}
