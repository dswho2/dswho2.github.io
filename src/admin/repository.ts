import { toBase64 } from './files';

/** What the admin page edits. Changing this is all it takes to move to another repository. */
export const REPOSITORY = { owner: 'dswho2', name: 'dswho2.github.io', branch: 'main' } as const;
const WORKFLOW = 'site.yml';
const API = `https://api.github.com/repos/${REPOSITORY.owner}/${REPOSITORY.name}`;

/** Opens GitHub's form for a new token with everything filled in except the repository, which cannot be. */
export const NEW_TOKEN_URL = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: 'Edit my site',
  description: `For the admin page of ${REPOSITORY.name}`,
  target_name: REPOSITORY.owner,
  expires_in: '90',
  contents: 'write',
  actions: 'read',
}).toString()}`;

/** Where GitHub shows the checks and the publishing. */
export const RUNS_URL = `https://github.com/${REPOSITORY.owner}/${REPOSITORY.name}/actions`;

/** The state of the repository that the edits are based on. */
export interface Snapshot {
  commit: string;
  /** From path to a fingerprint of the content. */
  files: ReadonlyMap<string, string>;
}

/** New content for a path, or null to delete the file. */
export type FileChanges = ReadonlyMap<string, string | Blob | null>;

export interface Run {
  url: string;
  checks: 'running' | 'passed' | 'failed';
  deployment: 'waiting' | 'running' | 'done' | 'failed';
}

/** An error whose message is written for the person at the screen. */
export class RepositoryError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function explain(status: number, isRateLimited: boolean): string {
  if (isRateLimited) return 'GitHub is getting too many requests. Wait a few minutes and try again.';
  if (status === 401) return 'GitHub doesn’t know this token. It may have expired.';
  if (status === 403) return 'This token can’t change the repository. It needs read and write access to Contents.';
  if (status === 404) return `This token can’t see ${REPOSITORY.owner}/${REPOSITORY.name}.`;
  if (status >= 500) return 'GitHub has a problem right now. Try again in a few minutes.';
  return `GitHub refused this (error ${status}).`;
}

interface TreeEntry {
  path: string;
  type: string;
  sha: string;
}

interface Job {
  name: string;
  status: string;
  conclusion: string | null;
}

/** The few GitHub calls that the admin page needs. */
export class Repository {
  private readonly token: string;

  constructor(token: string) {
    this.token = token;
  }

  async load(): Promise<Snapshot> {
    const repository = await this.get<{ permissions?: { push: boolean } }>('');
    if (!repository.permissions?.push) throw new RepositoryError(explain(403, false), 403);
    return this.snapshot(await this.latestCommit());
  }

  async readText(snapshot: Snapshot, path: string): Promise<string> {
    const response = await this.request(`/contents/${path}?ref=${snapshot.commit}`, {
      headers: { Accept: 'application/vnd.github.raw+json' },
    });
    return response.text();
  }

  /** The address of a file as it was in a snapshot. The repository is public. */
  fileUrl(snapshot: Snapshot, path: string): string {
    return `https://raw.githubusercontent.com/${REPOSITORY.owner}/${REPOSITORY.name}/${snapshot.commit}/${path}`;
  }

  /**
   * Saves all changes in one commit. Work that reached the branch in the meantime is kept, unless it touched the files
   * in `guarded`: then nothing is saved, because one of the two edits would be lost.
   */
  async save(base: Snapshot, changes: FileChanges, guarded: readonly string[], message: string): Promise<Snapshot> {
    const commit = await this.latestCommit();
    const latest = commit === base.commit ? base : await this.snapshot(commit);
    if (guarded.some((path) => latest.files.get(path) !== base.files.get(path))) {
      throw new RepositoryError('The content was changed somewhere else since you opened this page. Reload to get the new version, then make your changes again.', 409);
    }

    const entries = await Promise.all(
      [...changes]
        .filter(([path, content]) => content !== null || latest.files.has(path))
        .map(async ([path, content]) => {
          const file = { path, mode: '100644', type: 'blob' };
          if (typeof content === 'string') return { ...file, content };
          if (content === null) return { ...file, sha: null };
          const blob = await this.post<{ sha: string }>('/git/blobs', { content: await toBase64(content), encoding: 'base64' });
          return { ...file, sha: blob.sha };
        }),
    );
    const { tree } = await this.get<{ tree: { sha: string } }>(`/git/commits/${commit}`);
    const newTree = await this.post<{ sha: string }>('/git/trees', { base_tree: tree.sha, tree: entries });
    // Without an author, GitHub uses the owner of the token.
    const saved = await this.post<{ sha: string }>('/git/commits', { message, tree: newTree.sha, parents: [commit] });
    try {
      await this.request(`/git/refs/heads/${REPOSITORY.branch}`, {
        method: 'PATCH',
        body: JSON.stringify({ sha: saved.sha, force: false }),
      });
    } catch (error) {
      if (error instanceof RepositoryError && error.status === 422) {
        throw new RepositoryError('Something else was saved at the same moment. Try again.', 422);
      }
      throw error;
    }
    return this.snapshot(saved.sha);
  }

  /** How far the site is with publishing a commit, or null when it has not started. */
  async findRun(commit: string): Promise<Run | null> {
    const query = `head_sha=${commit}&event=push&per_page=1`;
    const { workflow_runs: runs } = await this.get<{ workflow_runs: { id: number; html_url: string }[] }>(
      `/actions/workflows/${WORKFLOW}/runs?${query}`,
    );
    const run = runs[0];
    if (!run) return null;
    const { jobs } = await this.get<{ jobs: Job[] }>(`/actions/runs/${run.id}/jobs`);
    const stateOf = (name: string) => {
      const job = jobs.find((candidate) => candidate.name === name);
      if (job?.status !== 'completed') return job?.status === 'in_progress' ? 'running' : 'waiting';
      return job.conclusion === 'success' ? 'done' : 'failed';
    };
    const checks = stateOf('check');
    return {
      url: run.html_url,
      checks: checks === 'done' ? 'passed' : checks === 'failed' ? 'failed' : 'running',
      deployment: stateOf('deploy'),
    };
  }

  private async latestCommit(): Promise<string> {
    const { object } = await this.get<{ object: { sha: string } }>(`/git/ref/heads/${REPOSITORY.branch}`);
    return object.sha;
  }

  private async snapshot(commit: string): Promise<Snapshot> {
    const { tree } = await this.get<{ tree: TreeEntry[] }>(`/git/trees/${commit}?recursive=1`);
    return { commit, files: new Map(tree.filter(({ type }) => type === 'blob').map(({ path, sha }) => [path, sha])) };
  }

  private async get<T>(path: string): Promise<T> {
    return (await this.request(path)).json() as Promise<T>;
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    return (await this.request(path, { method: 'POST', body: JSON.stringify(body) })).json() as Promise<T>;
  }

  private async request(path: string, { headers, ...init }: RequestInit = {}): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(API + path, {
        ...init,
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...headers,
        },
      });
    } catch {
      throw new RepositoryError('GitHub can’t be reached. Check your connection and try again.', 0);
    }
    if (response.ok) return response;
    const isRateLimited = response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0';
    throw new RepositoryError(explain(response.status, isRateLimited), response.status);
  }
}
