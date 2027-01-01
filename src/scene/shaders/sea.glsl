// Slow swell. The pointer leaves a faint ring where it touches the water.
uniform vec3 seaPointer; // x, z and strength
uniform vec3 seaLow, seaMiddle, seaHigh;

Dot sea() {
  vec2 place = seed.xy * (.5 + .5 * abs(seed.xy)) * 18.;
  float height = sin(place.x * .42 + time * .55 + sin(place.y * .3 + time * .2) * 1.3) * .75
    + sin(place.y * .75 - time * .5 + place.x * .25) * .38;
  float away = distance(place, seaPointer.xy);
  height += seaPointer.z * .2 * cos(away * 2.4 - time * 2.6) * exp(-away * away * .2);
  float brightness = smoothstep(-1.1, 1.25, height);
  vec3 color = mix(seaLow, seaMiddle, smoothstep(0., .55, brightness));
  color = mix(color, seaHigh, smoothstep(.55, 1.15, brightness));
  return Dot(vec3(place.x, height, place.y), brightness, color, 0.);
}
