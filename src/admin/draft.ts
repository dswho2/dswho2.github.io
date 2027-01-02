import { checkExperience, checkProfile, checkProjects, type Issue } from '../content/parse';
import type { Job, Month, Profile, Project } from '../content/types';

/** Entries get an id while they are edited, because everything else about them can change. */
export type Keyed<T> = T & { readonly id: string };
export type ListName = 'jobs' | 'projects';

export interface Draft {
  readonly jobs: readonly Keyed<Job>[];
  readonly projects: readonly Keyed<Project>[];
  readonly profile: Profile;
  /** A new resume that is not in the repository yet. Its name is in the profile. */
  readonly resumeFile: File | null;
}

/** What is open in the editor. */
export type Selection = { list: ListName; id: string } | { list: 'profile' };

export const PROFILE: Selection = { list: 'profile' };
export const PROFILE_TITLE = 'About me, links and resume';
export const KIND: Record<ListName, string> = { jobs: 'job', projects: 'project' };

export const CONTENT_FILES = {
  jobs: 'src/content/experience.json',
  projects: 'src/content/projects.json',
  profile: 'src/content/profile.json',
} as const;
export const IMAGE_FOLDER = 'src/images/projects/';
export const RESUME_FOLDER = 'public/';

const withId = <T>(entry: T): Keyed<T> => ({ ...entry, id: crypto.randomUUID() });
const withoutId = <T>(entry: Keyed<T>) => {
  const { id, ...content } = entry;
  void id;
  return content;
};
const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const openDraft = (jobs: readonly Job[], projects: readonly Project[], profile: Profile): Draft => ({
  jobs: jobs.map(withId),
  projects: projects.map(withId),
  profile,
  resumeFile: null,
});

