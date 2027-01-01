import {
  AddEquation,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OneFactor,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Matrix4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import { Behavior, POSITION_RANGE, type PointModel } from './models/PointCloud';
import { Random } from './models/random';
import fragmentShader from './shaders/haze.frag.glsl?raw';
import vertexShader from './shaders/haze.vert.glsl?raw';

const COUNT = 3600;
const MAX_RADIUS = 5;
const MIN_BRIGHTNESS = 0.13;
const STRENGTH = 0.026;
/** The glow is blurry anyway, so it is drawn at a quarter of the resolution. That is a sixteenth of the pixels. */
const DOWNSCALE = 4;
const FADE_OUT = 0.35; // seconds
const FADE_IN = 2.6;

/** The glow of stars too faint to see one by one: wide, dim sprites that follow a galaxy. */
export class HazeField {
  /** Lays the finished glow over the frame. Goes in the main scene. */
  readonly overlay: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly scene = new Scene();
  private readonly geometry = new BufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    depthBuffer: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  });
  private readonly positions = new BufferAttribute(new Float32Array(COUNT * 3), 3);
  private readonly tints = new BufferAttribute(new Uint8Array(COUNT * 4), 4, true);
  private fade = 0;
  private next: PointModel | null = null;
  private hasModel = false;

  constructor() {
    this.geometry.setAttribute('position', this.positions);
    this.geometry.setAttribute('tint', this.tints);
    this.material = new ShaderMaterial({
      uniforms: { transform: { value: new Matrix4() }, opacity: { value: 0 }, pointSize: { value: 1 } },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const points = new Points(this.geometry, this.material);
    points.frustumCulled = false;
    this.scene.add(points);

    this.overlay = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: { glow: { value: this.target.texture } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: 'uniform sampler2D glow; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(glow, vUv).rgb, 0.); }',
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneFactor,
      }),
    );
    this.overlay.frustumCulled = false;
  }

  /** Fades to the glow of another galaxy. */
  show(model: PointModel): void {
    this.next = model;
  }

  resize(width: number, height: number): void {
    this.target.setSize(Math.ceil(width / DOWNSCALE), Math.ceil(height / DOWNSCALE));
  }

  /** `strength` is how much of the galaxy is on screen, 0 to 1. */
  render(
    renderer: WebGLRenderer,
    camera: PerspectiveCamera,
    { transform, strength, pointSize, dt }: { transform: Matrix4; strength: number; pointSize: number; dt: number },
  ): void {
    if (this.next) {
      this.fade = this.hasModel ? this.fade - dt / FADE_OUT : 0;
      if (this.fade <= 0) {
        this.fade = 0;
        this.load(this.next);
        this.next = null;
      }
    } else {
      this.fade = Math.min(1, this.fade + dt / FADE_IN);
    }
    const opacity = strength ** 3 * this.fade ** 2;
    this.overlay.visible = this.hasModel && opacity > 0.01;
    if (!this.overlay.visible) return;
    const { uniforms } = this.material;
    (uniforms.transform!.value as Matrix4).copy(transform);
    uniforms.opacity!.value = opacity * STRENGTH;
    uniforms.pointSize!.value = (pointSize * 58) / DOWNSCALE;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(null);
  }

  /** Goes straight to full strength. Used when motion is reduced. */
  settle(): void {
    if (this.next) this.load(this.next);
    this.next = null;
    this.fade = 1;
  }

  dispose(): void {
    this.target.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.overlay.geometry.dispose();
    this.overlay.material.dispose();
  }

  private load({ positions, colors }: PointModel): void {
    const random = new Random(5);
    const unit = POSITION_RANGE / 32767;
    const total = positions.length / 4;
    let placed = 0;
    for (let tries = 0; placed < COUNT && tries < COUNT * 8; tries++) {
      const i = ((random.next() * total) | 0) * 4;
      const x = positions[i]! * unit;
      const z = positions[i + 2]! * unit;
      if (positions[i + 3]! * unit < MIN_BRIGHTNESS || Math.hypot(x, z) > MAX_RADIUS) continue;
      this.positions.setXYZ(placed, x, positions[i + 1]! * unit, z);
      this.tints.setXYZW(placed, colors[i]! / 255, colors[i + 1]! / 255, colors[i + 2]! / 255, Behavior.still);
      placed++;
    }
    this.geometry.setDrawRange(0, placed);
    this.positions.needsUpdate = true;
    this.tints.needsUpdate = true;
    this.hasModel = true;
  }
}
