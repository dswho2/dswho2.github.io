import { useEffect, useMemo, useRef, useState } from 'react';
import {
  commitMessage,
  CONTENT_FILES,
  filesToSave,
  findChanges,
  findProblems,
  IMAGE_FOLDER,
  KIND,
  newJob,
  newProject,
  PROFILE,
  putEntry,
  titleOf,
  type Draft,
  type ListName,
  type Selection,
} from './draft';
import { JobForm } from './JobForm';
import { Preview } from './Preview';
import { ProfileForm } from './ProfileForm';
import { ProjectForm } from './ProjectForm';
import type { Repository, Snapshot } from './repository';
import { ReviewDialog } from './ReviewDialog';
import { Sidebar } from './Sidebar';
import { usePictures } from './usePictures';

interface EditorProps {
  repository: Repository;
  /** What is published when the editor opens. */
  snapshot: Snapshot;
  draft: Draft;
  onSignOut(): void;
}

/** The list on the left, a form in the middle and a preview on the right. Nothing is saved until it is published. */
export function Editor({ repository, onSignOut, ...opened }: EditorProps) {
  const [published, setPublished] = useState(opened);
  const [draft, setDraft] = useState(opened.draft);
  const [selection, setSelection] = useState<Selection | null>(PROFILE);
  /** On small screens only one of the three columns is shown. */
  const [view, setView] = useState<'list' | 'form' | 'preview'>('list');
  const [isReviewing, setIsReviewing] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const pictures = usePictures();
  const formRef = useRef<HTMLElement>(null);

  const changes = useMemo(() => findChanges(published.draft, draft), [published, draft]);
  const problems = useMemo(() => findProblems(draft), [draft]);
  const hasChanges = changes.length > 0;

  useEffect(() => {
    if (!hasChanges) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [hasChanges]);

  // Another entry starts at the top, in the column on large screens and on the page on small ones.
  useEffect(() => {
    formRef.current!.scrollTop = 0;
    if (view !== 'list') window.scrollTo(0, 0);
  }, [selection, view]);

  const imageUrl = (name: string) => pictures.urlOf(name) ?? repository.fileUrl(published.snapshot, IMAGE_FOLDER + name);

  const select = (selected: Selection) => {
    setSelection(selected);
    setView('form');
  };
  const add = (list: ListName) => {
    const entry = list === 'jobs' ? newJob(new Date()) : newProject();
    setDraft((current) => putEntry(current, list, entry.id, entry));
    select({ list, id: entry.id });
  };
  const remove = (list: ListName, id: string) => {
    const index = draft[list].findIndex((entry) => entry.id === id);
    const title = titleOf(draft[list][index]!) || `Untitled ${KIND[list]}`;
    const next = draft[list][index + 1] ?? draft[list][index - 1];
    setDraft(putEntry(draft, list, id, null));
    setSelection(next ? { list, id: next.id } : null);
    setView('list');
    setAnnouncement(`${title} removed. You can undo this under Review and publish.`);
  };
  const publish = async () => {
    const files = filesToSave(published.draft, draft, pictures.files);
    const snapshot = await repository.save(published.snapshot, files, Object.values(CONTENT_FILES), commitMessage(changes));
    const saved = { ...draft, resumeFile: null };
    setPublished({ snapshot, draft: saved });
    setDraft(saved);
    return snapshot.commit;
  };

  const isNew = (list: ListName, id: string) => !published.draft[list].some((entry) => entry.id === id);

  const renderForm = () => {
    if (!selection) return <h1>Pick something to edit</h1>;
    if (selection.list === 'profile') {
      return <ProfileForm draft={draft} errors={problems.profile} onChange={setDraft} />;
    }
    const { list, id } = selection;
    const common = {
      errors: problems.entries.get(id) ?? {},
      isNew: isNew(list, id),
      onDelete: () => remove(list, id),
    };
    if (list === 'jobs') {
      const job = draft.jobs.find((entry) => entry.id === id);
      return job && <JobForm key={id} {...common} job={job} onChange={(entry) => setDraft(putEntry(draft, list, id, entry))} />;
    }
    const project = draft.projects.find((entry) => entry.id === id);
    return (
      project && (
        <ProjectForm
          key={id}
          {...common}
          project={project}
          imageUrl={imageUrl}
          onPicture={pictures.add}
          onChange={(fields) => setDraft((current) => {
            const latest = current.projects.find((entry) => entry.id === id);
            return latest ? putEntry(current, list, id, { ...latest, ...fields }) : current;
          })}
        />
      )
    );
  };

  return (
    <div className="editor" data-view={view}>
      <Sidebar
        draft={draft}
        published={published.draft}
        problems={problems}
        changeCount={changes.length}
        selection={selection}
        imageUrl={imageUrl}
        onSelect={select}
        onAdd={add}
        onChange={setDraft}
        onReview={() => setIsReviewing(true)}
        onSignOut={() => {
          if (!hasChanges || confirm('Sign out and lose what is not published yet?')) onSignOut();
        }}
      />
      <main ref={formRef} className="form">
        <button type="button" className="quiet back" onClick={() => setView('list')}>
          Back to the list
        </button>
        {renderForm()}
      </main>
      <Preview draft={draft} selection={selection} imageUrl={imageUrl} />
      <div className="tabs">
        <button type="button" className="button" onClick={() => setView(view === 'preview' ? 'form' : 'preview')}>
          {view === 'preview' ? 'Back to editing' : 'Preview'}
        </button>
      </div>
      {isReviewing && (
        <ReviewDialog
          changes={changes}
          canPublish={Object.keys(problems.profile).length + problems.entries.size + problems.general.length === 0}
          onUndo={(change) => {
            const undone = change.undo(draft);
            setDraft(undone);
            if (selection && selection.list !== 'profile' && !undone[selection.list].some(({ id }) => id === selection.id)) {
              setSelection(PROFILE);
            }
          }}
          publish={publish}
          findRun={(commit) => repository.findRun(commit)}
          onClose={() => setIsReviewing(false)}
        />
      )}
      <p className="visually-hidden" role="status">
        {announcement}
      </p>
    </div>
  );
}
