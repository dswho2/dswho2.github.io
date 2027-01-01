// Slow swell, lit by height. Splashes and the water around the boat glow a little.
#include <water>
uniform vec3 seaLow, seaMiddle, seaHigh;
uniform vec3 boatGlow; // x, z and strength

Dot sea() {
  vec2 place = seed.xy * (.5 + .5 * abs(seed.xy)) * 18.;
  float height = undisturbed(place);
  float splash = splashes(place);
  vec2 fromBoat = place - boatGlow.xy;
  float brightness = smoothstep(-1.1, 1.25, height) + max(0., splash) * 2.6
    + boatGlow.z * .5 * exp(-dot(fromBoat, fromBoat) * 2.2);
  vec3 color = mix(seaLow, seaMiddle, smoothstep(0., .55, brightness));
  color = mix(color, seaHigh, smoothstep(.55, 1.15, brightness));
  return Dot(vec3(place.x, height + splash, place.y), brightness, color, 0.);
}
