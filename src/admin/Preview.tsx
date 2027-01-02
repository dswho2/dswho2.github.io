import type { Draft, Selection } from './draft';
import { RockWall } from './RockWall';
import { formatDates } from '../lib/timeline';
import galaxy from './galaxy.jpg';

interface PreviewProps {
  draft: Draft;
  selection: Selection | null;
  imageUrl(name: string): string;
}

/** About how the open entry will look on the site, without running the whole scene. */
export function Preview({ draft, selection, imageUrl }: PreviewProps) {
  return (
    <aside className="preview" aria-label="Preview" data-kind={selection?.list}>
      {selection && <PreviewContent draft={draft} selection={selection} imageUrl={imageUrl} />}
    </aside>
  );
}

function PreviewContent({ draft, selection, imageUrl }: PreviewProps & { selection: Selection }) {
  if (selection.list === 'profile') {
    const { about, links, resume } = draft.profile;
    return (
      <>
        <p className="caption">Preview</p>
        <div className="sample about">
          <p>{about}</p>
          <p className="sample-links">
            {links.map(({ label }, i) => (
              <u key={i}>{label || 'Link'}</u>
            ))}
            {resume && <u>Resume</u>}
          </p>
        </div>
      </>
    );
  }

  const entry = draft[selection.list].find(({ id }) => id === selection.id);
  if (!entry) return null;
  const caption = <p className="caption">{entry.hidden ? 'Preview, hidden on the site' : 'Preview'}</p>;
  if ('company' in entry) {
    const { company, role, summary, stack } = entry;
    const isDated = [entry.start, entry.end].every((month) => !month || /^\d{4}-\d{2}$/.test(month));
    return (
      <>
        <RockWall jobs={draft.jobs.filter((job) => !job.hidden || job === entry)} active={entry} />
        {caption}
        <div className="sample">
          <h3>{company || 'Company'}</h3>
          <p className="meta">
            {role || 'Your role'}
            {isDated && `, ${formatDates(entry)}`}
          </p>
          <p>{summary || 'A short description.'}</p>
          {stack && <p className="meta">{stack}</p>}
        </div>
      </>
    );
  }
  const { title, kind, summary, stack, href, image, imageFocus } = entry;
  return (
    <>
      <img className="backdrop" src={galaxy} alt="" />
      {caption}
      <div className="sample">
        <div className="thumbnail">{image && <img src={imageUrl(image)} alt="" style={{ objectPosition: imageFocus }} />}</div>
        <h3>{title || 'Project name'}</h3>
        <p className="meta">{kind || 'Type'}</p>
        <p>{summary || 'A short description.'}</p>
        {stack && <p className="meta">{stack}</p>}
        {href && (
          <p className="sample-links">
            <u>View project</u>
          </p>
        )}
      </div>
    </>
  );
}
