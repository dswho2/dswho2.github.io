import { useEffect, useEffectEvent } from 'react';
import { clamp } from '../lib/math';
import { MARK_COLORS } from '../scene/GlobeMarks';
import type { Scene } from '../scene/Scene';
import { countryOutline } from './countryOutlines';
import type { Result } from './score';
import type { Game } from './useGame';

const { guess: GUESS, answer: ANSWER } = MARK_COLORS;
const KEY_STEP = 0.09; // radians
const FINE_KEY_STEP = 0.02;

/** Shows the state of the game on the globe: the pin, the answer with its country, and all five at the end. */
export function useGlobeMarks(scene: Scene, { phase, pin, results, round }: Game): void {
  useEffect(() => {
    const { globe } = scene.stages;
    const { marks } = globe;
    let isCurrent = true;
    marks.clear();

    const reveal = ({ city, guess }: Result, delay: number, isQuick: boolean) => {
      const landing = delay + (isQuick ? 0.7 : 1.45);
      marks.pin(guess, GUESS, delay);
      marks.arc(guess, city, delay + (isQuick ? 0 : 0.45), isQuick ? 0.7 : 1);
      marks.pin(city, ANSWER, landing, 1.5);
      const startedAt = performance.now();
      countryOutline(city).then(
        (lines) => {
          if (!isCurrent) return;
          const waited = (performance.now() - startedAt) / 1000;
          marks.outline(lines, city, Math.max(0, landing - waited), isQuick ? 2400 : 4200);
          scene.invalidate();
        },
        (error: unknown) => console.error(`Could not draw the country of ${city.name}.`, error),
      );
      return landing;
    };

    if (phase === 'ask') {
      globe.zoomTo(1);
      if (pin) marks.pin(pin, GUESS, 0);
    } else if (phase === 'reveal') {
      const result = results[round]!;
      const landing = reveal(result, 0, false);
      globe.pulse(result.city, landing);
      globe.frameBoth(result.guess, result.city);
    } else {
      results.forEach((result, i) => reveal(result, 0.3 + i * 0.35, true));
      globe.zoomTo(1);
      globe.setFinale(true);
    }
    scene.invalidate();
    return () => {
      isCurrent = false;
      if (phase === 'end') globe.setFinale(false);
    };
  }, [scene, phase, pin, results, round]);
}

/** Taps, the wheel, pinching and the keyboard. Turning the globe by hand is part of the scene. */
export function useGlobeControls(scene: Scene, actions: { onPlace: Game['movePin']; onConfirm(): void; onClose(): void; onKeys(isUsed: boolean): void }): void {
  const placeAt = useEffectEvent((point: { x: number; y: number }) => {
    const place = scene.stages.globe.placeAt(point);
    if (place) actions.onPlace(place);
  });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const { globe } = scene.stages;
    if (event.key === 'Escape') {
      actions.onClose();
      return;
    }
    const direction = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (direction) {
      event.preventDefault();
      const step = event.shiftKey ? FINE_KEY_STEP : KEY_STEP;
      globe.nudge(direction[0]! * step, direction[1]! * step);
      actions.onKeys(true);
      scene.invalidate();
      return;
    }
    // On a button or a link, these keys already have a meaning.
    if (event.target instanceof Element && event.target.closest('a, button')) return;
    if (event.key === ' ') {
      event.preventDefault();
      placeAt(globe.screen);
    } else if (event.key === 'Enter') {
      actions.onConfirm();
    }
  });
  const onTap = useEffectEvent((point: { x: number; y: number }) => {
    actions.onKeys(false);
    placeAt(point);
  });

  useEffect(() => {
    const { globe } = scene.stages;
    const listeners = new AbortController();
    const { signal } = listeners;
    const stopTaps = globe.onTap(onTap);
    const zoomBy = (factor: number) => {
      globe.zoomBy(factor);
      scene.invalidate();
    };
    addEventListener('keydown', onKeyDown, { signal });
    addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        zoomBy(Math.exp(-clamp(event.deltaY, -200, 200) * 0.0016));
      },
      { signal, passive: false },
    );

    const fingers = new Map<number, { x: number; y: number }>();
    let gap = 0;
    addEventListener(
      'pointerdown',
      ({ pointerId, pointerType, clientX, clientY }) => {
        if (pointerType === 'touch') fingers.set(pointerId, { x: clientX, y: clientY });
        gap = 0;
      },
      { signal },
    );
    addEventListener(
      'pointermove',
      ({ pointerId, clientX, clientY }) => {
        if (!fingers.has(pointerId)) return;
        fingers.set(pointerId, { x: clientX, y: clientY });
        if (fingers.size !== 2) return;
        const [a, b] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (gap) zoomBy(distance / gap);
        gap = distance;
      },
      { signal },
    );
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(
        type,
        ({ pointerId }) => {
          fingers.delete(pointerId);
          gap = 0;
        },
        { signal },
      );
    }
    return () => {
      listeners.abort();
      stopTaps();
    };
  }, [scene]);
}
