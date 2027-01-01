import { useEffect, useRef } from 'react';

interface CountUpProps {
  to: number;
  duration: number; // milliseconds
  suffix?: string;
}

const format = (value: number, suffix: string) => `${Math.round(value).toLocaleString('en-US')}${suffix}`;

/** A number that runs up to its value. Screen readers only get the value. */
export function CountUp({ to, duration, suffix = '' }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const element = ref.current!;
    const start = performance.now();
    let request = 0;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / duration);
      element.textContent = format(to * (1 - (1 - t) ** 3), suffix);
      if (t < 1) request = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(request);
  }, [to, duration, suffix]);

  return (
    <>
      <span ref={ref} aria-hidden="true">
        {format(to, suffix)}
      </span>
      <span className="visually-hidden">{format(to, suffix)}</span>
    </>
  );
}
