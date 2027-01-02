import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inPicture, onGlobe } from './pose';
import { JOINTS, LENGTH, Tail } from './tail';

const file = readFileSync('src/scene/data/tail-moves.bin');
const tail = new Tail(new Int16Array(new Uint8Array(file).buffer));

describe('the cat', () => {
  it('finds a point of its pictures again on the globe', () => {
    for (const [x, y] of [[0, 400], [400, 378], [700, 150]] as const) {
      const [backX, backY] = inPicture(onGlobe([x, y]));
      expect(backX).toBeCloseTo(x, 3);
      expect(backY).toBeCloseTo(y, 3);
    }
  });

  it('keeps its tail in one piece and never jerks it', () => {
    let previous: Float32Array | null = null;
    for (let t = 0; t < 120; t += 1 / 60) {
      tail.bend(t, false);
      const { spine } = tail;
      for (let i = 3; i <= JOINTS * 3; i += 3) {
        expect(Math.hypot(spine[i]! - spine[i - 3]!, spine[i + 1]! - spine[i - 2]!)).toBeCloseTo(LENGTH / JOINTS, 2);
        if (previous) expect(Math.hypot(spine[i]! - previous[i]!, spine[i + 1]! - previous[i + 1]!)).toBeLessThan(30);
      }
      previous = spine.slice();
    }
  });

  it('lets its tail hang still when nothing should move', () => {
    tail.bend(10, true);
    const before = tail.spine.slice();
    tail.bend(20, true);
    expect(tail.spine).toEqual(before);
  });
});
