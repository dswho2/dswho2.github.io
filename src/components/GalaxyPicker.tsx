import { useEffect, useRef } from 'react';
import { GALAXIES, GALAXY_IDS, type GalaxyId } from '../scene/models/galaxies';
import { useObservable, useScene } from '../scene/SceneContext';
import styles from './GalaxyPicker.module.css';

export function GalaxyPicker() {
  const scene = useScene();
  const stage = scene?.stages.galaxy;
  const current = useObservable(stage?.galaxy, GALAXY_IDS[0]!);
  const listRef = useRef<HTMLDivElement>(null);

  // The pictures are drawn after everything that matters more.
  useEffect(() => {
    if (!scene) return;
    let isCurrent = true;
    void import('../scene/galaxyThumbnail').then(async ({ drawGalaxyThumbnail }) => {
      for (const canvas of listRef.current?.querySelectorAll('canvas') ?? []) {
        await new Promise((resolve) => setTimeout(resolve));
        if (!isCurrent) return;
        drawGalaxyThumbnail(canvas, canvas.dataset.galaxy as GalaxyId);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [scene]);

  const choose = (id: GalaxyId, button: HTMLElement) => {
    stage?.choose(id);
    // On phones the row scrolls sideways. This brings the next choices into reach.
    const list = listRef.current!;
    list.scrollTo({ left: button.offsetLeft - (list.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
  };

  return (
    <div
      ref={listRef}
      className={`${styles.picker} scene-only`}
      role="group"
      aria-label="Galaxy"
      data-panel
      data-no-drag
    >
      {GALAXY_IDS.map((id) => (
        <button key={id} type="button" aria-pressed={id === current} onClick={(event) => choose(id, event.currentTarget)}>
          <canvas width="112" height="64" data-galaxy={id} aria-hidden="true" />
          {GALAXIES[id].name}
        </button>
      ))}
    </div>
  );
}
