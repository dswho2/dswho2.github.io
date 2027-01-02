uniform sampler2D lens;
uniform vec3 center;
uniform float size, time, strength, pointSize, crowd, gain;
// The hole's share of its final mass, and how far its disc has spread and has been swallowed again.
uniform float mass, birth, drain;
// In the picture it turns counterclockwise. The other way around, everything is mirrored, also the side that shines at us.
uniform float way;
attribute vec3 color, orbit;
varying vec4 vColor;
const float PI = 3.14159265, LIFE = 2.4, THREAD = .07;
// Where gas at an angle on its orbit appears, in masses.
vec2 seen(float r, float angle, float echo) {
  vec3 p = vec3(cos(angle), sin(angle) * sin(HOLE_TILT), -sin(angle) * cos(HOLE_TILT));
  float gamma = acos(clamp(p.z, -1., 1.));
  vec2 way = normalize(p.xy + 1e-5);
  if (echo > .5) { gamma = 2. * PI - gamma; way = -way; }
  return way * texture2D(lens, vec2((r - LENS_NEAREST) / LENS_RANGE, gamma / (2. * PI))).r;
}
void main() {
  vec2 at = position.xy;
  float luck = position.z, show = 1., thread = 1., heat = 0.;
  if (orbit.x > 0.) {
    // It follows its orbit for a while, and starts over unseen. So the picture stays, and everything in it moves.
    float phase = fract(time / LIFE + luck);
    float turn = (phase - .5) * LIFE * 4.5 / pow(orbit.x, 1.5) * 2.;
    // Right behind the hole a small step shows as a long way, so they take it slowly there.
    turn /= 1. + 9. * smoothstep(.6, 1., sin(orbit.y));
    // Orbits lie a little apart, which draws the gas out into threads. Some are brighter than others.
    float cell = sqrt(orbit.x) / THREAD, ring = floor(cell + .5), lane = (ring + (cell - ring) * .8 + .42 * (fract(sin(ring * 37.1) * 917.3) - .5)) * THREAD;
    float r = lane * lane, far = clamp((r - 5.3) / 27., 0., 1.);
    // The disc spreads from the edge of the hole outwards. At the end it is swallowed the same way, the inside first.
    float spread = smoothstep(0., 1., (birth * 1.75 - far * .5 - .5 * fract(luck * 31.7)) / .75);
    float gone = smoothstep(0., 1., (drain * 1.6 - far * .45 - .25 * fract(luck * 31.7)) / .6);
    r = mix(5.3, r, spread * (1. - gone));
    turn += 2.6 * (1. - spread) - 4. * gone * gone;
    heat = max(1. - spread, gone * .7);
    at = seen(r, orbit.y + turn, orbit.z);
    thread = .62 + .72 * fract(sin(ring * 91.7) * 4375.5) * (.6 + .4 * sin(orbit.y * 2. + ring * 2.4));
    show = smoothstep(0., .15, phase) * smoothstep(1., .85, phase) * 1.15;
    show *= smoothstep(.02, .3, spread) * smoothstep(1., .75, gone);
    // The near side of the disc hides what is behind it.
    if (orbit.z > .5 && at.y < .0 && at.y > -3.4) show = 0.;
  } else {
    show = smoothstep(.1, .4, birth) * smoothstep(.95, .7, drain);
  }
  at.x *= way;
  vec3 c = normalize(cameraPosition - center);
  vec3 right = normalize(cross(vec3(0., 1., 0.), c));
  vec3 over = cross(c, right);
  vec3 r2 = right * cos(HOLE_ROLL) + over * sin(HOLE_ROLL);
  vec3 o2 = over * cos(HOLE_ROLL) - right * sin(HOLE_ROLL);
  vec4 view = viewMatrix * vec4(center + (r2 * at.x + o2 * at.y) * MASS * mass * size, 1.);
  gl_Position = projectionMatrix * view;
  float spark = fract(luck * 57.3);
  // Fresh gas is white hot.
  vec3 tone = mix(color, vec3(1., .86, .7) * max(color.r, .35), heat * .75);
  vColor = vec4(tone * gain * (orbit.x > 0. ? 1. : 1.6) * (.32 + .05 * spark), strength * show * thread * max(.3, crowd));
  gl_PointSize = pointSize * (1.22 + .1 * spark) * (7.5 / -view.z);
}
