import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Job, Month, Project } from '../content/types';
import { formatDates } from '../lib/timeline';
import {
  KIND,
  moveProject,
  PROFILE,
  PROFILE_TITLE,
  sortJobs,
  titleOf,
  type Draft,
  type Keyed,
  type ListName,
  type Problems,
  type Selection,
} from './draft';

interface SidebarProps {
  draft: Draft;
  published: Draft;
  problems: Problems;
  changeCount: number;
  selection: Selection | null;
  imageUrl(name: string): string;
  onSelect(selection: Selection): void;
  onAdd(list: ListName): void;
  onChange(draft: Draft): void;
  onReview(): void;
  onSignOut(): void;
}

export function Sidebar(props: SidebarProps) {
  const { draft, published, problems, selection, onSelect, onAdd } = props;
  const isOpen = (id: string) => selection !== null && selection.list !== 'profile' && selection.id === id;
  const stateOf = (list: ListName, entry: Keyed<Job> | Keyed<Project>): RowState => {
    if (problems.entries.has(entry.id)) return 'broken';
    const original = (published[list] as readonly { id: string }[]).find(({ id }) => id === entry.id);
    return JSON.stringify(original) === JSON.stringify(entry) ? 'published' : 'changed';
  };
  const isProfileChanged = published.profile !== draft.profile || draft.resumeFile !== null;
  const profileState = Object.keys(problems.profile).length ? 'broken' : isProfileChanged ? 'changed' : 'published';

  return (
    <nav className="side" aria-label="Content">
      <div className="brand">
        <a href="../">Your site</a>
        <button type="button" className="quiet" onClick={props.onSignOut}>
          Sign out
        </button>
      </div>
      <div className="lists">
        <Group title="You" />
        <ul>
          <li className="row" data-open={selection?.list === 'profile'}>
            <Row title={PROFILE_TITLE} state={profileState} onOpen={() => onSelect(PROFILE)} />
          </li>
        </ul>
        <Group title="Work" addLabel="Add job" onAdd={() => onAdd('jobs')} />
        <ul>
          {sortJobs(draft.jobs).map((job) => (
            <li key={job.id} className="row" data-open={isOpen(job.id)} data-hidden={job.hidden}>
              <Row
                title={titleOf(job) || `Untitled ${KIND.jobs}`}
                detail={`${datesOf(job)}${job.hidden ? ', hidden' : ''}`}
                state={stateOf('jobs', job)}
                onOpen={() => onSelect({ list: 'jobs', id: job.id })}
              />
            </li>
          ))}
        </ul>
        <Group title="Projects" addLabel="Add project" onAdd={() => onAdd('projects')} />
        <ProjectList {...props} isOpen={isOpen} stateOf={(project) => stateOf('projects', project)} />
      </div>
      <Footer {...props} />
    </nav>
  );
}

/** While a year is being typed it may not be a date yet. */
function datesOf({ start, end }: Job): string {
  const isMonth = (month: Month) => /^\d{4}-\d{2}$/.test(month);
  return isMonth(start) && (!end || isMonth(end)) ? formatDates({ start, end }) : 'Dates needed';
}

function Group({ title, addLabel, onAdd }: { title: string; addLabel?: string; onAdd?(): void }) {
  return (
    <div className="group">
      <h2>{title}</h2>
      {addLabel && (
        <button type="button" onClick={onAdd}>
          {addLabel}
        </button>
      )}
    </div>
  );
}

type RowState = 'published' | 'changed' | 'broken';
const STATE_LABEL = { changed: 'Not published yet', broken: 'Needs fixing' };

interface RowProps {
  title: string;
  detail?: string;
  state: RowState;
  onOpen(): void;
}

function Row({ title, detail, state, onOpen }: RowProps) {
  return (
    <>
      <button type="button" className="open" onClick={onOpen}>
        {title}
        {detail && <small>{detail}</small>}
      </button>
      {state !== 'published' && <i className="dot" data-state={state} role="img" aria-label={STATE_LABEL[state]} title={STATE_LABEL[state]} />}
    </>
  );
}

interface ProjectListProps extends SidebarProps {
  isOpen(id: string): boolean;
  stateOf(project: Keyed<Project>): RowState;
}

