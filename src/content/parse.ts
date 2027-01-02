import type { Job, Link, Month, Profile, Project } from './types';

/**
 * Checks the JSON files in this folder. The build and the admin page share these rules. In the build a mistake stops
 * everything and says where it is, so a typo never goes live.
 */
export interface Issue {
  /** The field with the problem, such as `start` or `links[0].href`. */
  path: string;
  message: string;
}

type Fields = Record<string, unknown>;

/** Reads the fields of one object and collects what is wrong with them. */
class Entry {
  private readonly fields: Fields;
  private readonly path: string;
  private readonly issues: Issue[];

  constructor(value: unknown, path: string, issues: Issue[]) {
    const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
    this.fields = isObject ? (value as Fields) : {};
    this.path = path;
    this.issues = issues;
    if (!isObject) issues.push({ path, message: 'This should be an object.' });
  }

  /** Catches misspelled names, which would otherwise be ignored without a word. */
  allowOnly(...names: string[]): this {
    for (const name of Object.keys(this.fields)) {
      if (!names.includes(name)) this.report(name, `This is not a known field. Use ${names.join(', ')}.`);
    }
    return this;
  }

  text(name: string, hint = 'Write something here.'): string {
    const value = this.fields[name];
    if (typeof value === 'string' && value.trim()) return value;
    this.report(name, hint);
    return '';
  }

  /** Empty text counts as left out. */
  optionalText(name: string): string | undefined {
    const value = this.fields[name];
    return value === undefined || value === null || value === '' ? undefined : this.text(name);
  }

  matching<T extends string>(name: string, pattern: RegExp, hint: string): T {
    const value = this.text(name, hint);
    if (value && !pattern.test(value)) this.report(name, hint);
    return value as T;
  }

  optionalMatching<T extends string>(name: string, pattern: RegExp, hint: string): T | undefined {
    return this.optionalText(name) === undefined ? undefined : this.matching<T>(name, pattern, hint);
  }

  number(name: string, limit: number): number {
    const value = this.fields[name];
    if (typeof value === 'number' && Math.abs(value) <= limit) return value;
    this.report(name, `Use a number between -${limit} and ${limit}.`);
    return 0;
  }

  /** Left out means no. */
  flag(name: string): true | undefined {
    const value = this.fields[name];
    if (value !== undefined && typeof value !== 'boolean') this.report(name, 'Use true or false.');
    return value === true ? true : undefined;
  }

  entry(name: string): Entry {
    return new Entry(this.fields[name], this.at(name), this.issues);
  }

  list<T>(name: string, read: (item: unknown, path: string, issues: Issue[]) => T): T[] {
    const value = this.fields[name];
    if (Array.isArray(value)) return value.map((item, i) => read(item, `${this.at(name)}[${i}]`, this.issues));
    this.report(name, 'This should be a list.');
    return [];
  }

  report(name: string, message: string): void {
    this.issues.push({ path: this.at(name), message });
  }

