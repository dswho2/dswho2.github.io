import { useRef } from 'react';
import { useScene, useSceneFrame } from '../scene/SceneContext';
import styles from './BoatButton.module.css';

/** Covers the boat in the scene, so that it can be reached by keyboard and dragged on a touch screen. */
export function BoatButton({ onOpen }: { onOpen(): void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const openedRef = useRef<'no' | 'pressed' | 'reading'>('no');
  const scene = useScene();

  useSceneFrame(({ stages }) => {
    const { screen, mesh } = stages.sea.boat;
    const { x, y, radius } = screen;
    // A jump down the page can skip the frame in which the boat would have noticed that it is out of reach.
    const isReachable = screen.isReachable && mesh.visible;
    const { style } = buttonRef.current!;
    style.visibility = isReachable ? 'visible' : 'hidden';
    if (!isReachable) {
      if (openedRef.current === 'pressed') openedRef.current = 'reading';
      return;
    }
    style.width = style.height = `${2 * radius}px`;
    style.transform = `translate(${x - radius}px, ${y - radius}px)`;
    // The button is hidden while the resume is read, so the browser cannot give the focus back to it by itself.
    if (openedRef.current !== 'reading') return;
    openedRef.current = 'no';
    if (document.activeElement === document.body) buttonRef.current!.focus({ preventScroll: true });
  });

  const light = (isLit: boolean) => {
    scene?.stages.sea.boat.setHovered(isLit);
    scene?.invalidate();
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`${styles.boat} scene-only`}
      aria-label="Open the resume"
      onClick={() => {
        openedRef.current = 'pressed';
        onOpen();
      }}
      onPointerEnter={({ pointerType }) => light(pointerType !== 'touch')}
      onPointerLeave={() => light(false)}
      onFocus={({ target }) => light(target.matches(':focus-visible'))}
      onBlur={() => light(false)}
    />
  );
}
