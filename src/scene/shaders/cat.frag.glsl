varying vec4 vColor;

void main() {
  float away = length(gl_PointCoord - .5);
#ifdef BACK
  float soft = pow(smoothstep(.5, 0., away), 1.2);
#else
  float soft = smoothstep(.5, .12, away);
#endif
  gl_FragColor = vec4(vColor.rgb, vColor.a * soft);
}