  private at(name: string): string {
    return this.path ? `${this.path}.${name}` : name;
  }
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_HINT = 'Use a month like 2026-02.';
const WEB_ADDRESS = /^https:\/\/[^\s/]+\.\S+$/;
const PERCENTAGES = /^(100|\d{1,2})% (100|\d{1,2})%$/;
/** A plain file name, so that an entry can never point outside its folder. */
const fileName = (extensions: string) => new RegExp(`^[\\w-][\\w.-]*\\.(${extensions})$`, 'i');

function readJob(value: unknown, path: string, issues: Issue[]): Job {
  const entry = new Entry(value, path, issues).allowOnly('company', 'role', 'start', 'end', 'summary', 'stack', 'hidden');
  const job: Job = {
    company: entry.text('company', 'Give it a name.'),
    role: entry.text('role', 'Say what you did there.'),
    start: entry.matching<Month>('start', MONTH, MONTH_HINT),
    end: entry.optionalMatching<Month>('end', MONTH, MONTH_HINT),
    summary: entry.text('summary', 'Add a short description.'),
    stack: entry.optionalText('stack'),
    hidden: entry.flag('hidden'),
  };
  if (job.end && job.end < job.start) entry.report('end', 'The end is before the start.');
  return job;
}

function readProject(value: unknown, path: string, issues: Issue[]): Project {
  const entry = new Entry(value, path, issues);
  entry.allowOnly('title', 'kind', 'summary', 'stack', 'href', 'image', 'imageFocus', 'hidden');
  return {
    title: entry.text('title', 'Give it a name.'),
    kind: entry.text('kind', 'Say what it is in two or three words.'),
    summary: entry.text('summary', 'Add a short description.'),
    stack: entry.optionalText('stack'),
    href: entry.optionalMatching('href', WEB_ADDRESS, 'Use a full https:// link.'),
    image: entry.optionalMatching('image', fileName('png|jpe?g|webp'), 'Use the name of a PNG, JPEG or WebP file.'),
    imageFocus: entry.optionalMatching('imageFocus', PERCENTAGES, 'Use two percentages like "50% 30%".'),
    hidden: entry.flag('hidden'),
  };
}

function readLink(value: unknown, path: string, issues: Issue[]): Link {
  const entry = new Entry(value, path, issues).allowOnly('label', 'href');
  return {
    label: entry.text('label', 'Give the link a name.'),
    href: entry.matching('href', /^(https:\/\/[^\s/]+\.\S+|mailto:[^\s@]+@\S+\.\S+)$/, 'Use a full https:// or mailto: link.'),
  };
}

function readText(value: unknown, path: string, issues: Issue[]): string {
  if (typeof value === 'string' && value.trim()) return value;
  issues.push({ path, message: 'Write something here.' });
  return '';
}

function readProfile(value: unknown, path: string, issues: Issue[]): Profile {
  const entry = new Entry(value, path, issues);
  entry.allowOnly('name', 'role', 'location', 'coordinates', 'about', 'links', 'resume');
  const coordinates = entry.entry('coordinates').allowOnly('latitude', 'longitude');
  const name = entry.list('name', readText);
  if (name.length === 0) entry.report('name', 'Add at least one line.');
  return {
    name,
    role: entry.text('role'),
    location: entry.text('location'),
    coordinates: { latitude: coordinates.number('latitude', 90), longitude: coordinates.number('longitude', 180) },
    about: entry.text('about', 'Write a sentence or two.'),
    links: entry.list('links', readLink),
    resume: entry.optionalMatching('resume', fileName('pdf'), 'Use the name of a PDF file.'),
  };
}

function readExperience(value: unknown, path: string, issues: Issue[]): Job[] {
  const entry = new Entry(value, path, issues).allowOnly('jobs');
  const jobs = entry.list('jobs', readJob);
  if (!jobs.some(({ hidden }) => !hidden)) entry.report('jobs', 'Show at least one job on the site.');
  return jobs;
}

function readProjects(value: unknown, path: string, issues: Issue[]): Project[] {
  const entry = new Entry(value, path, issues).allowOnly('projects');
  const projects = entry.list('projects', readProject);
  if (!projects.some(({ hidden }) => !hidden)) entry.report('projects', 'Show at least one project on the site.');
  projects.forEach(({ title }, i) => {
    if (title && projects.findIndex((other) => other.title === title) < i) {
      entry.report(`projects[${i}].title`, `There is already a project called "${title}".`);
    }
  });
  return projects;
}

type Reader<T> = (value: unknown, path: string, issues: Issue[]) => T;

/** For the admin page: everything that is wrong, field by field. */
const checkWith =
  (read: Reader<unknown>) =>
  (value: unknown): Issue[] => {
    const issues: Issue[] = [];
    read(value, '', issues);
    return issues;
  };

export const checkExperience = checkWith(readExperience);
export const checkProjects = checkWith(readProjects);
export const checkProfile = checkWith(readProfile);

/** For the build: the content of a file, or an error that lists every mistake in it. */
const parseWith =
  <T>(file: string, read: Reader<T>) =>
  (value: unknown): T => {
    const issues: Issue[] = [];
    const result = read(value, '', issues);
    if (issues.length) throw new Error(`${file} needs fixing.\n${issues.map((i) => `  ${i.path}: ${i.message}`).join('\n')}`);
    return result;
  };

export const parseExperience = parseWith('experience.json', readExperience);
export const parseProjects = parseWith('projects.json', readProjects);
export const parseProfile = parseWith('profile.json', readProfile);
