import type { Job, Link, Month, Profile, Project } from './types';

/**
 * Checks the JSON files in this folder. A mistake stops the build and says where it is, so a typo never goes live.
 */

type Fields = Record<string, unknown>;

/** One object from a file, and the path that error messages point at. */
class Entry {
  private readonly fields: Fields;
  private readonly path: string;

  constructor(value: unknown, path: string) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${path} should be an object.`);
    this.fields = value as Fields;
    this.path = path;
  }

  /** Catches misspelled names, which would otherwise be ignored without a word. */
  allowOnly(...names: string[]): this {
    const unknown = Object.keys(this.fields).filter((name) => !names.includes(name));
    if (unknown.length) this.fail(unknown[0]!, `is not a known field. Use ${names.join(', ')}`);
    return this;
  }

  text(name: string): string {
    const value = this.fields[name];
    if (typeof value !== 'string' || !value.trim()) return this.fail(name, 'should be text');
    return value;
  }

  /** Empty text counts as left out. */
  optionalText(name: string): string | undefined {
    const value = this.fields[name];
    return value === undefined || value === null || value === '' ? undefined : this.text(name);
  }

  matching<T extends string>(name: string, pattern: RegExp, hint: string): T {
    const value = this.text(name);
    return pattern.test(value) ? (value as T) : this.fail(name, `should be ${hint}`);
  }

  optionalMatching<T extends string>(name: string, pattern: RegExp, hint: string): T | undefined {
    return this.optionalText(name) === undefined ? undefined : this.matching<T>(name, pattern, hint);
  }

  number(name: string, limit: number): number {
    const value = this.fields[name];
    if (typeof value !== 'number' || Math.abs(value) > limit) return this.fail(name, `should be a number up to ${limit}`);
    return value;
  }

  entry(name: string): Entry {
    return new Entry(this.fields[name], `${this.path}.${name}`);
  }

  list<T>(name: string, parse: (item: unknown, path: string) => T): T[] {
    const value = this.fields[name];
    if (!Array.isArray(value) || value.length === 0) return this.fail(name, 'should be a list with at least one item');
    return value.map((item, i) => parse(item, `${this.path}.${name}[${i}]`));
  }

  fail(name: string, problem: string): never {
    throw new Error(`${this.path}.${name} ${problem}.`);
  }
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_HINT = 'a month like 2026-02';
const WEB_ADDRESS = /^https?:\/\/\S+$/;

function parseJob(value: unknown, path: string): Job {
  const entry = new Entry(value, path).allowOnly('company', 'role', 'start', 'end', 'summary');
  const job: Job = {
    company: entry.text('company'),
    role: entry.text('role'),
    start: entry.matching<Month>('start', MONTH, MONTH_HINT),
    end: entry.optionalMatching<Month>('end', MONTH, MONTH_HINT),
    summary: entry.text('summary'),
  };
  if (job.end && job.end < job.start) entry.fail('end', 'is before the start');
  return job;
}

function parseProject(value: unknown, path: string): Project {
  const entry = new Entry(value, path).allowOnly('title', 'kind', 'summary', 'href', 'image', 'imageFocus');
  return {
    title: entry.text('title'),
    kind: entry.text('kind'),
    summary: entry.text('summary'),
    href: entry.matching('href', WEB_ADDRESS, 'a full web address'),
    image: entry.optionalText('image'),
    imageFocus: entry.optionalMatching('imageFocus', /^\d+% \d+%$/, 'two percentages like "50% 30%"'),
  };
}

function parseLink(value: unknown, path: string): Link {
  const entry = new Entry(value, path).allowOnly('label', 'href');
  return {
    label: entry.text('label'),
    href: entry.matching('href', /^(https?:\/\/\S+|mailto:\S+@\S+|[\w-][\w./-]*)$/, 'a web address, mailto: or a file in public/'),
  };
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${path} should be text.`);
  return value;
}

export const parseExperience = (file: unknown): Job[] =>
  new Entry(file, 'experience.json').allowOnly('jobs').list('jobs', parseJob);

export function parseProjects(file: unknown): Project[] {
  const projects = new Entry(file, 'projects.json').allowOnly('projects').list('projects', parseProject);
  const titles = projects.map(({ title }) => title);
  const repeated = titles.find((title, i) => titles.indexOf(title) !== i);
  if (repeated) throw new Error(`projects.json has two projects called "${repeated}".`);
  return projects;
}

export function parseProfile(file: unknown): Profile {
  const entry = new Entry(file, 'profile.json').allowOnly('name', 'role', 'location', 'coordinates', 'about', 'links');
  const coordinates = entry.entry('coordinates').allowOnly('latitude', 'longitude');
  return {
    name: entry.list('name', text),
    role: entry.text('role'),
    location: entry.text('location'),
    coordinates: { latitude: coordinates.number('latitude', 90), longitude: coordinates.number('longitude', 180) },
    about: entry.text('about'),
    links: entry.list('links', parseLink),
  };
}
