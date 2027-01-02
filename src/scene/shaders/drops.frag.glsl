varying vec2 vWay;
varying float vStretch, vStrength;
void main() {
  vec2 p = (gl_PointCoord - .5) * vec2(1., -1.);
  float along = abs(dot(p, vWay)), aside = abs(dot(p, vec2(-vWay.y, vWay.x))) * vStretch;
  float a = smoothstep(.5, .12, aside) * smoothstep(.5, .1, along);
  gl_FragColor = vec4(1., .9, .82, a * vStrength);
}
