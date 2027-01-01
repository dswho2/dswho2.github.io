import { useId, useState, type ReactNode } from 'react';
import type { Month } from '../content/types';

interface FieldProps {
  label: string;
  /** What is wrong with the value. */
  error?: string;
  /** In a new entry, an error waits until the field was left once. Nobody likes to start with a red form. */
  isNew?: boolean;
}

interface TextFieldProps extends FieldProps {
  value: string;
  onChange(value: string): void;
  maxLength?: number;
  rows?: number;
  placeholder?: string;
  inputMode?: 'url';
  /** Shows how much of `maxLength` is used. */
  isCounted?: boolean;
  isFocused?: boolean;
}

export function TextField({ label, error, isNew, value, onChange, rows, isCounted, isFocused, ...input }: TextFieldProps) {
  const [wasLeft, setWasLeft] = useState(false);
  const errorId = useId();
  const shownError = error && (!isNew || wasLeft) ? error : undefined;
  const attributes = {
    ...input,
    value,
    autoFocus: isFocused,
    'aria-invalid': shownError !== undefined,
    'aria-describedby': shownError && errorId,
    onBlur: () => setWasLeft(true),
  };
  return (
    <label className="field">
      <span>
        {label}
        {isCounted && (
          <small>
            {value.length} of {input.maxLength}
          </small>
        )}
      </span>
      {rows ? (
        <textarea {...attributes} rows={rows} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...attributes} onChange={(event) => onChange(event.target.value)} />
      )}
      <FieldError id={errorId} message={shownError} />
    </label>
  );
}

export function FieldError({ id, message }: { id?: string; message?: string }) {
  return message ? (
    <span className="error" id={id}>
      {message}
    </span>
  ) : null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

interface MonthFieldProps extends FieldProps {
  value: Month;
  onChange(value: Month): void;
}

export function MonthField({ label, error, value, onChange }: MonthFieldProps) {
  const [year, month] = value.split('-') as [string, string];
  const errorId = useId();
  const attributes = { 'aria-invalid': error !== undefined, 'aria-describedby': error && errorId };
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className="month">
        <select {...attributes} aria-label={`${label}, month`} value={month} onChange={({ target }) => onChange(`${year}-${target.value}` as Month)}>
          {MONTHS.map((name, i) => (
            <option key={name} value={String(i + 1).padStart(2, '0')}>
              {name}
            </option>
          ))}
        </select>
        <input
          {...attributes}
          aria-label={`${label}, year`}
          inputMode="numeric"
          maxLength={4}
          value={year}
          onChange={({ target }) => onChange(`${target.value.replace(/\D/g, '')}-${month}` as Month)}
        />
      </div>
      <FieldError id={errorId} message={error} />
    </fieldset>
  );
}

interface FileFieldProps {
  children: ReactNode;
  accept: string;
  /** A large area that files can be dropped on, or a plain link. */
  look: 'drop' | 'link';
  onFile(file: File): void;
}

export function FileField({ children, accept, look, onFile }: FileFieldProps) {
  const [isOver, setIsOver] = useState(false);
  return (
    <label
      className={look === 'drop' ? 'drop' : 'quiet file-link'}
      data-over={isOver}
      onDragOver={(event) => {
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setIsOver(false);
        const file = event.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      {children}
      <input
        className="visually-hidden"
        type="file"
        accept={accept}
        onChange={({ target }) => {
          const file = target.files?.[0];
          if (file) onFile(file);
          // So that choosing the same file again counts as a change.
          target.value = '';
        }}
      />
    </label>
  );
}

interface EntryFooterProps {
  kind: string;
  isHidden: boolean;
  onHiddenChange(isHidden: boolean): void;
  onDelete(): void;
}

export function EntryFooter({ kind, isHidden, onHiddenChange, onDelete }: EntryFooterProps) {
  return (
    <>
      <label className="check">
        <input type="checkbox" checked={!isHidden} onChange={({ target }) => onHiddenChange(!target.checked)} />
        Show on the site
      </label>
      <p className="hint">Hidden entries can still be read in your public repository.</p>
      <div className="end">
        <button type="button" className="quiet danger" onClick={onDelete}>
          Delete this {kind}
        </button>
      </div>
    </>
  );
}
