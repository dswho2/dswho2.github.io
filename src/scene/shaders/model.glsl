// Shapes built ahead of time: the globe, the galaxies and the maps.

Dot resting(Layer layer, vec4 point, vec4 color) {
  vec3 p = point.xyz * POSITION_RANGE;
  float brightness = point.w * POSITION_RANGE;
  float behavior = floor(color.a * 255. + .5);
  if (behavior == BEHAVIOR_DISC || behavior == BEHAVIOR_BULGE) {
    Dot star = Dot(p, brightness, color.rgb, 1.);
    if (behavior == BEHAVIOR_DISC) star = inDisc(star);
    else star = inBulge(star);
    star.brightness = mix(star.brightness, -.06, behindDust(star.position, layer.spin));
    return star;
  } else if (behavior == BEHAVIOR_SNOW) {
    p.y = mod(p.y - time * .22, 3.6);
    p.x += .12 * sin(time * .6 + p.z * 3.);
  } else if (behavior == BEHAVIOR_MIST) {
    p.x += .25 * sin(time * .3 + p.z * 2.);
    p.z += .18 * cos(time * .25 + p.x * 2.);
  } else if (behavior == BEHAVIOR_WATER) {
    brightness *= .6 + .75 * noise(p.xz * 5.5 + vec2(time * .5, -time * .5));
  } else if (behavior == BEHAVIOR_BORDER) {
    brightness *= layer.borders;
  }
  return Dot(p, brightness, color.rgb, 1.);
}

Dot model(Layer layer, vec4 a, vec4 aColor, vec4 b, vec4 bColor) {
  Dot point = resting(layer, a, aColor);
  if (layer.blend > 0.) {
    Dot next = resting(layer, b, bColor);
    float flight = stagger(layer.blend, .4);
    point.position = mix(point.position, next.position, flight);
    point.position.y += sin(flight * PI) * (layer.lift.x + layer.lift.y * seed.w);
    point.brightness = mix(point.brightness, next.brightness, flight);
    point.color = mix(point.color, next.color, flight);
  }
  float flicker = .85 + .3 * sin(time * (1. + seed.w * 2.) + seed.w * 40.) * step(.8, seed.w);
  point.brightness *= mix(1., flicker, layer.twinkle);
  return point;
}
