import { useEffect, useEffectEvent, useState } from 'react';
import { clamp } from '../lib/math';
import type { Scene } from '../scene/Scene';
import type { Atlas } from './globe/Atlas';
import { Flight } from './flight';
import { GlobeMap, OUTLINES } from './globe/GlobeMap';
import { loadWorld } from './globe/loadWorld';
import { FINALE_TIMING, revealFlight, type Findings } from './reveal';
import type { Result } from './score';
import type { Game } from './useGame';

const KEY_STEP = 0.09; // radians
const FINE_KEY_STEP = 0.02;

/** Puts the map of the game on the globe. Until the atlas has loaded, or if it cannot, the game runs on the dotted one. */
export function useGlobeMap(scene: Scene): { map: GlobeMap; atlas: Atlas | null } {
  const [map] = useState(() => new GlobeMap());
  const [atlas, setAtlas] = useState<Atlas | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const detach = scene.stages.globe.attach(map);
    loadWorld().then(
      (world) => {
        if (!isCurrent) return;
        map.show(world.atlas, world.satellite);
        setAtlas(world.atlas);
        scene.invalidate();
      },
      (error: unknown) => console.error('Could not load the map.', error),
    );
    return () => {
      isCurrent = false;
      detach();
      map.dispose();
    };
  }, [scene, map]);

  return { map, atlas };
}

/** Shows the state of the game on the globe: the pin, then the way to the city, and all five at the end. */
export function useGlobeMarks(
  scene: Scene,
  map: GlobeMap,
  { phase, pin, results, round }: Game,
  findings: readonly Findings[],
): void {
  useEffect(() => {
    map.clear();
    if (phase === 'ask') {
      if (pin) map.pin(pin, 'guess', 0);
    } else if (phase === 'reveal') {
      const result = results[round]!;
      const { guess, city } = result;
      const flight = revealFlight(result);
      map.pin(guess, 'guess', 0);
      map.flight(flight);
      map.pin(city, 'answer', flight.landing);
      map.pulse(city, flight.landing);
      if (findings[round]) outlineCountries(map, findings[round], result, flight);
    } else {
      results.forEach(({ guess, city }, i) => {
        const start = FINALE_TIMING.first + i * FINALE_TIMING.step;
        const flight = new Flight(guess, city, start, () => FINALE_TIMING.flightDuration);
        map.pin(guess, 'guess', start);
        map.flight(flight);
        map.pin(city, 'answer', flight.landing);
        if (findings[i]) map.outline(findings[i].cityCountry, city, flight.landing, OUTLINES.cityInFinale);
      });
    }
    map.commit();
    scene.invalidate();
  }, [scene, map, phase, pin, results, round, findings]);

  useEffect(() => {
    const { globe } = scene.stages;
    if (phase === 'reveal') {
      globe.follow(revealFlight(results[round]!));
    } else {
      globe.zoomTo(1);
    }
    globe.setFinale(phase === 'end');
    scene.invalidate();
    return () => globe.setFinale(false);
  }, [scene, phase, results, round]);
}

/** Each country lights up as the line gets to it. The one of the city comes last, on top of its neighbors. */
function outlineCountries(
  map: GlobeMap,
  { guessed, cityCountry, isRightCountry, crossed }: Findings,
  { guess, city }: Result,
  flight: Flight,
): void {
  for (const { country, at, progress } of crossed) map.outline(country, at, flight.timeAt(progress), OUTLINES.crossed);
  if (guessed?.isLand && !isRightCountry) map.outline(guessed, guess, 0.1, OUTLINES.guessed);
  map.outline(cityCountry, city, flight.landing, OUTLINES.city);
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
