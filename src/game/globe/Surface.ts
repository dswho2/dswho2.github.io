import { CanvasTexture, LinearFilter, Mesh, PlaneGeometry, RedFormat, RepeatWrapping, ShaderMaterial, type Texture } from 'three';
import type { Line } from '../../scene/data/codec';
import type { Atlas } from './Atlas';
import type { GlobeUniforms } from './GlobeMap';
import fragmentShader from './shaders/surface.frag.glsl?raw';
import vertexShader from './shaders/surface.vert.glsl?raw';

const MASK_WIDTH = { large: 4096, small: 2048 };
const SMALL_SCREEN = 800;

/** The ground and the sea. It covers the screen and finds the globe by itself, so it costs the same at every zoom. */
export class Surface {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly textures: Texture[];

  constructor(uniforms: GlobeUniforms, atlas: Atlas, picture: Texture, renderOrder: number) {
    const land = paintLand(atlas, MASK_WIDTH[innerWidth < SMALL_SCREEN ? 'small' : 'large']);
    picture.wrapS = RepeatWrapping;
    // The edge of the map runs down the Pacific, where a smaller version of it would show as a seam.
    picture.generateMipmaps = false;
    picture.minFilter = LinearFilter;
    this.textures = [land, picture];
    const material = new ShaderMaterial({
      uniforms: { ...uniforms, land: { value: land }, picture: { value: picture } },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    for (const texture of this.textures) texture.dispose();
  }
}

/** A flat map, white on land and black on water, from the same lines that are drawn as shores. */
function paintLand({ countries, islands, lakes }: Atlas, width: number): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = width / 2;
  const context = canvas.getContext('2d', { alpha: false })!;
  const scale = width / 360;
  const add = (line: Line, turn = 0) => {
    for (const [i, [longitude, latitude]] of line.entries()) {
      const x = (longitude + turn + 180) * scale;
      const y = (90 - latitude) * scale;
      if (i) context.lineTo(x, y);
      else context.moveTo(x, y);
    }
  };
  const fill = (color: string) => {
    context.fillStyle = color;
    context.fill('evenodd');
    context.beginPath();
  };

  context.beginPath();
  for (const { rings } of countries) {
    for (const { line, west, east } of rings) {
      // A ring that goes around the whole earth never closes, so it is closed along the south pole.
      const isPolar = east - west > 359 && Math.abs(line[0]![0] - line.at(-1)![0]) > 300;
      for (const turn of [0, -360, 360]) {
        if (turn && west + turn > 180) continue;
        if (turn && east + turn < -180) continue;
        add(line, turn);
        if (isPolar) {
          context.lineTo((line.at(-1)![0] + turn + 180) * scale, canvas.height);
          context.lineTo((line[0]![0] + turn + 180) * scale, canvas.height);
        }
        context.closePath();
      }
    }
    fill('#fff');
  }
  // One by one: a single shape with thousands of parts takes half a second.
  for (const line of islands) {
    add(line);
    fill('#fff');
  }
  for (const line of lakes) {
    add(line);
    context.closePath();
  }
  fill('#000');

  const texture = new CanvasTexture(canvas);
  texture.format = RedFormat;
  texture.wrapS = RepeatWrapping;
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  return texture;
}
