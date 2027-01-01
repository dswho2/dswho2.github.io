varying vec4 vColor;

void main() {
  float radius = length(gl_PointCoord - .5);
  gl_FragColor = vec4(vColor.rgb, vColor.a * smoothstep(.5, .2, radius));
}
