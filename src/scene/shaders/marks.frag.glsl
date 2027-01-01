varying vec4 vColor;

void main() {
  gl_FragColor = vec4(vColor.rgb, vColor.a * smoothstep(.5, .3, length(gl_PointCoord - .5)));
}
