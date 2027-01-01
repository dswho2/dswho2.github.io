import { useEffect, useRef, useState } from 'react';
import type { Change } from './draft';
import { RUNS_URL, type Run } from './repository';

const POLL_INTERVAL = 5000; // milliseconds
/** If nothing has started by then, the repository is not set up to publish. */
const START_LIMIT = 60_000;
const PUBLISH_LIMIT = 15 * 60_000;

interface ReviewDialogProps {
  changes: readonly Change[];
  canPublish: boolean;
  onUndo(change: Change): void;
  /** Saves everything and returns the commit. */
  publish(): Promise<string>;
  findRun(commit: string): Promise<Run | null>;
  onClose(): void;
}

type Progress =
  | { step: 'review'; error?: string }
  | { step: 'saving' }
  | { step: 'checking' | 'deploying'; url?: string }
  | { step: 'done' }
  /** The changes are in the repository, but the site did not get them, or nobody knows. */
  | { step: 'stopped'; message: string; url: string };

const pause = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

/** Follows a commit until it is on the site. */
async function* follow(commit: string, findRun: ReviewDialogProps['findRun']): AsyncGenerator<Progress> {
  const startedAt = performance.now();
  const stopped = (message: string, url = RUNS_URL): Progress => ({ step: 'stopped', message, url });
  yield { step: 'checking' };
  for (;;) {
    const waited = performance.now() - startedAt;
    let run: Run | null;
    try {
      run = await findRun(commit);
    } catch {
      yield stopped('Your changes are saved, but GitHub doesn’t say how the publishing is going.');
      return;
    }
    if (run?.checks === 'failed') {
      yield stopped('Your changes are saved, but a check failed. The live site stays as it was.', run.url);
      return;
    }
    if (run?.deployment === 'failed') {
      yield stopped('Your changes are saved and passed the checks, but GitHub could not put them live. The live site stays as it was.', run.url);
      return;
    }
    if (run?.deployment === 'done') {
      yield { step: 'done' };
      return;
    }
    if (run) yield { step: run.checks === 'passed' ? 'deploying' : 'checking', url: run.url };
    else if (waited > START_LIMIT) {
      yield stopped('Your changes are saved, but nothing started to publish them.');
      return;
    }
    if (waited > PUBLISH_LIMIT) {
      yield stopped('Your changes are saved, but publishing takes longer than usual.', run?.url);
      return;
    }
    await pause(POLL_INTERVAL);
  }
}

/** Lists what will change, each with an undo, and then follows the changes until they are live. */
export function ReviewDialog({ changes, canPublish, onUndo, publish, findRun, onClose }: ReviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isOpenRef = useRef(true);
  const [progress, setProgress] = useState<Progress>({ step: 'review' });
  const { step } = progress;

  useEffect(() => {
    isOpenRef.current = true;
    dialogRef.current!.showModal();
    return () => {
      isOpenRef.current = false;
    };
  }, []);

  const start = async () => {
    setProgress({ step: 'saving' });
    let commit: string;
    try {
      commit = await publish();
    } catch (error) {
      setProgress({ step: 'review', error: error instanceof Error ? error.message : String(error) });
      return;
    }
    for await (const update of follow(commit, findRun)) {
      if (!isOpenRef.current) return;
      setProgress(update);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="review-title"
      onCancel={(event) => {
        if (step === 'saving') event.preventDefault();
      }}
      onClose={onClose}
    >
      {progress.step === 'review' ? (
        <>
          <h2 id="review-title">
            {changes.length ? `Publish ${changes.length} ${changes.length === 1 ? 'change' : 'changes'}?` : 'Nothing left to publish'}
          </h2>
          <ul className="changes">
            {changes.map((change) => (
              <li key={change.key}>
                <p>
                  {change.title}
                  <small>{change.what}</small>
                </p>
                <button type="button" className="quiet" aria-label={`Undo ${change.title}: ${change.what}`} onClick={() => onUndo(change)}>
                  Undo
                </button>
              </li>
            ))}
          </ul>
          {progress.error && (
            <p className="error" role="alert">
              {progress.error}
            </p>
          )}
          <div className="actions">
            <button type="button" className="button plain" onClick={() => dialogRef.current!.close()}>
              Keep editing
            </button>
            <button type="button" className="button" disabled={!changes.length || !canPublish} onClick={() => void start()}>
              Publish
            </button>
          </div>
        </>
      ) : (
        <ProgressView progress={progress} onClose={() => dialogRef.current!.close()} />
      )}
    </dialog>
  );
}

const STEPS = [
  { step: 'saving', label: 'Saving to GitHub' },
  { step: 'checking', label: 'Checking every entry' },
  { step: 'deploying', label: 'Putting it live' },
] as const;

function ProgressView({ progress, onClose }: { progress: Exclude<Progress, { step: 'review' }>; onClose(): void }) {
  const { step } = progress;
  if (step === 'stopped') {
    return (
      <>
        <h2 id="review-title">Saved, but not live</h2>
        <p role="alert">
          {progress.message}{' '}
          <a href={progress.url} target="_blank" rel="noopener noreferrer">
            See what happened on GitHub
          </a>
        </p>
        <div className="actions">
          <button type="button" className="button" onClick={onClose}>
            Close
          </button>
        </div>
      </>
    );
  }
  const current = step === 'done' ? STEPS.length : STEPS.findIndex((other) => other.step === step);
  return (
    <>
      <h2 id="review-title">{step === 'done' ? 'Your site is updated' : 'Publishing'}</h2>
      <ol className="steps" aria-live="polite">
        {STEPS.map(({ label }, i) => (
          <li key={label} data-state={i < current ? 'done' : i === current ? 'now' : 'later'} aria-current={i === current ? 'step' : undefined}>
            {label}
          </li>
        ))}
      </ol>
      <p className="hint">
        {step === 'done'
          ? 'It can take a few minutes before every visitor sees the new version.'
          : step === 'saving'
            ? 'Keep this page open until this is saved.'
            : 'This takes a few minutes. You can close this and keep editing. If a check fails, the live site stays as it was.'}
      </p>
      <div className="actions">
        {step === 'done' && (
          <a className="button plain" href="../" target="_blank" rel="noopener">
            Open the site
          </a>
        )}
        {step !== 'saving' && (
          <button type="button" className="button" onClick={onClose}>
            {step === 'done' ? 'Done' : 'Close'}
          </button>
        )}
      </div>
    </>
  );
}
