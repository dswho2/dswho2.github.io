varying vec4 vColor;

void main() {
  float falloff = max(0., 1. - length(gl_PointCoord - .5) * 2.);
  gl_FragColor = vec4(vColor.rgb, vColor.a * falloff * falloff);
}
