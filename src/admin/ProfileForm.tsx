import { useState } from 'react';
import type { Link, Profile } from '../content/types';
import { PROFILE_TITLE, type Draft, type FieldErrors } from './draft';
import { FieldError, FileField, TextField } from './fields';
import { formatSize, preparePdf } from './files';

const PDF = 'application/pdf,.pdf';

interface ProfileFormProps {
  draft: Draft;
  errors: FieldErrors;
  onChange(update: (draft: Draft) => Draft): void;
}

export function ProfileForm({ draft, errors, onChange }: ProfileFormProps) {
  const { profile, resumeFile } = draft;
  const set = (fields: Partial<Profile>) => onChange((current) => ({ ...current, profile: { ...current.profile, ...fields } }));
  const [resumeError, setResumeError] = useState('');

  const setResume = (resume: string | undefined, file: File | null) =>
    onChange((current) => ({ ...current, profile: { ...current.profile, resume }, resumeFile: file }));

  const loadResume = async (file: File) => {
    try {
      setResume(await preparePdf(file), file);
      setResumeError('');
    } catch (error) {
      setResumeError(error instanceof Error ? error.message : String(error));
    }
  };
  const choose = (file: File) => void loadResume(file);

  return (
    <>
      <h1>{PROFILE_TITLE}</h1>
      <TextField label="About text" value={profile.about} error={errors.about} rows={7} onChange={(about) => set({ about })} />
      <Links links={profile.links} errors={errors} onChange={(links) => set({ links })} />
      <div className="field">
        <span>Resume</span>
        {profile.resume ? (
          <div className="file">
            <i aria-hidden="true">PDF</i>
            <p>
              <b>{profile.resume}</b>
              <small>{resumeFile ? `${formatSize(resumeFile.size)}, not published yet` : 'The file on your site now'}</small>
            </p>
            <FileField look="link" accept={PDF} onFile={choose}>
              Replace
            </FileField>
            <button type="button" className="quiet danger" onClick={() => setResume(undefined, null)}>
              Remove
            </button>
          </div>
        ) : (
          <>
            <FileField look="drop" accept={PDF} onFile={choose}>
              Drop a PDF here, or click to choose one
            </FileField>
            <p className="hint">Without a resume, the boat still floats but doesn’t open, and the Resume link is hidden.</p>
          </>
        )}
        <FieldError message={resumeError || errors.resume} />
      </div>
    </>
  );
}

function Links({ links, errors, onChange }: { links: readonly Link[]; errors: FieldErrors; onChange(links: Link[]): void }) {
  const set = (index: number, fields: Partial<Link>) => onChange(links.map((link, i) => (i === index ? { ...link, ...fields } : link)));
  return (
    <fieldset className="field links">
      <legend>Links</legend>
      {links.map(({ label, href }, i) => {
        const error = errors[`links[${i}].label`] ?? errors[`links[${i}].href`];
        return (
          <div key={i}>
            <div className="link">
              <input aria-label={`Link ${i + 1}, name`} value={label} placeholder="Name" aria-invalid={`links[${i}].label` in errors} onChange={({ target }) => set(i, { label: target.value })} />
              <input aria-label={`Link ${i + 1}, address`} value={href} placeholder="https://" inputMode="url" aria-invalid={`links[${i}].href` in errors} onChange={({ target }) => set(i, { href: target.value.trim() })} />
              <button type="button" className="quiet danger" aria-label={`Remove ${label || 'this link'}`} onClick={() => onChange(links.filter((_, other) => other !== i))}>
                Remove
              </button>
            </div>
            <FieldError message={error} />
          </div>
        );
      })}
      <button type="button" className="button plain" onClick={() => onChange([...links, { label: '', href: '' }])}>
        Add a link
      </button>
    </fieldset>
  );
}
