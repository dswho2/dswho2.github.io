import { describe, expect, it } from 'vitest';
import { Floating } from './Floating';
import { Water } from './water';

const SCALE = 0.3;

function sail(seconds: number, each: (floating: Floating, water: Water) => void) {
  const water = new Water();
  const floating = new Floating(water);
  for (let i = 1; i < seconds * 60; i++) {
    water.step(i / 60);
    floating.step(1, 1, { x: 0.2, z: 0 }, 0, SCALE, 1 / 60);
    each(floating, water);
  }
}

describe('floating', () => {
  it('stays at the height of the water', () => {
    sail(120, ({ heave }, water) => expect(Math.abs(heave.value - water.height(1, 1))).toBeLessThan(0.1));
  });

  it('rocks, but never tips over or turns its narrow end to the viewer', () => {
    let most = 0;
    sail(120, ({ pitch, roll, heading }) => {
      most = Math.max(most, Math.abs(roll.value));
      expect(Math.abs(pitch.value)).toBeLessThan(0.9);
      expect(Math.abs(roll.value)).toBeLessThan(0.9);
      expect(Math.abs(Math.cos(heading))).toBeGreaterThan(0.35);
    });
    expect(most).toBeGreaterThan(0.1);
  });

  it('lies on the water at once when time stands still', () => {
    const water = new Water();
    water.step(8);
    const floating = new Floating(water);
    floating.step(0, 0, { x: 0, z: 0 }, null, SCALE, 0);
    expect(floating.heave.value).toBeCloseTo(water.height(0, 0), 1);
  });
});
