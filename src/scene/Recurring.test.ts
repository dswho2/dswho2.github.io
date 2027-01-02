import { describe, expect, it } from 'vitest';
import { Recurring } from './Recurring';

/** Steps through the seconds, and lists those in which it happened. */
const run = (recurring: Recurring, seconds: number, isFree: (second: number) => boolean = () => true) =>
  Array.from({ length: seconds }, (_, i) => i).filter((i) => recurring.step(1, isFree(i)));

describe('Recurring', () => {
  it('happens again and again, within its limits', () => {
    const times = run(new Recurring([10, 15], [30, 40]), 1000);
    expect(times[0]).toBeGreaterThanOrEqual(9);
    expect(times[0]).toBeLessThanOrEqual(15);
    for (let i = 1; i < times.length; i++) {
      expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(30);
      expect(times[i]! - times[i - 1]!).toBeLessThanOrEqual(41);
    }
  });

  it('waits for a free moment', () => {
    expect(run(new Recurring([10, 15], [30, 40]), 51, (i) => i >= 50)).toEqual([50]);
  });
});
