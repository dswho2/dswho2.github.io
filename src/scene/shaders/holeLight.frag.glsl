uniform float strength, heat;
// How wide the opening hole is, next to the light around it.
uniform float shadow;
varying vec2 vPlace;

void main() {
  float away = length(vPlace);
  float edge = smoothstep(7., 2., away);
  float core = exp(-away * away * 2.2);
  float halo = .26 / (1. + away * away * 1.1) * edge;
  vec3 tint = mix(vec3(1., .5, .2), vec3(.5, .72, 1.), heat);
  // The hottest part is white, whatever the color around it.
  vec3 light = (vec3(1., .97, .93) * core * 1.1 + tint * (core * .5 + halo)) * strength;
  light *= smoothstep(shadow * .96, shadow * 1.06 + .001, away);
  // A little noise, so that the faint end shows no rings.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  gl_FragColor = vec4(light + grain / 255. * step(.002, halo * strength), 1.);
}
