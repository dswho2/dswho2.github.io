// One set of points takes every shape on the page. Two layers are bound at a time, the shape on screen and the next
// one, and `progress` carries each point from the first to the second.

struct Layer {
  int form;
  mat4 transform;
  // Turn of the model about its own axis, already part of `transform`. Points marked as fixed undo it.
  float spin;
  // Blend from model A to model B within the layer, and how high points arc on the way: base, plus a random share.
  float blend;
  vec2 lift;
  float pointScale;
  float twinkle;
  // 1 hides the far side of a sphere.
  float occlude;
  float reveal;
  // Brightness of country borders.
  float borders;
  // A galaxy on its way into a black hole, and out of it again. See hole.glsl.
  bool isFalling;
  float infall, press, birth, drain, nova;
};

// Place in a square from -1 to 1, a size variation, and a random number that staggers every transition.
attribute vec4 seed;
attribute vec4 fromA, fromAColor, fromB, fromBColor;
attribute vec4 toA, toAColor, toB, toBColor;

uniform Layer from, to;
uniform float time, progress, density, pointSize;
uniform vec4 highlight;
uniform vec3 rayOrigin, rayDirection;
uniform float rayStrength;

varying vec4 vColor;

const float PI = 3.14159265;
const int FORM_SEA = 0;
const int FORM_CANYON = 1;

const float BEHAVIOR_DISC = 1.;
const float BEHAVIOR_SNOW = 2.;
const float BEHAVIOR_MIST = 3.;
const float BEHAVIOR_WATER = 4.;
const float BEHAVIOR_BORDER = 5.;
const float BEHAVIOR_BULGE = 6.;

struct Dot {
  vec3 position;
  float brightness;
  vec3 color;
  // 0 uses color as it is drawn on the sea, 1 lights it up by brightness.
  float lit;
};

float hash(vec2 p) {
  p = fract(p * vec2(.1031, .1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 19.19);
}

float noise(vec2 p) {
  vec2 i = floor(p), u = fract(p);
  u = u * u * (3. - 2. * u);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), u.x), u.y);
}

// Each point sets off at its own moment.
float stagger(float amount, float spread) {
  return smoothstep(0., 1., amount * (1. + spread) - seed.w * spread);
}

#include <sea>
#include <canyon>
#include <sombrero>
#include <model>
#include <hole>

Dot shape(Layer layer, vec4 a, vec4 aColor, vec4 b, vec4 bColor) {
  if (layer.form == FORM_SEA) return sea();
  if (layer.form == FORM_CANYON) return canyon();
  return model(layer, a, aColor, b, bColor);
}

// 0 for points on the far side of a sphere, brightest at its limb. Stars around the sphere are left alone.
float facing(vec3 position, mat4 transform) {
  vec3 fromCenter = position - transform[3].xyz;
  if (length(fromCenter) > 2.45) return 1.;
  float toward = dot(normalize(fromCenter), normalize(cameraPosition - position));
  return smoothstep(0., .22, toward) * (1. + 1.1 * pow(1. - max(toward, 0.), 3.));
}

Dot inWorld(Dot point, Layer layer, out float visible) {
  point.position = (layer.transform * vec4(point.position, 1.)).xyz;
  if (layer.isFalling) point = fall(point, layer);
  visible = layer.occlude > 0. ? facing(point.position, layer.transform) : 1.;
  point.brightness *= visible;
  visible *= layer.reveal;
  return point;
}

void main() {
  float visibleFrom, visibleTo;
  Dot point = inWorld(shape(from, fromA, fromAColor, fromB, fromBColor), from, visibleFrom);
  float visible = visibleFrom;
  float pointScale = from.pointScale;

  float flight = clamp((progress - seed.w * .42) / .58, 0., 1.);
  flight = flight * flight * (3. - 2. * flight);
  if (flight > 0.) {
    Dot next = inWorld(shape(to, toA, toAColor, toB, toBColor), to, visibleTo);
    point.position = mix(point.position, next.position, flight);
    point.brightness = mix(point.brightness, next.brightness, flight);
    point.color = mix(point.color, next.color, flight);
    point.lit = mix(point.lit, next.lit, flight);
    visible = mix(visibleFrom, visibleTo, flight);
    pointScale = mix(pointScale, to.pointScale, flight);
    // Currents that carry the points between shapes.
    vec3 p = point.position;
    point.position += flight * (1. - flight) * 2.2 * vec3(
      sin(p.y * 1.3 + seed.z * 6.3 + time * .4),
      cos(p.x * 1.1 + seed.w * 6.3 - time * .3),
      sin(p.x * 1.4 + seed.z * 9.)
    );
  }

  // Points near the pointer lean away from it.
  vec3 fromRay = point.position - rayOrigin;
  fromRay -= rayDirection * dot(fromRay, rayDirection);
  float distance = length(fromRay) + .001;
  point.position += fromRay / distance * exp(-distance * distance * 3.) * rayStrength * .07;

  vec3 fromHighlight = point.position - highlight.xyz;
  point.brightness += highlight.w * .8 * exp(-dot(fromHighlight, fromHighlight) * 26.);

  vec4 view = viewMatrix * vec4(point.position, 1.);
  float depth = -view.z;
  float s = point.brightness;
  vec3 lit = point.color * (.35 + .9 * s) + max(0., s - .85) * .5;
  float opacity = mix(.5 + s * s * .8, .06 + 1.25 * s, point.lit);
  float haze = smoothstep(.3, 3.2, depth) * exp(-depth * .085);
  vColor = vec4(mix(point.color, lit, point.lit), min(1., opacity * visible * density * haze * 2.1));

  gl_Position = projectionMatrix * view;
  // Hidden points collapse to nothing off screen, so they cost no pixels.
  if (vColor.a < .002) gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = min(8., pointSize * pointScale * (1. + seed.z * .9) * (7.5 / depth));
}
