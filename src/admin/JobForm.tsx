import type { Job } from '../content/types';
import { KIND, monthOf, type FieldErrors, type Keyed } from './draft';
import { EntryFooter, MonthField, TextField } from './fields';

/** About what fits beside the canyon without getting long. */
const SUMMARY_LENGTH = 380;

interface JobFormProps {
  job: Keyed<Job>;
  errors: FieldErrors;
  isNew: boolean;
  onChange(job: Keyed<Job>): void;
  onDelete(): void;
}

export function JobForm({ job, errors, isNew, onChange, onDelete }: JobFormProps) {
  const set = (fields: Partial<Job>) => onChange({ ...job, ...fields });
  return (
    <>
      <h1>{job.company || `New ${KIND.jobs}`}</h1>
      <TextField label="Company" value={job.company} error={errors.company} isNew={isNew} isFocused={isNew} maxLength={60} onChange={(company) => set({ company })} />
      <TextField label="Your role" value={job.role} error={errors.role} isNew={isNew} maxLength={60} onChange={(role) => set({ role })} />
      <div className="pair">
        <MonthField label="Started" value={job.start} error={errors.start} onChange={(start) => set({ start })} />
        {job.end && <MonthField label="Ended" value={job.end} error={errors.end} onChange={(end) => set({ end })} />}
      </div>
      <label className="check">
        <input type="checkbox" checked={!job.end} onChange={({ target }) => set({ end: target.checked ? undefined : monthOf(new Date()) })} />
        I work here now
      </label>
      <TextField label="Description" value={job.summary} error={errors.summary} isNew={isNew} rows={4} maxLength={SUMMARY_LENGTH} isCounted onChange={(summary) => set({ summary })} />
      <TextField label="Tools" value={job.stack ?? ''} error={errors.stack} isNew={isNew} maxLength={80} placeholder="Python, Django, PostgreSQL" onChange={(stack) => set({ stack: stack || undefined })} />
      <EntryFooter kind={KIND.jobs} isHidden={job.hidden === true} onHiddenChange={(isHidden) => set({ hidden: isHidden || undefined })} onDelete={onDelete} />
    </>
  );
}
