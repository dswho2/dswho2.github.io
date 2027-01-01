import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { experience, profile, projects } from '.';
import { checkExperience, checkProfile, parseExperience, parseProjects } from './parse';

const job = { company: 'A', role: 'B', start: '2024-01', summary: 'C' };
const project = { title: 'A', kind: 'B', summary: 'C', href: 'https://example.com' };

describe('the content files', () => {
  it('are valid', () => {
    expect(experience.length).toBeGreaterThan(0);
    expect(projects.length).toBeGreaterThan(0);
  });

  it('only name images that exist', () => {
    for (const { title, image } of projects) {
      const path = new URL(`../images/projects/${image}`, import.meta.url);
      expect(image === undefined || existsSync(path), `${title}: ${image}`).toBe(true);
    }
  });

  it('only name a resume that exists', () => {
    const { resume } = profile;
    expect(!resume || existsSync(new URL(`../../public/${resume}`, import.meta.url)), resume).toBe(true);
  });
});

describe('parsing', () => {
  it('says where a mistake is', () => {
    expect(() => parseExperience({ jobs: [job, { ...job, start: 'June' }] })).toThrow('jobs[1].start: Use a month');
    expect(() => parseExperience({ jobs: [{ ...job, compnay: 'typo' }] })).toThrow('jobs[0].compnay');
    expect(() => parseExperience({ jobs: [{ ...job, end: '2023-12' }] })).toThrow('before the start');
    expect(() => parseProjects({ projects: [project, project] })).toThrow('already a project called "A"');
  });

  it('lists every mistake at once', () => {
    expect(checkExperience({ jobs: [{ start: '2024-13' }] }).map(({ path }) => path)).toEqual([
      'jobs[0].company',
      'jobs[0].role',
      'jobs[0].start',
      'jobs[0].summary',
    ]);
  });

  it('keeps at least one entry on the site', () => {
    expect(() => parseProjects({ projects: [] })).toThrow('at least one');
    expect(() => parseExperience({ jobs: [{ ...job, hidden: true }] })).toThrow('at least one');
  });

  it('only accepts safe links and plain file names', () => {
    for (const href of ['javascript:alert(1)', 'http://example.com', 'https://', '//example.com']) {
      expect(() => parseProjects({ projects: [{ ...project, href }] }), href).toThrow('https://');
    }
    expect(() => parseProjects({ projects: [{ ...project, image: '../../secret.png' }] })).toThrow('image');
    expect(checkProfile({ ...profile, resume: '../x.pdf' })[0]?.path).toBe('resume');
  });

  it('treats empty optional fields as left out', () => {
    expect(parseExperience({ jobs: [{ ...job, end: '' }] })[0]!.end).toBeUndefined();
  });
});
