// Drops thrown up by a splash. Each burst has its place and its start time.
attribute float burst;
uniform vec4 bursts[BURSTS];
uniform float time, pointSize;
varying float vVisible;

const float GRAVITY = 3.1;

void main() {
  vec4 origin = bursts[int(burst)];
  float age = time - origin.w;
  float height = (1.1 + 2.6 * position.y * position.y) * age - GRAVITY * age * age;
  vVisible = step(0., age) * step(age, 1.6) * step(-.05, height);
  vec4 view = viewMatrix * vec4(origin.xyz + vec3(position.x * .75 * age, height, position.z * .75 * age), 1.);
  gl_Position = vVisible > 0. ? projectionMatrix * view : vec4(2., 2., 2., 1.);
  gl_PointSize = min(9., pointSize * (1.1 + position.y) * (7.5 / -view.z));
}
