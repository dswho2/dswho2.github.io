import { Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import shader from '../shaders/water.glsl?raw';
import { MAX_RINGS, pointerRipple, ring, swell, Water } from './water';

/** Runs a shader function that only uses floats as JavaScript. */
function fromShader(name: string, ...args: number[]): number {
  const [, parameters, body] = new RegExp(`float ${name}\\(([^)]*)\\) \\{([^}]*)\\}`).exec(shader)!;
  const names = parameters!.split(',').map((p) => p.trim().replace('float ', ''));
  const run = new Function('sin', 'cos', 'exp', ...names, body!.replace(/float (\w+) =/g, 'const $1 ='));
  return run(Math.sin, Math.cos, Math.exp, ...args) as number;
}

describe('water', () => {
  const samples = Array.from({ length: 200 }, (_, i) => [((i * 7.13) % 18) - 9, ((i * 3.71) % 18) - 9, (i * 1.37) % 60] as const);

  it('has the same waves as the shader', () => {
    for (const [x, z, t] of samples) {
      expect(swell(x, z, t)).toBeCloseTo(fromShader('swell', x, z, t), 10);
      expect(pointerRipple(Math.abs(x), t)).toBeCloseTo(fromShader('pointerRipple', Math.abs(x), t), 10);
      expect(ring(Math.abs(x), t / 12)).toBeCloseTo(fromShader('ring', Math.abs(x), t / 12), 10);
    }
  });

  it('forgets splashes after a while', () => {
    const water = new Water();
    water.step(1);
    water.disturb(0, 0, 0.5);
    expect(water.height(0, 0)).toBeCloseTo(swell(0, 0, 1) + 0.5);
    water.step(7);
    expect(water.height(0, 0)).toBeCloseTo(swell(0, 0, 7));
  });

  it('drops wake before splashes when there are too many', () => {
    const water = new Water();
    water.disturb(0, 0, 0.5);
    for (let i = 0; i < MAX_RINGS + 5; i++) water.disturb(i, 0, 0.1);
    expect(water.rings).toHaveLength(MAX_RINGS);
    expect(water.rings[0]!.height).toBe(0.5);
  });

  it('finds the spot under the pointer, but nothing above the horizon', () => {
    const water = new Water();
    const spot = water.hit(new Ray(new Vector3(0, 1.25, 8), new Vector3(0, -0.3, -1).normalize()))!;
    expect(spot.x).toBe(0);
    expect(spot.z).toBeLessThan(8);
    expect(water.hit(new Ray(new Vector3(0, 1.25, 8), new Vector3(0, 0.1, -1).normalize()))).toBeNull();
  });
});
