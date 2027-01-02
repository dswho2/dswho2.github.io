varying vec4 vColor;
void main() {
  gl_FragColor = vec4(vColor.rgb, vColor.a * smoothstep(.5, .2, length(gl_PointCoord - .5)));
}
