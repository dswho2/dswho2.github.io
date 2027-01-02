// One straight piece of a line, as a rectangle that is equally wide on the screen wherever it is.
attribute vec4 from, to; // position, and the zoom at which it has fully appeared. Below 0 there is no piece
#ifdef ANIMATED
attribute vec4 tint; // color and width
attribute vec2 timing; // when it appears, and how bright it stays
attribute float arrival; // when the next point appears
#endif
uniform mat4 globe;
uniform vec3 center;
uniform vec2 resolution;
uniform float time, opacity, pixelRatio, zoom, lineWidth, radius;
varying vec4 vColor;
varying vec2 vAcross; // distance from the middle of the line, and half its width, in pixels

const vec3 SHORE = vec3(.93, 1., .97);
const float SHORE_WIDTH = .625; // in CSS pixels

/** How squarely a point faces the camera. Below 0 it is behind the globe. Points in the air show over its edge for longer. */
float facing(vec3 position) {
  float height = radius * 1.002 / distance(position, center);
  float overEdge = sqrt(max(0., 1. - height * height));
  return dot(normalize(position - center), normalize(cameraPosition - position)) + overEdge;
}

void main() {
  gl_Position = vec4(2., 2., 2., 1.);
  float shown = from.w < 0. ? 0. : from.w == 0. ? 1. : smoothstep(from.w * .8, from.w, zoom);
  vec3 color = SHORE;
  float width = SHORE_WIDTH;
#ifdef ANIMATED
  float age = time - timing.x;
  shown *= step(0., age) * mix(1., timing.y, clamp((age - .35) * 1.3, 0., 1.));
  // A new piece flashes.
  color = tint.rgb * (1. + 1.2 * (1. - clamp(age * 2.5, 0., 1.)));
  width = tint.a;
#endif
  if (shown <= 0.) return;

  vec3 start = (globe * vec4(from.xyz, 1.)).xyz;
  vec3 tip = to.xyz;
#ifdef ANIMATED
  // The newest piece grows, so that the end of the line glides instead of stepping from point to point.
  if (arrival > timing.x) tip = mix(from.xyz, tip, clamp(age / (arrival - timing.x), 0., 1.));
#endif
  vec3 end = (globe * vec4(tip, 1.)).xyz;
  shown *= smoothstep(-.01, .06, min(facing(start), facing(end)));
  if (shown <= 0.) return;

  vec4 a = projectionMatrix * viewMatrix * vec4(start, 1.);
  vec4 b = projectionMatrix * viewMatrix * vec4(end, 1.);
  // Pieces far outside the screen, which is most of them when the globe is close.
  vec2 far = vec2(1.1) * max(abs(a.w), abs(b.w));
  if (any(greaterThan(min(a.xy, b.xy), far)) || any(lessThan(max(a.xy, b.xy), -far))) return;

  vec2 p = a.xy / a.w * resolution * .5;
  vec2 q = b.xy / b.w * resolution * .5;
  vec2 along = q - p;
  float length_ = length(along);
  along = length_ > .001 ? along / length_ : vec2(1., 0.);
  float half_ = width * lineWidth * pixelRatio * .5;
  vAcross = vec2(position.y * (half_ + 1.), half_);
  // A little longer at both ends, so that there are no gaps at corners.
  float overlap = (position.x * 2. - 1.) * min(half_ * .6, 1.2);
  vec2 pixel = mix(p, q, position.x) + vec2(-along.y, along.x) * vAcross.x + along * overlap;
  vColor = vec4(color, opacity * shown);
  gl_Position = vec4(pixel / (resolution * .5), 0., 1.);
}
