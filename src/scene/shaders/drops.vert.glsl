attribute vec3 flight;
attribute vec2 look;
uniform float pointSize, fade, pixels;
varying vec2 vWay;
varying float vStretch, vStrength;
void main() {
  vec4 view = viewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * view;
  float thick = pointSize * look.y * (7.5 / -view.z);
  vec2 way = (viewMatrix * vec4(flight, 0.)).xy;
  // As far as it gets in a fortieth of a second, like on a photo.
  float path = length(way) * .034 * pixels / -view.z;
  vStretch = 1. + path / thick;
  vWay = normalize(way + vec2(0., -1e-4));
  vStrength = look.x * fade / pow(vStretch, .4);
  gl_PointSize = thick * vStretch;
}
