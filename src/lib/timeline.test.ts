import { describe, expect, it } from 'vitest';
import type { Job } from '../content/types';
import { CANYON_DISTANCE, CANYON_REST, canyonSectionScreens, screensPerUnit } from './framing';
import { buildTimeline, decimalYear, formatDates, stratumAt, UNITS_PER_YEAR } from './timeline';

const job = (start: Job['start'], end?: Job['end']): Job => ({ company: start, role: '', summary: '', start, end });

describe('formatDates', () => {
  it('leaves out what does not need repeating', () => {
    expect(formatDates(job('2026-02'))).toBe('Feb 2026 to now');
    expect(formatDates(job('2023-06', '2023-08'))).toBe('Jun to Aug 2023');
    expect(formatDates(job('2024-06', '2026-02'))).toBe('Jun 2024 to Feb 2026');
    expect(formatDates(job('2024-06', '2024-06'))).toBe('Jun 2024');
  });
});

describe('buildTimeline', () => {
  it('sorts jobs newest first, whatever order they are written in', () => {
    const { strata } = buildTimeline([job('2021-09', '2021-12'), job('2026-02'), job('2024-06', '2026-02')], 2027);
    expect(strata.map((s) => s.job.start)).toEqual(['2026-02', '2024-06', '2021-09']);
  });

  it('lets layers meet when one job ends in the month the next begins', () => {
    const { strata } = buildTimeline([job('2026-02'), job('2024-06', '2026-02')], 2027);
    expect(strata[1]!.end).toBe(strata[0]!.start);
    expect(strata.map((s) => s.lane)).toEqual([0, 0]);
  });

  it('gives jobs held at the same time a lane each', () => {
    const { strata } = buildTimeline([job('2024-01'), job('2024-03', '2024-09'), job('2024-05', '2024-11')], 2025);
    expect(new Set(strata.map((s) => s.lane)).size).toBe(3);
  });

  it('grows with the years it covers', () => {
    const short = buildTimeline([job('2026-02')], 2027);
    const long = buildTimeline([job('2026-02'), job('2016-06', '2016-07')], 2027);
    expect(short.travel).toBe(0);
    expect(long.travel).toBeGreaterThan(9);
  });

  it('handles a single job that started this month', () => {
    const today = decimalYear(new Date('2026-02-03'));
    const { strata, years } = buildTimeline([job('2026-02')], today);
    expect(strata[0]!.end).toBeGreaterThan(strata[0]!.start);
    expect(years).toContain(2026);
  });
});

describe('stratumAt', () => {
  const { strata } = buildTimeline([job('2024-01', '2024-12'), job('2020-01', '2020-12')], 2027);

  it('finds the layer at a date, or the nearest one in a gap', () => {
    expect(stratumAt(strata, 2024.5)).toBe(0);
    expect(stratumAt(strata, 2021.5)).toBe(1);
    expect(stratumAt(strata, 2023.5)).toBe(0);
  });
});

describe('canyonSectionScreens', () => {
  it.each(['landscape', 'portrait'] as const)('scrolls the rock one pixel per pixel (%s)', (orientation) => {
    const years = 5;
    const scrollDistance = canyonSectionScreens(years, orientation) - 1 - 2 * CANYON_REST;
    const rockDistance = years * UNITS_PER_YEAR * screensPerUnit(CANYON_DISTANCE[orientation], orientation);
    expect(scrollDistance).toBeCloseTo(rockDistance);
  });
});
