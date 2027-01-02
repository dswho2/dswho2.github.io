// The cat in the pixels of its pictures, laid over the top of the globe. See cat/pose.ts for the numbers in capitals.
uniform vec2 screen, middle; // the size of the window, and the middle of the globe in it
uniform float radius, ratio, time, shown;
uniform vec3 turns; // of the shoulder, the elbow and the wrist
uniform float drift, gain;
varying vec4 vColor;

#ifdef TAIL
// How far along the tail and across it, and how far the dot has come loose.
attribute vec4 place;
// A bit of light, size, and two random numbers.
attribute vec4 look;
uniform vec3 spine[JOINTS + 1];
#else
// x, y, how far down the front leg, and size.
attribute vec4 place;
// Light, softness, and two random numbers.
attribute vec4 look;
#endif

vec2 turned(vec2 p, vec2 around, float angle) {
  p -= around;
  return around + vec2(p.x * cos(angle) - p.y * sin(angle), p.x * sin(angle) + p.y * cos(angle));
}

void main() {
  float unit = radius / GLOBE;
  vec2 wobble = drift * vec2(sin(time * .7 + look.z * 40.), cos(time * .6 + look.w * 40.)) * (.35 + look.w);

#ifdef TAIL
  float s = place.x, v = place.y;
  float f = min(float(JOINTS) - 1e-3, s * float(JOINTS));
  int i = int(f);
  vec3 a = spine[i], b = spine[i + 1];
  float bend = b.z - a.z;
  float angle = a.z + bend * (f - float(i));
  float tip = max(0., (s - .95) / .05);
  float width = THICKNESS * sqrt(max(0., 1. - tip * tip));
  float aside = v * width;
  vec2 normal = vec2(-sin(angle), cos(angle));
  vec2 p = mix(a.xy, b.xy, f - float(i)) + normal * aside + place.zw + wobble;
  // Dots crowd where it is thin and on the inside of a bend, so they shrink there.
  float size = look.y * sqrt(clamp(width / 20. * (1. - bend / distance(a.xy, b.xy) * aside), .1, 1.15));
  // Round, and lit from above like the rest of the cat.
  float edge = (1. - abs(v)) * width / 8.5;
  float form = pow(max(0., -v * (normal.x * .3 + normal.y * .8) + .52 * sqrt(max(0., 1. - v * v))), 1.5);
  float light = clamp(.06 + .33 * form + .4 * exp(-pow(edge, 1.3)) + look.x * .5, 0., 1.);
  // The dark comes in after the dots, or it would show as a band on the back.
  #ifdef BACK
  float soft = smoothstep(.065, .115, s);
  #else
  float soft = smoothstep(.02, .1, s) * smoothstep(0., .16, 1.06 - abs(v));
  #endif
  vec2 onScreen = middle + p * unit;
#else
  vec2 p = place.xy;
  float down = place.z, size = place.w, light = look.x, soft = look.y;
  p = turned(p, WRIST, turns.z * smoothstep(WRIST_BEND.x, WRIST_BEND.y, down));
  p = turned(p, ELBOW, turns.y * smoothstep(ELBOW_BEND.x, ELBOW_BEND.y, down));
  p = turned(p, SHOULDER, turns.x * smoothstep(0., .22, down));
  // Asleep, it breathes slowly.
  float off = (p.x - CHEST) / 190.;
  p.y -= max(0., LEDGE - p.y) * .022 * sin(time * 1.25) * exp(-off * off);
  p += wobble;
  // The same as onGlobe in pose.ts.
  float angle = (p.x - MIDDLE) / CURVE;
  vec2 onScreen = middle + (vec2(sin(angle), -cos(angle)) * (CURVE + LEDGE - p.y) + vec2(0., CURVE - GLOBE + SINK)) * unit;
#endif

  gl_Position = vec4(onScreen.x / screen.x * 2. - 1., 1. - onScreen.y / screen.y * 2., 0., 1.);
#ifdef BACK
  gl_PointSize = ratio * unit * size;
  vColor = vec4(.004, .020, .036, .9 * soft * shown);
#else
  float l = pow(light, .9);
  #ifdef PINK
  vec3 color = vec3(1., .46, .55);
  #else
  vec3 color = mix(vec3(.12, .42, .64), vec3(.86, .97, 1.), smoothstep(.15, .8, l));
  #endif
  float twinkle = .85 + .15 * sin(time * 1.6 + look.z * 60.);
  float pixels = ratio * unit * 3. * size * (.85 + .55 * l + .25 * look.z);
  gl_PointSize = max(1.3, pixels);
  vColor = vec4(color, (.16 + gain * l) * soft * (.55 + .75 * look.w) * twinkle * min(1., pixels * pixels / 1.69) * shown);
#endif
}
