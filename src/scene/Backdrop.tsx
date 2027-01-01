import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SceneContent } from './stages';
import type { Scene } from './Scene';
import { SceneContext } from './SceneContext';
import styles from './Backdrop.module.css';

interface BackdropProps {
  content: SceneContent;
  children: ReactNode;
}

/**
 * Puts the scene behind the page. Its code loads separately, after the text is on screen. The class `scene` on the
 * document is set in index.html and switches the layout. When drawing fails it is removed, which leaves a plain page.
 */
export function Backdrop({ content, children }: BackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains('scene')) return;
    let isCurrent = true;
    let created: Scene | null = null;
    const fallBack = (error: unknown) => {
      console.error('The background could not be drawn.', error);
      root.classList.remove('scene');
    };
    import('./Scene')
      .then((module) => {
        if (!isCurrent) return;
        created = new module.Scene({ canvas: canvasRef.current!, page: pageRef.current!, content });
        setScene(created);
      })
      .catch(fallBack);
    return () => {
      isCurrent = false;
      created?.dispose();
      setScene(null);
    };
  }, [content]);

  return (
    <SceneContext value={scene}>
      <canvas ref={canvasRef} className={styles.canvas} data-ready={scene !== null} aria-hidden="true" />
      <div ref={pageRef} className={styles.page}>
        {children}
      </div>
    </SceneContext>
  );
}
