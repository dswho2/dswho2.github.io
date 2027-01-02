// STEPS, LENGTH and ROOT come from Whale.ts.
attribute vec3 look;
uniform vec4 spine[STEPS + 1];
uniform vec3 origin, heading, across, fins;
uniform float roll, level, pointSize, fade;
varying vec3 vPlace, vNormal;
varying float vTone, vLuck;
const vec3 UP = vec3(0., 1., 0.);
void main() {
  float s = look.x < .5 ? position.x : ROOT;
  // Here x runs toward the tail, y to the back and z to the side.
  vec3 p = vec3(0., position.yz);
  vec3 n = normal;
  if (look.x > .5) {
    float side = look.x < 1.5 ? 1. : -1.;
    float f = position.x, len = .31;
    float spread = look.x < 1.5 ? fins.x : fins.y;
    // The fin curves back toward its tip, and up or down with the air and the water.
    float mid = spread - .32 * f, tip = spread - .64 * f;
    float raised = fins.z * (.35 + .9 * f);
    vec3 axis = vec3(cos(mid), sin(mid) * sin(raised), sin(mid) * cos(raised));
    vec3 along = normalize(vec3(cos(tip), sin(tip) * sin(raised), sin(tip) * cos(raised)));
    vec3 thick = normalize(vec3(0., cos(raised), -sin(raised)));
    thick = normalize(thick - along * dot(thick, along));
    vec3 chord = cross(along, thick);
    // A fin is never quite flat against the air.
    float pitch = .5;
    vec3 c2 = chord * cos(pitch) + thick * sin(pitch), t2 = thick * cos(pitch) - chord * sin(pitch);
    p = vec3(0., -.035, .078) + axis * f * len + c2 * position.y + t2 * position.z;
    n = normalize(along * normal.x + c2 * normal.y + t2 * normal.z);
    p.z *= side;
    n.z *= side;
  }
  float at = clamp(s, 0., .9999) * float(STEPS);
  int i = int(at);
  vec4 a = spine[i], b = spine[i + 1];
  vec4 q = mix(a, b, fract(at));
  vec3 ahead = heading * cos(q.z) + UP * sin(q.z);
  vec3 above = UP * cos(q.z) - heading * sin(q.z);
  vec3 back = above * cos(roll) - across * sin(roll);
  vec3 aside = across * cos(roll) + above * sin(roll);
  vPlace = origin + (heading * q.x + UP * q.y - ahead * p.x + back * p.y + aside * p.z) * LENGTH;
  vNormal = normalize(-ahead * n.x + back * n.y + aside * n.z);
  vTone = look.y;
  vLuck = look.z;
  vec4 view = viewMatrix * vec4(vPlace, 1.);
  gl_Position = projectionMatrix * view;
  gl_Position.z -= .0005 * gl_Position.w;
  #ifndef SOLID
  gl_PointSize = pointSize * (.95 + .5 * vTone) * (7.5 / -view.z);
  #else
  gl_Position.z += .0008 * gl_Position.w;
  #endif
}
