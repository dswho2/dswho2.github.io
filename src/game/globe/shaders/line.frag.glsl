varying vec4 vColor;
varying vec2 vAcross;

void main() {
  gl_FragColor = vec4(vColor.rgb, vColor.a * (1. - smoothstep(vAcross.y - .5, vAcross.y + .6, abs(vAcross.x))));
}
