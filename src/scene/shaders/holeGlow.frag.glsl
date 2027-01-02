uniform float strength;
varying vec2 vPlace;

void main() {
  float away = (length(vPlace) - .98) / 2.62;
  if (away < 0. || away > 1.) discard;
  vec4 glow = mix(vec4(1., .48, .13, 0.), vec4(1., .35, .08, .094), min(1., away / .16));
  glow = mix(glow, vec4(1., .25, .06, .055), clamp((away - .16) / .24, 0., 1.));
  glow = mix(glow, vec4(1., .19, .03, 0.), clamp((away - .4) / .6, 0., 1.));
  gl_FragColor = vec4(glow.rgb, glow.a * strength);
}
