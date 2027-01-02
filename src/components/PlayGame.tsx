import { lazy, Suspense, useEffect, useEffectEvent, useRef, type RefObject } from 'react';
import { layoutScale } from '../lib/framing';
import { clamp } from '../lib/math';
import { useScene, useSceneFrame } from '../scene/SceneContext';
import button from './Button.module.css';
import styles from './PlayGame.module.css';

const loadGame = () => import('../game/FiveCities');
const FiveCities = lazy(loadGame);
/** Opens the game straight away. `/game/` leads here. */
const GAME_HASH = '#game';
/** What the button and the line below it need, in pixels. */
const ROOM = 100;

interface PlayGameProps {
  /** The button stays clear of this text. */
  aboutTextRef: RefObject<HTMLElement | null>;
  isPlaying: boolean;
  onChange(isPlaying: boolean): void;
}

/** The way into the game: a button under the globe, a tap on the globe, or a link. Its code loads when it is opened. */
export function PlayGame({ aboutTextRef, isPlaying, onChange }: PlayGameProps) {
  const scene = useScene();
  const promptRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useSceneFrame((current, { viewport }) => {
    const { globe } = current.stages;
    const { style } = promptRef.current!;
    const presence = current.presence('globe');
    // It can take the focus as soon as the game ends, before it has faded in.
    style.visibility = presence && !isPlaying ? 'visible' : 'hidden';
    style.opacity = (presence * clamp(1 - globe.focus * 3)).toFixed(2);
    if (!presence) return;
    const { x, y, radius } = globe.screen;
    const isPortrait = viewport.orientation === 'portrait';
    const below = y + radius + (isPortrait ? -26 : 14 * layoutScale(viewport));
    const lowest = (isPortrait ? aboutTextRef.current!.getBoundingClientRect().top : viewport.height) - ROOM * layoutScale(viewport);
    style.transform = `translate(${x}px, ${Math.min(lowest, below)}px) translateX(-50%)`;
  });

  const play = useEffectEvent(() => onChange(true));
  useEffect(() => {
    if (!scene || isPlaying) return;
    return scene.stages.globe.onTap(play);
  }, [scene, isPlaying]);

  useEffect(() => {
    if (!scene) return;
    const follow = () => location.hash === GAME_HASH && play();
    follow();
    addEventListener('hashchange', follow);
    return () => removeEventListener('hashchange', follow);
  }, [scene]);

  const close = () => {
    if (location.hash === GAME_HASH) history.replaceState(null, '', location.pathname + location.search);
    // Only what is visible can take the focus.
    promptRef.current!.style.visibility = 'visible';
    buttonRef.current!.focus({ preventScroll: true });
    onChange(false);
  };

  return (
    <>
      <div ref={promptRef} className={`${styles.prompt} scene-only`}>
        <button
          ref={buttonRef}
          type="button"
          className={button.button}
          onClick={() => onChange(true)}
          onPointerEnter={() => void loadGame()}
        >
          Play Five Cities
        </button>
        <span>Find today’s five on the globe</span>
      </div>
      {scene && isPlaying && (
        <Suspense>
          <FiveCities scene={scene} onClose={close} />
        </Suspense>
      )}
    </>
  );
}
