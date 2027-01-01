import { useEffect, useEffectEvent, useRef } from 'react';
import type { Job } from '../content/types';
import { clamp } from '../lib/math';
import { buildTimeline, decimalYear } from '../lib/timeline';

const AREA_PER_GRAIN = 26; // pixels
const TOP = 86;
const LABEL_HEIGHT = 18;
const FONT = '"Hanken Grotesk Variable", Arial, sans-serif';

/** Always the same numbers, so that the rock doesn't flicker while someone types. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** A small drawing of the canyon: one layer of rock per job, to scale. */
export function RockWall({ jobs, active }: { jobs: readonly Job[]; active: Job }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const draw = useEffectEvent(() => {
    const canvas = canvasRef.current!;
    const { clientWidth: width, clientHeight: height } = canvas;
    const isValid = ({ start, end }: Job) => /^\d{4}-\d{2}$/.test(start) && start > '1950' && (!end || (/^\d{4}-\d{2}$/.test(end) && end >= start));
    const valid = jobs.filter(isValid);
    if (!width || !valid.length) return;
    const { strata, top, bottom, years } = buildTimeline(valid, decimalYear(new Date()));
    const scale = Math.min(2, devicePixelRatio);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d')!;
    context.scale(scale, scale);

    const pixelsPerYear = (height * 0.64 - TOP) / (top - bottom);
    const yOf = (year: number) => TOP + (top - year) * pixelsPerYear;
    const random = createRandom(7);
    for (let i = 0; i < (width * height) / AREA_PER_GRAIN; i++) {
      const x = width * (0.2 + random() * 0.8);
      const year = bottom - 1.2 + random() * (top - bottom + 1.2);
      const stratum = strata.find(({ start, end }) => year >= start && year <= end);
      const isActive = stratum?.job === active;
      const layer = 0.5 + 0.5 * Math.sin(year * 61 + Math.sin(x * 0.01) * 0.8);
      const edge = Math.min(1, (x - width * 0.2) / (width * 0.2));
      const alpha = (isActive ? 0.95 : stratum ? 0.42 : 0.16) * (0.25 + 0.75 * layer) * edge;
      const [r, g, b] = isActive ? [255, 190 + layer * 40, 120 + layer * 50] : [200 + layer * 40, 80 + layer * 50, 40 + layer * 20];
      context.fillStyle = `rgb(${r} ${g} ${b} / ${alpha})`;
      context.fillRect(x, yOf(year) + Math.sin(x * 0.012 + 1) * 5 + Math.sin(x * 0.031) * 3, 1.5, 1.5);
    }

    context.textBaseline = 'middle';
    context.fillStyle = '#e3bfb3';
    context.font = `400 14px ${FONT}`;
    for (const year of years) {
      context.fillText(String(year), 20, yOf(year));
      context.fillRect(56, yOf(year), 14, 1);
    }
    const labels: number[] = [];
    // The open job comes first, so that its name is the one that stays when two are in the same place.
    for (const { job, start, end } of [...strata].sort((a, b) => Number(b.job === active) - Number(a.job === active))) {
      const isActive = job === active;
      const from = yOf(end);
      const to = Math.max(from + 5, yOf(start));
      context.fillStyle = isActive ? '#fff' : '#e3bfb3';
      context.fillRect(74, from + 1, 6, to - from - 2);
      const middle = clamp((from + to) / 2, TOP, height);
      if (labels.some((other) => Math.abs(other - middle) < LABEL_HEIGHT)) continue;
      labels.push(middle);
      context.font = `${isActive ? 650 : 400} 16px ${FONT}`;
      context.strokeStyle = '#190a07';
      context.lineWidth = 5;
      context.lineJoin = 'round';
      context.strokeText(job.company || 'New job', 92, middle);
      context.fillText(job.company || 'New job', 92, middle);
    }
  });

  useEffect(() => draw(), [jobs, active]);
  useEffect(() => {
    const observer = new ResizeObserver(draw);
    observer.observe(canvasRef.current!);
    return () => observer.disconnect();
  }, []);

  return <canvas ref={canvasRef} className="backdrop" />;
}
