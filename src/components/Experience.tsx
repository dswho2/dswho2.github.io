import { useRef, type CSSProperties } from 'react';
import { CANYON_REST, canyonSectionScreens, layoutScale } from '../lib/framing';
import { clamp } from '../lib/math';
import { segment, type Spot } from '../lib/segment';
import { formatDates, type Timeline } from '../lib/timeline';
import { useObservable, useScene, useSceneFrame } from '../scene/SceneContext';
import { boxAt, useBoxes } from './useBoxes';
import styles from './Experience.module.css';

/** Ticks and bars disappear behind the header. */
const HEADER_HEIGHT = 65;
/** Job names keep this distance from the header and from the bottom of the screen while their bar scrolls by. */
const LABEL_TOP = 90;
const LABEL_BOTTOM = 24;
const LANE_WIDTH = 14;
const LANE_LABEL_STEP = 26;

/** Lays a `.stroke` from one spot to another, with its middle on the line between them. */
function drawStroke({ style }: HTMLElement, from: Spot, to: Spot): void {
  const { length, lean } = segment(from, to);
  style.height = `${length}px`;
  style.transform = `translate(${from.x}px, ${from.y}px) rotate(${lean}rad)`;
}

/** Work as layers of rock, newest on top. Everything along the axis is to scale. */
export function Experience({ timeline }: { timeline: Timeline }) {
  const { strata, years, bottom, top, travel } = timeline;
  const scene = useScene();
  const active = useObservable(scene?.stages.canyon.active, 0);
  const pinRef = useRef<HTMLDivElement>(null);
  const axisRef = useRef<HTMLDivElement>(null);
  const yearRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const jobRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const detailBoxes = useBoxes(pinRef, '[data-details]');

  useSceneFrame((activeScene, { viewport }) => {
    const pin = pinRef.current!;
    const presence = activeScene.presence('canyon');
    pin.style.setProperty('--presence', presence.toFixed(3));
    pin.style.visibility = presence ? 'visible' : 'hidden';
    if (!presence) return;

    const scale = layoutScale(viewport);
    const pinTop = activeScene.pinTop('canyon');
    // On tall screens the details sit below the timeline, which ends where they begin.
    const floor =
      viewport.orientation === 'portrait' ? boxAt(detailBoxes.current, 0).top - 24 : viewport.height - 10;
    const place = (year: number) => {
      const { x, y } = activeScene.toScreen(activeScene.stages.canyon.axisPosition(year));
      return { x, y: y - pinTop };
    };

    drawStroke(axisRef.current!, place(top), place(bottom));

    years.forEach((year, i) => {
      const { x, y } = place(year);
      const { style } = yearRefs.current[i]!;
      style.transform = `translate(${x}px, ${y}px)`;
      style.opacity = y < HEADER_HEIGHT * scale || y > floor ? '0' : '';
    });

    strata.forEach(({ start, end, lane }, i) => {
      const from = place(end);
      const to = place(start);
      const button = jobRefs.current[i]!;
      const height = Math.max(6, to.y - from.y);
      button.style.transform = `translate(${from.x + lane * LANE_WIDTH * scale}px, ${from.y}px)`;
      button.style.height = `${height}px`;
      button.style.opacity = to.y < HEADER_HEIGHT * scale || from.y > floor ? '0' : '';
      const [bar, label] = button.children as unknown as [HTMLElement, HTMLElement];
      drawStroke(bar, { x: 0, y: 0 }, { x: to.x - from.x, y: height });
      // The name stays on screen for as long as any of its bar does.
      const highest = Math.min(height - 14, LABEL_TOP * scale - from.y);
      const lowest = Math.max(14, Math.min(viewport.height - LABEL_BOTTOM * scale, floor - 10) - from.y);
      label.style.transform = `translateY(${clamp(height / 2 + lane * LANE_LABEL_STEP * scale, highest, lowest)}px)`;
    });
  });

  const sectionStyle = {
    '--rest': CANYON_REST,
    '--screens-landscape': canyonSectionScreens(travel, 'landscape').toFixed(4),
    '--screens-portrait': canyonSectionScreens(travel, 'portrait').toFixed(4),
  } as CSSProperties;

  return (
    <section data-stage="canyon" className={styles.work} style={sectionStyle}>
      <span id="work" className={styles.anchor} />
      <h2 className={styles.heading}>Work</h2>
      <div ref={pinRef} className={styles.pin}>
        <div className="scene-only">
          <div ref={axisRef} className={`${styles.stroke} ${styles.axis}`} />
          {years.map((year, i) => (
            <span key={year} ref={(node) => void (yearRefs.current[i] = node)} className={styles.year} aria-hidden="true">
              {year}
            </span>
          ))}
          {strata.map(({ job }, i) => (
            <button
              key={i}
              ref={(node) => void (jobRefs.current[i] = node)}
              type="button"
              className={styles.job}
              aria-pressed={i === active}
              aria-label={`${job.company}, ${formatDates(job)}`}
              onClick={() => scene?.scrollToJob(i)}
            >
              <span className={`${styles.stroke} ${styles.bar}`} />
              <span className={styles.label}>{job.company}</span>
            </button>
          ))}
        </div>
        <ol className={styles.details} data-details>
          {strata.map(({ job }, i) => (
            <li key={i} className={styles.entry} data-active={i === active}>
              <h3>{job.company}</h3>
              <p className={styles.meta}>
                {job.role}, {formatDates(job)}
              </p>
              <p>{job.summary}</p>
              {job.stack && <p className={styles.stack}>{job.stack}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
