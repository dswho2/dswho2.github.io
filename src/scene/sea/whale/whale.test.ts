import { describe, expect, it } from 'vitest';
import { LANDS, poseAt, STEPS } from './motion';
import { buildWhale } from './shape';

describe('the whale', () => {
  it('moves without a jump', () => {
    const step = 1 / 60;
    let previous = poseAt(-0.45);
    for (let t = -0.45 + step; t < LANDS + 1.5; t += step) {
      const pose = poseAt(t);
      for (let i = 0; i <= STEPS; i++) {
        const moved = Math.hypot(pose.spine[i * 4]! - previous.spine[i * 4]!, pose.spine[i * 4 + 1]! - previous.spine[i * 4 + 1]!);
        expect(moved).toBeLessThan(0.03);
      }
      previous = pose;
    }
  });

  it('has a whole skin, and as many dots as asked for', () => {
    const { skin, dots } = buildWhale({ count: 3000 });
    expect(Math.max(...skin.index)).toBe(skin.position.length / 3 - 1);
    expect(Math.abs(dots.position.length / 3 - 3000)).toBeLessThan(10);
    for (const values of [skin.position, skin.normal, dots.position, dots.normal, dots.look]) expect(values.every(Number.isFinite)).toBe(true);
  });
});
