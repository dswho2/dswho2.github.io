import { useRef, type RefObject } from 'react';
import type { Profile } from '../content/types';
import { layoutScale } from '../lib/framing';
import { clamp } from '../lib/math';
import { useSceneFrame } from '../scene/SceneContext';
import { Section } from './Section';
import styles from './About.module.css';

const UNREAD = 0.22;

interface AboutProps {
  profile: Profile;
  textRef: RefObject<HTMLParagraphElement | null>;
}

/** The words light up as the section scrolls by. */
export function About({ profile, textRef }: AboutProps) {
  const homeRef = useRef<HTMLSpanElement>(null);
  const words = profile.about.split(' ');

  useSceneFrame((scene, { still, viewport }) => {
    const progress = still ? Infinity : scene.holdProgress('globe', 0.15) * 0.92;
    [...textRef.current!.children].forEach((word, i) => {
      const opacity = clamp((progress - i / words.length) * 9 + UNREAD, UNREAD);
      (word as HTMLElement).style.opacity = opacity.toFixed(2);
    });

    const { home } = scene.stages.globe;
    const visibility = clamp((home.facing - 0.12) * 5) * scene.presence('globe') * (1 - scene.stages.globe.focus);
    const { style } = homeRef.current!;
    style.opacity = visibility.toFixed(2);
    if (!visibility) return;
    const scale = layoutScale(viewport);
    const { x, y } = scene.toScreen(home.position.clone());
    style.transform = `translate(${x + 14 * scale}px, ${y - 12 * scale}px)`;
  });

  return (
    <>
      <Section stage="globe" id="about" className={styles.about} contentClassName={styles.content}>
        <h2 className="visually-hidden">About</h2>
        <p ref={textRef}>
          {words.map((word, i) => (
            // The trailing space belongs to the word, so that the text wraps and copies like any other.
            <span key={i}>{`${word} `}</span>
          ))}
        </p>
      </Section>
      <span ref={homeRef} className={`${styles.home} scene-only`} aria-hidden="true">
        {profile.location.split(',')[0]}
      </span>
    </>
  );
}
