import { describe, expect, it } from 'vitest';
import { LENS } from './constants';
import { bendLight, createInverseLens } from './lens';

describe('the lens of the black hole', () => {
  const { data, distances, angles } = bendLight();
  const distanceOf = createInverseLens();

  it('finds a lamp again from where its light appears', () => {
    for (const a of [20, 50, 90]) {
      for (const d of [8, 30, 55]) {
        const distance = LENS.nearest + ((LENS.farthest - LENS.nearest) * (d + 0.5)) / distances;
        const width = data[a * distances + d]!;
        expect(distanceOf(width, ((a + 0.5) / angles) * Math.PI * 2) / distance).toBeCloseTo(1, 1);
      }
    }
  });

  it('shows a lamp behind the hole outside of the shadow', () => {
    const behind = data.subarray((angles / 2) * distances, (angles / 2 + 1) * distances);
    expect(Math.min(...behind)).toBeGreaterThan(Math.sqrt(27));
  });
});