/** Projects can be put in order by dragging, or with the arrow keys on a handle. */
function ProjectList({ draft, imageUrl, onSelect, onChange, isOpen, stateOf }: ProjectListProps) {
  const { projects } = draft;
  const listRef = useRef<HTMLUListElement>(null);
  const dragRef = useRef({ offset: 0, pointer: 0 });
  const focusRef = useRef<string | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);

  const rowOf = (id: string) => listRef.current!.children[projects.findIndex((project) => project.id === id)] as HTMLElement;

  /** Keeps the dragged row under the pointer, wherever it is in the list by now. */
  const follow = () => {
    if (!dragged) return;
    const row = rowOf(dragged);
    const { offset, pointer } = dragRef.current;
    row.style.transform = `translateY(${pointer - offset - row.offsetTop}px)`;
  };
  useLayoutEffect(() => {
    follow();
    // Moving a row in the document takes its focus away.
    if (focusRef.current) rowOf(focusRef.current).querySelector('button')!.focus();
    focusRef.current = null;
  });

  const place = (id: string, pointer: number) => {
    const row = rowOf(id);
    const index = projects.findIndex((project) => project.id === id);
    const distance = pointer - dragRef.current.offset - row.offsetTop;
    dragRef.current.pointer = pointer;
    const step = Math.trunc(distance / (row.offsetHeight * 0.6));
    if (step) onChange(moveProject(draft, id, Math.min(projects.length - 1, Math.max(0, index + Math.sign(step)))));
    else follow();
  };
  const grab = (event: PointerEvent, id: string) => {
    event.preventDefault();
    dragRef.current = { offset: event.clientY - rowOf(id).offsetTop, pointer: event.clientY };
    setDragged(id);
  };
  const drop = () => {
    if (dragged) rowOf(dragged).style.transform = '';
    setDragged(null);
  };
  const onKeyDown = (event: KeyboardEvent, id: string, index: number) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    focusRef.current = id;
    onChange(moveProject(draft, id, index + step));
  };

  return (
    <ul ref={listRef} className="projects">
      {projects.map((project, i) => (
        <li key={project.id} className="row" data-open={isOpen(project.id)} data-hidden={project.hidden} data-dragged={dragged === project.id}>
          <button
            type="button"
            className="grip"
            aria-label={`Move ${titleOf(project) || 'this project'}, use the up and down arrow keys`}
            onPointerDown={(event) => grab(event, project.id)}
            onKeyDown={(event) => onKeyDown(event, project.id, i)}
          >
            <svg viewBox="0 0 12 18" aria-hidden="true">
              {[3, 9].flatMap((x) => [3, 9, 15].map((y) => <circle key={`${x} ${y}`} cx={x} cy={y} r="1.6" />))}
            </svg>
          </button>
          {project.image ? <img src={imageUrl(project.image)} alt="" /> : <span className="no-image" />}
          <Row
            title={titleOf(project) || `Untitled ${KIND.projects}`}
            detail={project.hidden && 'Hidden'}
            state={stateOf(project)}
            onOpen={() => onSelect({ list: 'projects', id: project.id })}
          />
        </li>
      ))}
      {dragged && <DragListener onMove={(y) => place(dragged, y)} onEnd={drop} />}
    </ul>
  );
}

/** Listens on the window, because the row under the pointer changes place in the document as it is dragged. */
function DragListener({ onMove, onEnd }: { onMove(y: number): void; onEnd(): void }): ReactNode {
  useLayoutEffect(() => {
    const listeners = new AbortController();
    const { signal } = listeners;
    addEventListener('pointermove', ({ clientY }) => onMove(clientY), { signal });
    addEventListener('pointerup', onEnd, { signal });
    addEventListener('pointercancel', onEnd, { signal });
    return () => listeners.abort();
  });
  return null;
}

function Footer({ draft, problems, changeCount, onReview }: SidebarProps) {
  const broken = [...draft.jobs, ...draft.projects].find(({ id }) => problems.entries.has(id));
  const brokenTitle = broken ? titleOf(broken) || 'An entry' : Object.keys(problems.profile).length ? PROFILE_TITLE : null;
  const isBlocked = brokenTitle !== null || problems.general.length > 0;
  return (
    <div className="footer">
      <p>
        {brokenTitle ? (
          <>
            <b>{brokenTitle}</b> needs fixing before you publish
          </>
        ) : problems.general.length ? (
          problems.general[0]
        ) : changeCount ? (
          <>
            <b>
              {changeCount} {changeCount === 1 ? 'change' : 'changes'}
            </b>{' '}
            not published yet
          </>
        ) : (
          'Everything is published'
        )}
      </p>
      <button type="button" className="button" disabled={isBlocked || !changeCount} onClick={onReview}>
        Review and publish
      </button>
    </div>
  );
}
