import { describe, expect, it } from 'vitest';
import { QualityGovernor } from './QualityGovernor';
import { ScrollMap } from './ScrollMap';
import { Turntable } from './Turntable';

describe('ScrollMap', () => {
  // Screens of 100: a hero, a long pinned section and a short last one.
  const map = new ScrollMap([{ top: 0, height: 135 }, { top: 135, height: 300 }, { top: 435, height: 108 }], 100, 543);

  it('starts on the first section and ends on the last', () => {
    expect(map.locate(0)).toEqual({ index: 0, progress: 0 });
    expect(map.locate(443)).toEqual({ index: 1, progress: 1 });
  });

  it('holds still while a long section has the screen', () => {
    for (const scroll of [135, 200, 335]) expect(map.locate(scroll)).toEqual({ index: 1, progress: 0 });
  });

  it('moves forward only', () => {
    let previous = 0;
    for (let scroll = 0; scroll <= 443; scroll++) {
      const { index, progress } = map.locate(scroll);
      expect(index + progress).toBeGreaterThanOrEqual(previous);
      previous = index + progress;
    }
  });
});

describe('Turntable', () => {
  it('coasts after a throw and comes to rest where it said it would', () => {
    const table = new Turntable();
    table.hold();
    for (let i = 0; i < 10; i++) table.move(0.03, 0, 1 / 60);
    table.release();
    const expected = table.restingX;
    for (let i = 0; i < 2000; i++) table.step(1 / 240);
    expect(table.x).toBeCloseTo(expected, 1);
  });

  it('does not coast when the pointer paused before letting go', () => {
    const table = new Turntable();
    table.hold();
    table.move(0.1, 0, 1 / 60);
    for (let i = 0; i < 10; i++) table.step(1 / 60);
    table.release();
    expect(table.speedX).toBe(0);
  });

  it('stops at its tilt limits', () => {
    const table = new Turntable([-1, 1]);
    table.move(0, 5, 1 / 60);
    expect(table.targetY).toBe(1);
  });
});

describe('QualityGovernor', () => {
  const run = (governor: QualityGovernor, frame: number, seconds: number) => {
    let changes = 0;
    for (let t = 0; t < seconds; t += frame) if (governor.sample(frame)) changes++;
    return changes;
  };

  it('leaves fast machines alone', () => {
    expect(run(new QualityGovernor(2), 1 / 60, 30)).toBe(0);
  });

  it('steps down while frames run late, and stops at the lowest level', () => {
    const governor = new QualityGovernor(2);
    expect(run(governor, 1 / 25, 60)).toBe(4);
    expect(governor.quality.share).toBeLessThan(1);
  });

  it('skips levels that make no difference on a plain screen', () => {
    const governor = new QualityGovernor(1);
    expect(governor.quality).toEqual({ pixelRatio: 1, share: 1 });
  });
});
