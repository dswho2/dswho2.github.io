attribute vec4 tint;
uniform mat4 transform;
uniform float opacity, pointSize;
varying vec4 vColor;

void main() {
  vec4 view = viewMatrix * transform * vec4(position, 1.);
  gl_Position = projectionMatrix * view;
  gl_PointSize = pointSize * (8. / -view.z);
  vColor = vec4(tint.rgb, opacity);
}
