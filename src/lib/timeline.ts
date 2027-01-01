import type { Job, Month } from '../content/types';

/** World height of one year of rock. */
export const UNITS_PER_YEAR = 3.2;

/** A job placed on the time axis. Times are decimal years. */
export interface Stratum {
  job: Job;
  start: number;
  end: number;
  middle: number;
  /** 0 normally. Jobs held at the same time step sideways, so their bars sit next to each other. */
  lane: number;
}

export interface Timeline {
  /** Newest first. */
  strata: Stratum[];
  bottom: number;
  top: number;
  /** Every January inside the range. */
  years: number[];
  /** The date in view when the section begins: the middle of the newest job. */
  firstStop: number;
  /** Years travelled from the first stop to the last. */
  travel: number;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseMonth(month: Month): { year: number; index: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  const index = Number(match?.[2]) - 1;
  if (!match || index < 0 || index > 11) throw new Error(`"${month}" is not a month. Write it like 2026-02.`);
  return { year: Number(match[1]), index };
}

const startOf = (month: Month): number => {
  const { year, index } = parseMonth(month);
  return year + index / 12;
};

/** 'Feb 2026 to now', 'Jun to Aug 2023' or 'Jun 2024 to Feb 2026'. */
export function formatDates({ start, end }: Pick<Job, 'start' | 'end'>): string {
  const from = parseMonth(start);
  const first = `${MONTH_NAMES[from.index]} ${from.year}`;
  if (!end) return `${first} to now`;
  if (end === start) return first;
  const to = parseMonth(end);
  const last = `${MONTH_NAMES[to.index]} ${to.year}`;
  return from.year === to.year ? `${MONTH_NAMES[from.index]} to ${last}` : `${first} to ${last}`;
}

export const decimalYear = (date: Date): number =>
  date.getUTCFullYear() + date.getUTCMonth() / 12 + date.getUTCDate() / 365;

export function buildTimeline(jobs: readonly Job[], today: number): Timeline {
  if (jobs.length === 0) throw new Error('The timeline needs at least one job.');
  const strata = jobs
    .map((job): Stratum => {
      const start = startOf(job.start);
      if (job.end && job.end < job.start) throw new Error(`${job.company} ends before it starts.`);
      // The last month counts as worked, so a job from June to August is three months tall.
      let end = job.end ? startOf(job.end) + 1 / 12 : Math.max(today, start + 1 / 12);
      // When one job ends in the month another begins, the layers meet instead of overlapping.
      if (job.end && jobs.some((other) => other !== job && other.start === job.end) && job.end !== job.start) {
        end = startOf(job.end);
      }
      return { job, start, end, middle: (start + end) / 2, lane: 0 };
    })
    .sort((a, b) => b.end - a.end || b.start - a.start);

  strata.forEach((stratum, i) => {
    const taken = strata
      .slice(0, i)
      .filter((other) => other.start < stratum.end - 1e-6 && stratum.start < other.end - 1e-6)
      .map((other) => other.lane);
    while (taken.includes(stratum.lane)) stratum.lane++;
  });

  const top = Math.max(...strata.map((s) => s.end));
  const bottom = Math.floor((Math.min(...strata.map((s) => s.start)) - 0.15) * 2) / 2;
  const years: number[] = [];
  for (let year = Math.ceil(bottom); year <= top; year++) years.push(year);

  const middles = strata.map((s) => s.middle);
  const firstStop = Math.max(...middles);
  return { strata, bottom, top, years, firstStop, travel: firstStop - Math.min(...middles) };
}

/** Which layer a date falls in, or the closest one when it falls between two. */
export function stratumAt(strata: readonly Stratum[], year: number): number {
  const distance = (s: Stratum) => Math.max(0, year - s.end, s.start - year);
  let best = 0;
  strata.forEach((stratum, i) => {
    const gain = distance(strata[best]!) - distance(stratum);
    // When jobs overlap, the one whose middle is closest wins, so each gets its turn.
    const closer = Math.abs(year - stratum.middle) < Math.abs(year - strata[best]!.middle);
    if (gain > 1e-6 || (gain > -1e-6 && closer)) best = i;
  });
  return best;
}
