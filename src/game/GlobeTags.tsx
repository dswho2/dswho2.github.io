import { useRef } from 'react';
import { clamp } from '../lib/math';
import { useSceneFrame } from '../scene/SceneContext';
import type { Place } from '../scene/models/earth';
import styles from './GlobeTags.module.css';

export interface Tag {
  label: string;
  kind: 'guess' | 'answer';
  place: Place;
  /** Seconds before it appears. */
  delay: number;
}

const HEIGHT = { guess: 0.05, answer: 0.17 };
const LINE = 25; // pixels between two names
const GAP = 14;

/** Names beside the pins. They move out of each other's way and fade as they turn to the far side. */
export function GlobeTags({ tags }: { tags: readonly Tag[] }) {
  const listRef = useRef<HTMLDivElement>(null);
  const widthsRef = useRef<number[]>([]);

  useSceneFrame((scene, { viewport }) => {
    const { globe } = scene.stages;
    const placed: { x: number; y: number; width: number }[] = [];
    [...listRef.current!.children].forEach((element, i) => {
      const { place, kind } = tags[i]!;
      const { style } = element as HTMLElement;
      const { position, facing } = globe.locate(place, HEIGHT[kind]);
      const opacity = clamp((facing - 0.03) * 9) * globe.focus;
      style.opacity = opacity.toFixed(2);
      if (!opacity) return;
      const width = (widthsRef.current[i] ??= (element as HTMLElement).offsetWidth);
      const spot = scene.toScreen(position);
      const x = spot.x + width + 20 > viewport.width ? spot.x - width - GAP : spot.x + GAP;
      let y = spot.y - 13;
      for (const other of placed) {
        const overlaps = Math.abs(other.y - y) < LINE - 1 && x < other.x + other.width && x + width > other.x;
        if (overlaps) y = other.y + (y < other.y ? -LINE : LINE);
      }
      placed.push({ x, y, width });
      style.transform = `translate(${x}px, ${y}px)`;
    });
  });

  return (
    <div ref={listRef} aria-hidden="true">
      {tags.map(({ label, kind, delay }) => (
        <span key={`${kind} ${label}`} className={`${styles.tag} ${styles[kind]}`}>
          <span style={{ animationDelay: `${delay}s` }}>{label}</span>
        </span>
      ))}
    </div>
  );
}
