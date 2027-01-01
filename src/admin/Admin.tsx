import { useEffect, useState } from 'react';
import { parseExperience, parseProfile, parseProjects } from '../content/parse';
import { CONTENT_FILES, openDraft, type Draft } from './draft';
import { Editor } from './Editor';
import { Repository, type Snapshot } from './repository';
import { SignIn } from './SignIn';

/** The token is only kept in this tab, and forgotten when it closes. */
const TOKEN_KEY = 'github-token';

interface Session {
  repository: Repository;
  snapshot: Snapshot;
  draft: Draft;
}

async function openSession(token: string): Promise<Session> {
  const repository = new Repository(token);
  const snapshot = await repository.load();
  const read = async (path: string): Promise<unknown> => JSON.parse(await repository.readText(snapshot, path));
  const [jobs, projects, profile] = await Promise.all([
    read(CONTENT_FILES.jobs),
    read(CONTENT_FILES.projects),
    read(CONTENT_FILES.profile),
  ]);
  return { repository, snapshot, draft: openDraft(parseExperience(jobs), parseProjects(projects), parseProfile(profile)) };
}

export function Admin() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    let isCurrent = true;
    openSession(token).then(
      (opened) => {
        if (!isCurrent) return;
        sessionStorage.setItem(TOKEN_KEY, token);
        setSession(opened);
      },
      (reason: unknown) => {
        if (!isCurrent) return;
        sessionStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setError(reason instanceof Error ? reason.message : String(reason));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [token]);

  if (session) {
    const signOut = () => {
      sessionStorage.removeItem(TOKEN_KEY);
      setSession(null);
      setToken(null);
    };
    return <Editor {...session} onSignOut={signOut} />;
  }
  const signIn = (entered: string) => {
    setError('');
    setToken(entered);
  };
  return <SignIn isBusy={token !== null} error={error} onSignIn={signIn} />;
}
