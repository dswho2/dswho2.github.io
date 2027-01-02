import { expect, test } from 'vitest';
import { segment } from './segment';

test.each([
  [{ x: 100, y: 0 }, { x: 100, y: 500 }],
  [{ x: 100, y: 20 }, { x: 112, y: 900 }],
  [{ x: 100, y: 20 }, { x: 80, y: -300 }],
])('a line hung at %o and turned by its lean ends at %o', (from, to) => {
  const { length, lean } = segment(from, to);
  // What CSS does to a point `length` below the spot it turns around.
  expect(from.x - Math.sin(lean) * length).toBeCloseTo(to.x);
  expect(from.y + Math.cos(lean) * length).toBeCloseTo(to.y);
});
