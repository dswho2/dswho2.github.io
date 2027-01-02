import { useRef, type KeyboardEvent } from 'react';
import type { Project } from '../content/types';
import { GALAXIES, GALAXY_IDS } from '../scene/models/galaxies';
import { useObservable, useScene, useSceneFrame } from '../scene/SceneContext';
import { GalaxyPicker } from './GalaxyPicker';
import { ProjectDetails } from './ProjectDetails';
import { layOutStarLabels, type Star } from './starLabels';
import { boxAt, useBoxes } from './useBoxes';
import styles from './Projects.module.css';

/** Projects as stars. The galaxy is a dial, and the star at the front is the one being shown. */
export function Projects({ projects }: { projects: readonly Project[] }) {
  const scene = useScene();
  const stage = scene?.stages.galaxy;
  const active = useObservable(stage?.active, 0);
  const galaxy = GALAXIES[useObservable(stage?.galaxy, GALAXY_IDS[0]!)];
  const pinRef = useRef<HTMLDivElement>(null);
  const starRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const starBoxes = useBoxes(pinRef, '[data-star]');
  const panelBoxes = useBoxes(pinRef, '[data-panel]');

  useSceneFrame((activeScene, { viewport }) => {
    const pin = pinRef.current!;
    const presence = activeScene.presence('galaxy');
    pin.style.opacity = String(presence);
    pin.style.visibility = presence ? 'visible' : 'hidden';
    if (!presence) return;

    pin.toggleAttribute('data-hole', activeScene.stages.galaxy.hole.isOpen);
    const pinTop = activeScene.pinTop('galaxy');
    const stars = projects.map((_, index): Star => {
      const { x, y } = activeScene.toScreen(activeScene.stages.galaxy.starPosition(index));
      return { index, x, y: y - pinTop, width: boxAt(starBoxes.current, index).width };
    });
    const [details, picker] = [boxAt(panelBoxes.current, 0), boxAt(panelBoxes.current, 1)];
    const labels = layOutStarLabels(stars, activeScene.stages.galaxy.active.value, { viewport, details, picker });
    for (const { index, x, y, side, state } of labels) {
      const star = starRefs.current[index]!;
      star.style.transform = `translate(${x}px, ${y}px)`;
      star.dataset.side = side;
      star.dataset.state = state;
    }
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (!stage || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
    event.preventDefault();
    stage.step(event.key === 'ArrowRight' ? 1 : -1);
  };

  return (
    <section data-stage="galaxy" className={styles.projects} onKeyDown={onKeyDown}>
      <span id="projects" className={styles.anchor} />
      <h2 className={styles.heading}>Projects</h2>
      <div ref={pinRef} className={styles.pin}>
        <div className="scene-only">
          {projects.map(({ title }, i) => (
            <button
              key={title}
              ref={(node) => void (starRefs.current[i] = node)}
              type="button"
              data-star
              className={styles.star}
              aria-pressed={i === active}
              onClick={() => stage?.select(i)}
            >
              {title}
            </button>
          ))}
        </div>
        <div className={styles.details} data-panel data-no-drag>
          <ul className={styles.entries}>
            {projects.map((project, i) => (
              <li key={project.title} className={styles.entry} data-active={i === active}>
                <ProjectDetails project={project} />
              </li>
            ))}
          </ul>
          <div className={`${styles.stepper} scene-only`}>
            <button type="button" aria-label="Previous project" onClick={() => stage?.step(-1)}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M12 4l-6 6 6 6" />
              </svg>
            </button>
            <span role="status">
              <span className="visually-hidden">{projects[active]?.title}, </span>
              {active + 1} of {projects.length}
            </span>
            <button type="button" aria-label="Next project" onClick={() => stage?.step(1)}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M8 4l6 6-6 6" />
              </svg>
            </button>
          </div>
        </div>
        <p className={`${styles.galaxyName} scene-only`}>
          <b>{galaxy.name}</b>
          <br />
          {galaxy.description}
        </p>
        <GalaxyPicker />
      </div>
    </section>
  );
}
