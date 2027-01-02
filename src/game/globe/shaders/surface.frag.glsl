// The globe itself. For each pixel it finds the place on the globe and draws it as dots, colored from a satellite picture.
// The dots are about as far apart on the screen at any zoom: two sizes fade into each other.
varying vec2 vScreen;
uniform mat4 globe, inverseProjection, cameraWorld;
uniform vec3 center;
uniform vec4 pulse; // where a ring of light started, and its angle from there. Below 0 there is none
uniform float opacity, pixelsPerRadian, pixelRatio, radius;
uniform sampler2D land, picture;

const float PI = 3.14159265359;
const float GRID = PI / 12.;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

/** The spot on the flat maps for a latitude and a longitude. */
vec2 onMap(vec2 place) {
  return vec2(place.y / (2. * PI) + .5, place.x / PI + .5);
}

vec3 paint(vec2 spot, float isLand) {
  vec3 photo = texture2D(picture, spot).rgb;
  vec3 sea = max(photo * vec3(.75, .85, .95) + vec3(.01, .06, .1), vec3(.06, .2, .42));
  return mix(sea, photo, isLand);
}

/** Rows of dots along the latitudes, each pushed a little to a random side. `cell` and `pixel` are sizes in radians. */
vec4 dots(vec2 place, float cell, float pixel) {
  float row = floor(place.x / cell);
  float rowLatitude = (row + .5) * cell;
  float columns = floor(2. * PI * cos(rowLatitude) / cell) + 1.;
  float shift = hash(vec2(row, 7.));
  float column = floor((place.y / (2. * PI) + .5) * columns + shift);
  vec2 id = vec2(column, row + 4000.);
  float random = hash(id);
  vec2 push = (vec2(random, hash(id + 91.7)) - .5) * .52;
  vec2 dot_ = vec2(rowLatitude + push.y * cell, (column + .5 + push.x - shift) / columns * 2. * PI - PI);
  vec2 away = vec2((place.y - dot_.y) * cos(place.x), place.x - dot_.x);

  vec2 spot = onMap(dot_);
  float isLand = step(.5, texture2D(land, spot).r);
  float size = .17 + .13 * hash(id + 37.3) * isLand;
  float covered = 1. - smoothstep(size * cell - pixel * .7, size * cell + pixel * .7, length(away));
  // Dots smaller than a pixel become an even tint.
  covered = mix(covered, PI * size * size, smoothstep(.34, .7, pixel / cell));
  return vec4(paint(spot, isLand) * (.8 + .5 * random), covered * mix(.55, 1., isLand));
}

void main() {
  vec4 eye = inverseProjection * vec4(vScreen, 1., 1.);
  vec3 ray = normalize(mat3(cameraWorld) * (eye.xyz / eye.w));
  vec3 origin = cameraPosition - center;
  float middle = dot(origin, ray);
  float inside = middle * middle - dot(origin, origin) + radius * radius;
  float edge = fwidth(inside);
  if (inside <= 0.) discard;

  float distance_ = -middle - sqrt(inside);
  vec3 normal = (origin + ray * distance_) / radius;
  vec3 point = normal * mat3(globe);
  float facing = max(dot(-ray, normal), 0.);
  vec2 place = vec2(atan(point.y, length(point.xz)), atan(point.x, point.z));
  float pixel = distance_ / (length(origin) - radius) / pixelsPerRadian / max(facing, .25);

  float wanted = (pixelRatio > 1.5 ? 3.1 : 4.) * pixelRatio / pixelsPerRadian;
  float level = log2(.5 / wanted);
  float coarse = .5 * exp2(-floor(level));
  float blend = smoothstep(.25, .75, fract(level));

  float isLand = smoothstep(.35, .65, texture2D(land, onMap(place)).r);
  vec3 ground = paint(onMap(place), isLand);
  vec3 color = mix(ground * .45 + vec3(0., .02, .04), ground * .6, isLand);
  if (blend < 1.) {
    vec4 layer = dots(place, coarse, pixel);
    color = mix(color, layer.rgb, clamp(layer.a, 0., 1.) * (1. - blend));
  }
  if (blend > 0.) {
    vec4 layer = dots(place, coarse * .5, pixel);
    color = mix(color, layer.rgb, clamp(layer.a, 0., 1.) * blend);
  }

  // Every 15 degrees, on the sea only.
  vec2 grid = abs(fract(place / GRID + .5) - .5) * GRID;
  grid.y *= cos(place.x);
  vec2 line = 1. - smoothstep(vec2(0.), vec2(pixel * 1.2), grid);
  color += vec3(.1, .22, .27) * max(line.x, line.y * step(abs(place.x), 1.4)) * (1. - isLand) * .55;

  if (pulse.w >= 0.) {
    float front = (acos(clamp(dot(point, pulse.xyz), -1., 1.)) - pulse.w) * 8.;
    color += vec3(.5, .8, .8) * exp(-front * front) * smoothstep(1.9, .2, pulse.w) * mix(.12, .5, isLand);
  }

  color *= mix(.62, 1., smoothstep(0., .5, facing));
  color += vec3(.12, .42, .55) * pow(1. - facing, 3.5) * .5;
  gl_FragColor = vec4(color, opacity * smoothstep(0., edge * 1.5, inside));
}
