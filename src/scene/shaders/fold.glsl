// A sheet of paper that folds into a boat: the middle of the sheet becomes the keel, the two ends meet as the sail.
// `sea/paperBoat.ts` has the same shape, to draw its edges.
vec3 folded(vec2 sheet, float fold) {
  float along = sheet.x / HALF_WIDTH, up = abs(sheet.y) / HALF_HEIGHT;
  float side = sheet.y < 0. ? -1. : 1., toBow = abs(along), open = 1. - toBow;
  vec3 keel = vec3(along * .7, 0., .05 * open);
  vec3 rim = vec3(along * 1.36, .44 + .3 * toBow, .46 * open);
  vec3 inside = vec3(along * .7, .26, .2 * open);
  vec3 sail = vec3(along * .012, 1.3, 0.);
  vec3 boat = up < .42 ? mix(keel, rim, up / .42) : up < .54 ? mix(rim, inside, (up - .42) / .12) : mix(inside, sail, (up - .54) / .46);
  boat.z = (boat.z + .004) * side;
  float eased = smoothstep(0., 1., fold);
  return mix(vec3(sheet, side * sin(eased * 3.14159) * .35 * up), boat, eased);
}
