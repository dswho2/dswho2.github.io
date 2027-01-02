import { useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { Project } from '../content/types';
import { clamp } from '../lib/math';
import { KIND, type FieldErrors, type Keyed } from './draft';
import { EntryFooter, FieldError, FileField, TextField } from './fields';
import { prepareImage } from './files';

const SUMMARY_LENGTH = 300;
const KEY_STEP = 5; // percent
const IMAGES = 'image/png,image/jpeg,image/webp';

interface ProjectFormProps {
  project: Keyed<Project>;
  errors: FieldErrors;
  isNew: boolean;
  imageUrl(name: string): string;
  onPicture(name: string, file: Blob): void;
  onChange(fields: Partial<Project>): void;
  onDelete(): void;
}

export function ProjectForm({ project, errors, isNew, imageUrl, onPicture, onChange, onDelete }: ProjectFormProps) {
  const { title, kind, summary, stack, href, image, imageFocus, hidden } = project;
  const [imageError, setImageError] = useState('');

  const loadPicture = async (file: File) => {
    try {
      const picture = await prepareImage(file, title);
      onPicture(picture.name, picture.file);
      onChange({ image: picture.name, imageFocus: undefined });
      setImageError('');
    } catch (error) {
      setImageError(error instanceof Error ? error.message : String(error));
    }
  };
  const choose = (file: File) => void loadPicture(file);

  return (
    <>
      <h1>{title || `New ${KIND.projects}`}</h1>
      <TextField label="Name" value={title} error={errors.title} isNew={isNew} isFocused={isNew} maxLength={60} onChange={(value) => onChange({ title: value })} />
      <TextField label="Type" value={kind} error={errors.kind} isNew={isNew} maxLength={40} placeholder="AI web app" onChange={(value) => onChange({ kind: value })} />
      <TextField label="Description" value={summary} error={errors.summary} isNew={isNew} rows={3} maxLength={SUMMARY_LENGTH} isCounted onChange={(value) => onChange({ summary: value })} />
      <TextField label="Tools" value={stack ?? ''} error={errors.stack} isNew={isNew} maxLength={80} placeholder="React, TypeScript, PostgreSQL" onChange={(value) => onChange({ stack: value || undefined })} />
      <div className="field">
        <span>Picture</span>
        {image ? (
          <>
            <CropPicker src={imageUrl(image)} focus={imageFocus ?? '50% 50%'} onChange={(focus) => onChange({ imageFocus: focus })} />
            <div className="below">
              <p className="hint">Click the part that must stay visible</p>
              <FileField look="link" accept={IMAGES} onFile={choose}>
                Replace
              </FileField>
              <button type="button" className="quiet danger" onClick={() => onChange({ image: undefined, imageFocus: undefined })}>
                Remove
              </button>
            </div>
          </>
        ) : (
          <FileField look="drop" accept={IMAGES} onFile={choose}>
            Drop a picture here, or click to choose one
          </FileField>
        )}
        <FieldError message={imageError || errors.image} />
      </div>
      <TextField label="Link" value={href ?? ''} error={errors.href} isNew={isNew} placeholder="https://" inputMode="url" onChange={(value) => onChange({ href: value.trim() || undefined })} />
      <EntryFooter kind={KIND.projects} isHidden={hidden === true} onHiddenChange={(isHidden) => onChange({ hidden: isHidden || undefined })} onDelete={onDelete} />
    </>
  );
}

type Focus = NonNullable<Project['imageFocus']>;

/** The whole picture, with a ring around the part that is kept when the site crops it to 16:9. */
function CropPicker({ src, focus, onChange }: { src: string; focus: Focus; onChange(focus: Focus): void }) {
  const [x, y] = focus.split(' ').map(parseFloat) as [number, number];
  const aim = (toX: number, toY: number) => {
    const percent = (value: number) => Math.round(clamp(value, 0, 100));
    onChange(`${percent(toX)}% ${percent(toY)}%`);
  };
  const onClick = (event: MouseEvent) => {
    // Enter and Space also click, without a place.
    if (!event.detail) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    aim(((event.clientX - left) / width) * 100, ((event.clientY - top) / height) * 100);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    aim(x + step[0]! * KEY_STEP, y + step[1]! * KEY_STEP);
  };
  return (
    <div className="crop">
      <button type="button" aria-label="Choose which part of the picture to keep. Arrow keys move it." onClick={onClick} onKeyDown={onKeyDown}>
        <img src={src} alt="" />
        <i style={{ left: `${x}%`, top: `${y}%` }} />
      </button>
    </div>
  );
}
