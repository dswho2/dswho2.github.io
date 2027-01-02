varying vec3 vColor;
varying float vVisible;

void main() {
  float away = length(gl_PointCoord - .5) * 2.;
  float soft = fwidth(away) * 1.2;
  float inside = smoothstep(1., 1. - soft, away) * vVisible;
  if (inside < .02) discard;
  gl_FragColor = vec4(vColor, inside);
}
