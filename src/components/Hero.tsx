import { useLayoutEffect, useRef } from 'react';
import type { Profile } from '../content/types';
import { useSceneFrame } from '../scene/SceneContext';
import type { Resume } from '../content/resume';
import { ResumeLink } from './ResumeLink';
import { Section } from './Section';
import { BoatButton } from './BoatButton';
import { StretchLine } from './StretchLine';
import styles from './Hero.module.css';

/** Seconds without pointer movement before the letters start to sway by themselves. */
const IDLE_AFTER = 2.6;

interface HeroProps {
  profile: Profile;
  resume: Resume | null;
  onOpenResume(): void;
}

export function Hero({ profile, resume, onOpenResume }: HeroProps) {
  const { name, role, location } = profile;
  const titleRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<StretchLine[]>([]);
  const pointerRef = useRef({ x: 0, movedAt: -Infinity });

  useLayoutEffect(() => {
    const title = titleRef.current!;
    linesRef.current = [...title.querySelectorAll<SVGSVGElement>(':scope > svg')].map((svg, i) => new StretchLine(svg, name[i]!));
    const fit = () => {
      for (const line of linesRef.current) {
        line.measure();
        line.draw(null);
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(title);
    return () => observer.disconnect();
  }, [name]);

  useSceneFrame((scene, { time, still, scroll, viewport }) => {
    const title = titleRef.current!;
    const leaving = Math.min(1, scroll / (viewport.height * 0.75));
    title.style.visibility = leaving < 1 ? 'visible' : 'hidden';
    if (leaving === 1) return;
    title.style.transform = `scale(${1 + leaving * leaving * 3.2})`;
    // The name makes room for the whale.
    title.style.opacity = String(Math.max(0, 1 - leaving * 1.35) * (1 - 0.84 * scene.stages.sea.whale.reach));

    const pointer = pointerRef.current;
    const x = (scene.pointerInWindow.x + 1) / 2;
    if (x !== pointer.x) pointerRef.current = { x, movedAt: time };
    const isIdle = time - pointerRef.current.movedAt > IDLE_AFTER;
    linesRef.current.forEach((line, i) => {
      if (still) line.draw(null);
      else line.draw(isIdle ? 0.5 + 0.5 * Math.sin(time / 1.9 + i * 2.1) : x);
    });
  });

  return (
    <Section stage="sea" id="top" className={styles.hero} contentClassName={styles.content}>
      <h1 className={`visually-hidden ${styles.name}`}>{name.join(' ')}</h1>
      <div ref={titleRef} className={styles.title} aria-hidden="true">
        {name.map((line) => (
          <svg key={line} />
        ))}
      </div>
      <p>
        {role}
        <br />
        {location}
        {resume && (
          <>
            <br />
            <ResumeLink className={styles.resume} resume={resume} onOpen={onOpenResume} />
          </>
        )}
      </p>
      <a className={`${styles.next} scene-only`} href="#about" aria-label="Go to About">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4v16M5.5 13.5L12 20l6.5-6.5" />
        </svg>
      </a>
      {resume && <BoatButton onOpen={onOpenResume} />}
    </Section>
  );
}
