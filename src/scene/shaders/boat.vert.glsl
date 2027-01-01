// A sheet of paper that folds into a boat: the middle of the sheet becomes the keel, the two ends meet as the sail.
uniform float fold; // 0 is flat, 1 is a boat
varying vec2 vUv;
varying vec3 vWorld;

vec3 folded(vec2 sheet) {
  float along = sheet.x / HALF_WIDTH, up = abs(sheet.y) / HALF_HEIGHT;
  float side = sheet.y < 0. ? -1. : 1., toBow = abs(along);
  vec3 keel = vec3(along * .62, 0., 0.);
  vec3 rim = vec3(along * 1.3, .46 + .26 * toBow * toBow, .44 * (1. - toBow));
  vec3 inside = vec3(along * .66, .2, .07 * (1. - toBow));
  vec3 sail = vec3(along * .02, 1.12, 0.);
  vec3 boat = up < .42 ? mix(keel, rim, up / .42) : up < .56 ? mix(rim, inside, (up - .42) / .14) : mix(inside, sail, (up - .56) / .44);
  boat.z = (boat.z + .006) * side;
  float eased = smoothstep(0., 1., fold);
  vec3 flat_ = vec3(sheet, side * sin(eased * 3.14159) * .35 * up);
  return mix(flat_, boat, eased);
}

void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(folded(position.xy), 1.);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
