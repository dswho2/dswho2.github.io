uniform float level, fade;
varying vec3 vPlace, vNormal;
varying float vTone, vLuck;
vec4 lit() {
  vec3 v = normalize(cameraPosition - vPlace);
  vec3 n = normalize(vNormal);
  if (dot(n, v) < 0.) n = -n;
  float sun = clamp(dot(n, normalize(vec3(.35, .8, .45))) * .75 + .25, 0., 1.);
  float wet = pow(clamp(dot(reflect(-v, n), normalize(vec3(.3, .85, .35))), 0., 1.), 14.);
  float edge = pow(1. - clamp(dot(n, v), 0., 1.), 3.);
  float light = vTone * (.1 + .95 * sun * sun) + .55 * wet - .05 * edge;
  vec3 color = mix(vec3(.72, .14, .17), vec3(1., .5, .34), smoothstep(.04, .3, light));
  color = mix(color, vec3(1., .91, .84), smoothstep(.22, .75, light));
  return vec4(color, light);
}

#ifdef SOLID
void main() {
  if (vPlace.y < level - .1) discard;
  vec4 c = lit();
  gl_FragColor = vec4(vec3(.075, .02, .032) + c.rgb * c.a * .32, fade * smoothstep(-.1, .1, vPlace.y - level));
}
#else
void main() {
  float above = smoothstep(-.1, .08, vPlace.y - level);
  if (above == 0.) discard;
  vec4 c = lit();
  gl_FragColor = vec4(c.rgb, c.a * 1.25 * (.55 + .7 * vLuck) * above * fade * smoothstep(.5, .2, length(gl_PointCoord - .5)));
}
#endif
