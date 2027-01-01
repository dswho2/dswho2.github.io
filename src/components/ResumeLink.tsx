import type { MouseEvent } from 'react';
import type { Resume } from '../content/resume';

interface ResumeLinkProps {
  resume: Resume;
  className?: string;
  onOpen(): void;
}

/** Opens the page to read. Without scripts, or in a new tab, it is a plain link to the PDF. */
export function ResumeLink({ resume, className, onOpen }: ResumeLinkProps) {
  const open = (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    onOpen();
  };
  return (
    <a className={className} href={resume.href} onClick={open}>
      Resume
    </a>
  );
}
