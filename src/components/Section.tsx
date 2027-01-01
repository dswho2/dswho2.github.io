import { useRef, type ReactNode } from 'react';
import { clamp } from '../lib/math';
import { useSceneFrame } from '../scene/SceneContext';
import type { StageName } from '../scene/stages';
import styles from './Section.module.css';

interface SectionProps {
  /** The background this section plays in front of. */
  stage: StageName;
  id: string;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}

/** A section whose text stays on screen while the scene is on it, and fades as it leaves. */
export function Section({ stage, id, className = '', contentClassName = '', children }: SectionProps) {
  const contentRef = useRef<HTMLDivElement>(null);

  useSceneFrame((scene, { still }) => {
    const away = scene.distanceTo(stage) / 0.7;
    const opacity = still ? 1 : clamp(2.5 - away * 2.9);
    const { style } = contentRef.current!;
    style.opacity = String(opacity);
    style.visibility = opacity > 0 ? 'visible' : 'hidden';
  });

  return (
    <section data-stage={stage} className={`${styles.section} ${className}`}>
      <span id={id} className={styles.anchor} />
      <div ref={contentRef} className={`${styles.content} ${contentClassName}`}>
        {children}
      </div>
    </section>
  );
}
