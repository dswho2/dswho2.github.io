import { describe, expect, it } from 'vitest';
import experience from '../content/experience.json';
import { parseExperience, parseProfile, parseProjects } from '../content/parse';
import profile from '../content/profile.json';
import projects from '../content/projects.json';
import { CONTENT_FILES, filesToSave, findChanges, findProblems, moveProject, newJob, newProject, openDraft, putEntry, commitMessage, type Draft } from './draft';
import { slug } from './files';

const base = openDraft(parseExperience(experience), parseProjects(projects), parseProfile(profile));
const [first, second] = base.projects as [(typeof base.projects)[0], (typeof base.projects)[0]];
const save = (draft: Draft) => Object.fromEntries(filesToSave(base, draft, new Map([['new.webp', new Blob(['x'])]])));

describe('a draft', () => {
  it('has nothing to save at first', () => {
    expect(findChanges(base, base)).toEqual([]);
    expect(save(base)).toEqual({});
    expect(findProblems(base)).toEqual({ profile: {}, entries: new Map(), general: [] });
  });

  it('saves only the file that changed, in a form the build accepts', () => {
    const draft = putEntry(base, 'projects', first.id, { ...first, summary: 'Something <b>else</b>.' });
    expect(findChanges(base, draft).map(({ what }) => what)).toEqual(['Description']);
    const files = save(draft);
    expect(Object.keys(files)).toEqual([CONTENT_FILES.projects]);
    const saved = parseProjects(JSON.parse(files[CONTENT_FILES.projects] as string));
    expect(saved[0]!.summary).toBe('Something <b>else</b>.');
    expect(saved[0]).not.toHaveProperty('id');
  });

  it('takes back every kind of change on its own', () => {
    let draft = putEntry(base, 'projects', first.id, null);
    draft = putEntry(draft, 'projects', second.id, { ...second, title: 'Renamed', hidden: true });
    draft = moveProject(draft, second.id, 4);
    draft = { ...draft, profile: { ...draft.profile, about: 'Hello.', resume: undefined } };
    const job = newJob(new Date('2027-01-15'));
    draft = putEntry(draft, 'jobs', job.id, { ...job, company: 'New place' });
    expect(findChanges(base, draft).map(({ what }) => what)).toEqual([
      'New job',
      'Name, hidden',
      'Removed project',
      'Moved',
      'About text, resume removed',
    ]);
    for (let changes = findChanges(base, draft); changes.length; changes = findChanges(base, draft)) {
      draft = changes.at(-1)!.undo(draft);
    }
    expect(save(draft)).toEqual({});
  });

  it('adds and deletes files with the entries that use them', () => {
    const draft = putEntry(base, 'projects', first.id, { ...first, image: 'new.webp' });
    const files = save({ ...draft, profile: { ...draft.profile, resume: 'New.pdf' }, resumeFile: new File(['%PDF-'], 'New.pdf') });
    expect(files[`src/images/projects/${first.image}`]).toBeNull();
    expect(files['src/images/projects/new.webp']).toBeInstanceOf(Blob);
    expect(files[`public/${base.profile.resume}`]).toBeNull();
    expect(files['public/New.pdf']).toBeInstanceOf(Blob);
  });

  it('notices a new resume with the same name', () => {
    const draft = { ...base, resumeFile: new File(['%PDF-'], 'x') };
    expect(findChanges(base, draft).map(({ what }) => what)).toEqual(['Resume']);
    expect(save(draft)[`public/${base.profile.resume}`]).toBeInstanceOf(Blob);
  });

  it('puts each problem with its field', () => {
    const project = { ...newProject(), href: 'javascript:alert(1)' };
    let draft = putEntry(base, 'projects', project.id, project);
    draft = { ...draft, profile: { ...draft.profile, links: [{ label: 'X', href: 'http://x.com' }] } };
    const { entries, profile: fields } = findProblems(draft);
    expect([...entries.keys()]).toEqual([project.id]);
    expect(Object.keys(entries.get(project.id)!)).toEqual(['title', 'kind', 'summary', 'href']);
    expect(Object.keys(fields)).toEqual(['links[0].href']);
    expect(findProblems({ ...base, jobs: [] }).general).toEqual(['Show at least one job on the site.']);
  });

  it('describes the commit', () => {
    const changes = findChanges(base, moveProject(putEntry(base, 'projects', first.id, { ...first, href: undefined }), second.id, 0));
    expect(commitMessage(changes)).toBe(`Update the content of the site\n\n- ${first.title}: link\n- Project order: moved`);
  });
});

it('makes file names from titles', () => expect(slug('Where’s My Café 2.0?')).toBe('wheres-my-cafe-2-0'));
