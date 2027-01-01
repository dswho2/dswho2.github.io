import { createContext, useContext, useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import type { Observable } from '../lib/observable';
import type { Frame } from './stages/Stage';
import type { Scene } from './Scene';

/** Null until the scene has loaded, and for good when the browser cannot draw it. The page works either way. */
export const SceneContext = createContext<Scene | null>(null);

export const useScene = (): Scene | null => useContext(SceneContext);

/** Runs after every frame. For moving elements along with the scene, without going through React. */
export function useSceneFrame(callback: (scene: Scene, frame: Frame) => void): void {
  const scene = useScene();
  const onFrame = useEffectEvent(callback);
  useEffect(() => scene?.onFrame((frame) => onFrame(scene, frame)), [scene]);
}

const neverChanges = () => () => undefined;

export function useObservable<T>(observable: Observable<T> | undefined, fallback: T): T {
  return useSyncExternalStore(
    observable?.subscribe ?? neverChanges,
    () => (observable ? observable.value : fallback),
    () => fallback,
  );
}