export const monthOf = (date: Date): Month =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` as Month;

export const newJob = (today: Date): Keyed<Job> => withId({ company: '', role: '', start: monthOf(today), summary: '' });
export const newProject = (): Keyed<Project> => withId({ title: '', kind: '', summary: '' });

export const titleOf = (entry: Job | Project): string => ('company' in entry ? entry.company : entry.title);

/** Newest first, like on the site. */
export const sortJobs = <T extends Job>(jobs: readonly T[]): T[] => {
  const end = (job: Job) => job.end ?? '9999-12';
  return [...jobs].sort((a, b) => end(b).localeCompare(end(a)) || b.start.localeCompare(a.start));
};

/** Replaces an entry, adds it at the top when it is new, or removes it when there is nothing to put in its place. */
export function putEntry(draft: Draft, list: ListName, id: string, entry: Keyed<Job> | Keyed<Project> | null): Draft {
  const entries: readonly (Keyed<Job> | Keyed<Project>)[] = draft[list];
  const isNew = !entries.some((other) => other.id === id);
  const updated = isNew && entry ? [entry, ...entries] : entries.flatMap((other) => (other.id === id ? (entry ?? []) : other));
  return { ...draft, [list]: updated };
}

export function moveProject(draft: Draft, id: string, to: number): Draft {
  const project = draft.projects.find((other) => other.id === id);
  if (!project || to < 0 || to >= draft.projects.length) return draft;
  const projects = draft.projects.filter((other) => other !== project);
  projects.splice(to, 0, project);
  return { ...draft, projects };
}

/** The files as they will be saved. */
export const contentOf = (draft: Draft) => ({
  jobs: { jobs: sortJobs(draft.jobs).map(withoutId) },
  projects: { projects: draft.projects.map(withoutId) },
  profile: draft.profile,
});

/** From the field to what is wrong with it. */
export type FieldErrors = Readonly<Record<string, string>>;

export interface Problems {
  profile: FieldErrors;
  entries: ReadonlyMap<string, FieldErrors>;
  /** About a list as a whole, such as having nothing to show. */
  general: readonly string[];
}

/** Applies the same rules as the build, so that what can be published here also passes there. */
export function findProblems(draft: Draft): Problems {
  const entries = new Map<string, Record<string, string>>();
  const general: string[] = [];
  const sort = (issues: Issue[], list: readonly Keyed<unknown>[]) => {
    for (const { path, message } of issues) {
      const match = /^\w+\[(\d+)\]\.?(.*)$/.exec(path);
      if (!match) {
        general.push(message);
        continue;
      }
      const { id } = list[Number(match[1])]!;
      const fields = entries.get(id) ?? {};
      fields[match[2]!] ??= message;
      entries.set(id, fields);
    }
  };
  sort(checkExperience({ jobs: draft.jobs.map(withoutId) }), draft.jobs);
  sort(checkProjects({ projects: draft.projects.map(withoutId) }), draft.projects);
  const profile: Record<string, string> = {};
  for (const { path, message } of checkProfile(draft.profile)) profile[path] ??= message;
  return { profile, entries, general };
}

export interface Change {
  key: string;
  title: string;
  what: string;
  undo(draft: Draft): Draft;
}

const FIELD_NAMES: Record<string, string> = {
  company: 'name',
  title: 'name',
  role: 'role',
  kind: 'type',
  summary: 'description',
  stack: 'tools',
  start: 'dates',
  end: 'dates',
  href: 'link',
  image: 'picture',
  imageFocus: 'crop',
  about: 'about text',
  links: 'links',
  resume: 'resume',
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function changedFields(before: object, after: object): string[] {
  const [a, b] = [before, after] as [Record<string, unknown>, Record<string, unknown>];
  const names = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((name) => !isSame(a[name], b[name]));
  const described = names.map((name) => {
    if (name === 'hidden') return b.hidden ? 'hidden' : 'shown again';
    if (name === 'resume' && !b.resume) return 'resume removed';
    return FIELD_NAMES[name] ?? name;
  });
  return [...new Set(described)];
}

function changesIn(list: ListName, base: Draft, draft: Draft): Change[] {
  const before: readonly (Keyed<Job> | Keyed<Project>)[] = base[list];
  const after: readonly (Keyed<Job> | Keyed<Project>)[] = draft[list];
  const changes: Change[] = [];
  for (const entry of after) {
    const original = before.find(({ id }) => id === entry.id);
    const describe = (what: string): Change => ({
      key: entry.id,
      title: titleOf(entry) || `Untitled ${KIND[list]}`,
      what,
      undo: (current) => putEntry(current, list, entry.id, original ?? null),
    });
    if (!original) changes.push(describe(`New ${KIND[list]}`));
    else if (!isSame(original, entry)) changes.push(describe(capitalize(changedFields(original, entry).join(', '))));
  }
  before.forEach((entry, i) => {
    if (after.some(({ id }) => id === entry.id)) return;
    changes.push({
      key: entry.id,
      title: titleOf(entry),
      what: `Removed ${KIND[list]}`,
      undo: (current) => {
        const entries: (Keyed<Job> | Keyed<Project>)[] = [...current[list]];
        entries.splice(i, 0, entry);
        return { ...current, [list]: entries };
      },
    });
  });
  return changes;
}

/** Everything that is different from what is published, each with a way back. */
export function findChanges(base: Draft, draft: Draft): Change[] {
  const changes = [...changesIn('jobs', base, draft), ...changesIn('projects', base, draft)];

  const shared = (from: Draft, other: Draft) =>
    from.projects.map(({ id }) => id).filter((id) => other.projects.some((project) => project.id === id));
  if (!isSame(shared(base, draft), shared(draft, base))) {
    const position = (id: string) => base.projects.findIndex((project) => project.id === id);
    changes.push({
      key: 'order',
      title: 'Project order',
      what: 'Moved',
      undo: (current) => ({ ...current, projects: [...current.projects].sort((a, b) => position(a.id) - position(b.id)) }),
    });
  }

  const fields = changedFields(base.profile, draft.profile);
  if (draft.resumeFile && !fields.includes('resume')) fields.push('resume');
  if (fields.length) {
    changes.push({
      key: 'profile',
      title: PROFILE_TITLE,
      what: capitalize(fields.join(', ')),
      undo: (current) => ({ ...current, profile: base.profile, resumeFile: null }),
    });
  }
  return changes;
}

/** The files to write and delete. Pictures that no project uses any more are deleted. */
export function filesToSave(base: Draft, draft: Draft, pictures: ReadonlyMap<string, Blob>): Map<string, string | Blob | null> {
  const files = new Map<string, string | Blob | null>();
  const [before, after] = [contentOf(base), contentOf(draft)];
  for (const part of ['jobs', 'projects', 'profile'] as const) {
    if (!isSame(before[part], after[part])) files.set(CONTENT_FILES[part], `${JSON.stringify(after[part], null, 2)}\n`);
  }

  const imagesOf = ({ projects }: Draft) => new Set(projects.flatMap(({ image }) => image ?? []));
  const [oldImages, newImages] = [imagesOf(base), imagesOf(draft)];
  for (const image of oldImages) if (!newImages.has(image)) files.set(IMAGE_FOLDER + image, null);
  for (const image of newImages) {
    const picture = pictures.get(image);
    if (!oldImages.has(image) && picture) files.set(IMAGE_FOLDER + image, picture);
  }

  const { resume } = base.profile;
  if (resume && resume !== draft.profile.resume) files.set(RESUME_FOLDER + resume, null);
  if (draft.resumeFile && draft.profile.resume) files.set(RESUME_FOLDER + draft.profile.resume, draft.resumeFile);
  return files;
}

export function commitMessage(changes: readonly Change[]): string {
  const lines = changes.map(({ title, what }) => `${title}: ${what.charAt(0).toLowerCase()}${what.slice(1)}`);
  return lines.length === 1 ? lines[0]! : `Update the content of the site\n\n${lines.map((line) => `- ${line}`).join('\n')}`;
}
