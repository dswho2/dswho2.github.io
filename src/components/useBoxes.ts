import { useEffect, useRef, type RefObject } from 'react';

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const EMPTY: Box = { top: 0, left: 0, width: 0, height: 0 };

/**
 * Keeps the layout boxes of some elements at hand, relative to their offset parent. Frame callbacks read these instead
 * of asking the browser, which would force it to lay out the page again in the middle of a frame.
 */
export function useBoxes(containerRef: RefObject<HTMLElement | null>, selector: string): RefObject<Box[]> {
  const boxesRef = useRef<Box[]>([]);

  useEffect(() => {
    const elements = [...containerRef.current!.querySelectorAll<HTMLElement>(selector)];
    const measure = () => {
      boxesRef.current = elements.map((element) => ({
        top: element.offsetTop,
        left: element.offsetLeft,
        width: element.offsetWidth,
        height: element.offsetHeight,
      }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of elements) observer.observe(element);
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, [containerRef, selector]);

  return boxesRef;
}

export const boxAt = (boxes: Box[], index: number): Box => boxes[index] ?? EMPTY;
