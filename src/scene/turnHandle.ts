import type { Handle, Point } from './stages/Stage';
import type { Turntable } from './Turntable';

/** A handle that turns something. `toTurn` changes a pointer movement, in CSS pixels, into radians. */
export const turnHandle = (
  turntable: Turntable,
  toTurn: (from: Point, to: Point) => { dx: number; dy: number },
): Handle => ({
  isGrabbable: true,
  grab: () => turntable.hold(),
  drag: (from, to, seconds) => {
    const { dx, dy } = toTurn(from, to);
    turntable.move(dx, dy, seconds);
  },
  release: () => turntable.release(),
});
