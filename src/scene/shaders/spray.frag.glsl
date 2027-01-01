uniform float opacity;

void main() {
  gl_FragColor = vec4(1., .86, .72, opacity * smoothstep(.5, .2, length(gl_PointCoord - .5)));
}
