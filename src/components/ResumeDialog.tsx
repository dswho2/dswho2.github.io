import { useEffect, useRef, type CSSProperties } from 'react';
import type { Resume } from '../content/resume';
import { useScene, useSceneFrame } from '../scene/SceneContext';
import button from './Button.module.css';
import styles from './ResumeDialog.module.css';

interface ResumeDialogProps {
  resume: Resume;
  isOpen: boolean;
  onClose(): void;
}

/**
 * The resume, readable before it is downloaded. On the first screen the boat unfolds into it: the scene flies the sheet
 * to where the picture is, and the picture then takes over so that the text is sharp.
 */
export function ResumeDialog({ resume, isOpen, onClose }: ResumeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const scene = useScene();

  useEffect(() => {
    const dialog = dialogRef.current!;
    if (!isOpen) return;
    const boat = scene && scene.presence('sea') > 0 ? scene.stages.sea.boat : null;
    dialog.dataset.flight = String(boat !== null);
    dialog.showModal();
    const aim = () => {
      boat?.unfold(pageRef.current!.getBoundingClientRect());
      scene?.invalidate();
    };
    aim();
    addEventListener('resize', aim);
    return () => {
      removeEventListener('resize', aim);
      boat?.foldUp();
      scene?.invalidate();
      dialog.close();
    };
  }, [isOpen, scene]);

  useSceneFrame(({ stages }) => {
    const dialog = dialogRef.current!;
    if (dialog.open) pageRef.current!.dataset.arrived = String(dialog.dataset.flight === 'false' || stages.sea.boat.isOpen);
  });

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label="Resume"
      data-no-drag
      onCancel={onClose}
      onClick={({ target, currentTarget }) => target === currentTarget && onClose()}
    >
      <div ref={pageRef} className={styles.page} style={{ '--page-ratio': resume.page.width / resume.page.height } as CSSProperties}>
        {/* The same text is in the PDF, where screen readers can use it. */}
        {isOpen && <img src={resume.page.src} alt="First page of the resume. Download the PDF for the text." />}
      </div>
      <div className={styles.actions}>
        <h2>Resume</h2>
        <a className={button.button} href={resume.href} download>
          Download PDF
        </a>
        <button type="button" className={`${button.button} ${button.outline}`} onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
