import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { experience, profile, projects } from '.';
import { parseExperience, parseProjects } from './parse';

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

  it('only link to files that exist', () => {
    for (const { href } of profile.links.filter((link) => !/^(https?|mailto):/.test(link.href))) {
      expect(existsSync(new URL(`../../public/${href}`, import.meta.url)), href).toBe(true);
    }
  });
});

describe('parsing', () => {
  it('says where a mistake is', () => {
    expect(() => parseExperience({ jobs: [job, { ...job, start: 'June' }] })).toThrow('experience.json.jobs[1].start');
    expect(() => parseExperience({ jobs: [{ ...job, compnay: 'typo' }] })).toThrow('compnay');
    expect(() => parseExperience({ jobs: [{ ...job, end: '2023-12' }] })).toThrow('before the start');
    expect(() => parseProjects({ projects: [] })).toThrow('at least one');
    expect(() => parseProjects({ projects: [project, project] })).toThrow('two projects called "A"');
  });

  it('only accepts web addresses for projects', () => {
    expect(() => parseProjects({ projects: [{ ...project, href: 'javascript:alert(1)' }] })).toThrow('web address');
  });

  it('treats empty optional fields as left out', () => {
    expect(parseExperience({ jobs: [{ ...job, end: '' }] })[0]!.end).toBeUndefined();
  });
});
