import { useEffect, useRef } from 'react';
import { layoutScale } from '../lib/framing';
import { clamp, damping } from '../lib/math';
import type { Scene } from '../scene/Scene';
import { useScene, useSceneFrame } from '../scene/SceneContext';
import type { Place } from '../scene/models/earth';
import type { Viewport } from '../scene/stages/Stage';
import { MAX_ZOOM } from '../scene/stages/GlobeStage';
import { pinScaleAt } from './globe/GlobeMap';
import styles from './GlobeTags.module.css';

interface PinTag {
  kind: 'guess' | 'answer';
  label: string;
  /** A second, smaller line. */
  detail?: string;
  place: Place;
  /** The pin at the other end of the line. The name goes on the side away from it. */
  partner?: Place;
  /** Seconds before it appears. */
  delay: number;
}

interface CountryTag {
  kind: 'country';
  label: string;
  /** The middle of the country. */
  place: Place;
  /** Of the country, in radians. */
  width: number;
  delay: number;
}

export type Tag = PinTag | CountryTag;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PIN_HEIGHT = { guess: 0.05, answer: 0.17 };
const GAP = 16; // pixels between a pin and its name
const MARGIN = 4;
const EDGE = 6; // pixels between the name of a pin and the side of the screen
/** At this zoom every country shows its name, whether there is room or not. */
const ALL_NAMES_ZOOM = MAX_ZOOM * 0.88;

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width + 3 && a.x + a.width + 3 > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

/**
 * Names on the globe. Those of the two pins stand beside them. The name of a country stays in the middle of it, and is
 * only there while it has room. The closer the globe, the less room it needs. Names fade as they turn to the far side.
 *
 * They keep off everything in the same parent that is marked with `data-keep-clear`.
 */
export function GlobeTags({ tags }: { tags: readonly Tag[] }) {
  const listRef = useRef<HTMLDivElement>(null);
  const keepClearRef = useRef<Box[]>([]);
  const scene = useScene();
  const sizesRef = useRef<{ width: number; height: number }[]>([]);
  const opacitiesRef = useRef<number[]>([]);

  useEffect(() => {
    const elements = [...listRef.current!.parentElement!.querySelectorAll('[data-keep-clear]')];
    const measure = () => {
      keepClearRef.current = elements
        .map((element) => element.getBoundingClientRect())
        .filter(({ width }) => width > 0)
        .map(({ x, y, width, height }) => ({
          x: x - MARGIN,
          y: y - MARGIN,
          width: width + 2 * MARGIN,
          height: height + 2 * MARGIN,
        }));
      scene?.invalidate();
    };
    // Calls back once for the sizes at the start too.
    const observer = new ResizeObserver(measure);
    for (const element of elements) observer.observe(element);
    addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      removeEventListener('resize', measure);
    };
  }, [scene]);

  useSceneFrame((current, { viewport, dt, still }) => {
    const { globe } = current.stages;
    const taken: Box[] = [];
    [...listRef.current!.children].forEach((element, i) => {
      const tag = tags[i];
      if (!tag || !(element instanceof HTMLElement)) return;
      const size = (sizesRef.current[i] ??= { width: element.offsetWidth, height: element.offsetHeight });
      const { box, opacity } =
        tag.kind === 'country'
          ? placeCountry(current, tag, size, viewport, keepClearRef.current, taken)
          : placePin(current, tag, size, viewport, keepClearRef.current, taken);
      if (opacity > 0.1) taken.push(box);
      // Country names come and go as the globe moves, so they fade.
      const before = opacitiesRef.current[i] ?? 0;
      const shown = tag.kind === 'country' && !still ? before + (opacity - before) * damping(12, dt) : opacity;
      opacitiesRef.current[i] = shown;
      element.style.opacity = (shown * globe.focus).toFixed(2);
      element.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px)`;
    });
  });

  return (
    <div ref={listRef} aria-hidden="true">
      {tags.map((tag, i) => (
        <span key={i} className={`${styles.tag} ${styles[tag.kind]}`}>
          <span style={{ animationDelay: `${tag.delay}s` }}>
            {tag.label}
            {tag.kind !== 'country' && tag.detail && <small>{tag.detail}</small>}
          </span>
        </span>
      ))}
    </div>
  );
}

type Placed = { box: Box; opacity: number };
type Size = Pick<Box, 'width' | 'height'>;

function placePin(
  scene: Scene,
  { kind, place, partner }: PinTag,
  { width, height }: Size,
  viewport: Viewport,
  keepClear: readonly Box[],
  taken: readonly Box[],
): Placed {
  const { globe } = scene.stages;
  const lift = PIN_HEIGHT[kind] * pinScaleAt(globe.zoom);
  const { position, facing } = globe.locate(place, lift);
  const { x, y } = scene.toScreen(position);
  const isPartnerRight = partner !== undefined && scene.toScreen(globe.locate(partner, lift).position).x > x;
  const scale = layoutScale(viewport);
  const gap = GAP * scale;
  const beside = [x + gap, x - gap - width].map((side) => ({ x: side, y: y - 13 * scale, width, height }));
  if (isPartnerRight) beside.reverse();
  // A long name on a narrow screen may only fit above or below.
  const centered = clamp(x - width / 2, EDGE, Math.max(EDGE, viewport.width - width - EDGE));
  const isOnScreen = x > 0 && x < viewport.width;
  const stacked = isOnScreen ? [y + gap, y - gap - height].map((top) => ({ x: centered, y: top, width, height })) : [];
  const possible = [...beside, ...stacked].filter(
    (candidate) =>
      candidate.x >= EDGE &&
      candidate.x + width <= viewport.width - EDGE &&
      !keepClear.some((other) => overlaps(candidate, other)),
  );
  const box = possible.find((candidate) => !taken.some((other) => overlaps(candidate, other))) ?? possible[0];
  return { box: box ?? beside[0]!, opacity: box ? clamp((facing - 0.03) * 9) : 0 };
}

function placeCountry(
  scene: Scene,
  { place, width: countryWidth }: CountryTag,
  { width, height }: Size,
  viewport: Viewport,
  keepClear: readonly Box[],
  taken: readonly Box[],
): Placed {
  const { globe } = scene.stages;
  const { position, facing } = globe.locate(place, 0);
  const { x, y } = scene.toScreen(position);
  const box = { x: x - width / 2, y: y - height / 2, width, height };
  const closeness = clamp((globe.zoom - 1) / (ALL_NAMES_ZOOM - 1));
  const isInView = facing > 0.1 && x > MARGIN && y > MARGIN && x < viewport.width - MARGIN && y < viewport.height - MARGIN;
  const fits =
    closeness === 1 ||
    (countryWidth * globe.pixelsPerRadian > width * 0.95 * (1 - closeness) && !taken.some((other) => overlaps(box, other)));
  return { box, opacity: Number(isInView && fits && !keepClear.some((other) => overlaps(box, other))) };
}
