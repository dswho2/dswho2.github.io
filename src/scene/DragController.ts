import type { Handle, Point } from './stages/Stage';

/** Movement below this is a tap. Fingers are less steady than a mouse. */
const DRAG_THRESHOLD = { mouse: 5, touch: 8 }; // pixels
/** Interface on top of the scene that should never start a drag. */
const IGNORED = 'a, [data-no-drag]';

interface ActiveDrag {
  pointerId: number;
  handle: Handle;
  origin: Point;
  last: Point;
  lastTime: number;
  threshold: number;
  moved: boolean;
}

/** Lets visitors grab whatever handle the scene offers under the pointer. */
export class DragController {
  private drag: ActiveDrag | null = null;
  private swallowClick = false;
  private readonly findHandle: (point: Point) => Handle | null;
  private readonly listeners = new AbortController();

  constructor(findHandle: (point: Point) => Handle | null) {
    this.findHandle = findHandle;
    const options = { signal: this.listeners.signal };
    addEventListener('pointerdown', this.onDown, options);
    addEventListener('pointermove', this.onMove, options);
    addEventListener('pointerup', this.onUp, options);
    addEventListener('pointercancel', this.onCancel, options);
    addEventListener('blur', this.onCancel, options);
    addEventListener('click', this.onClick, { ...options, capture: true });
    for (const type of ['selectstart', 'dragstart']) {
      addEventListener(type, (event) => this.drag && event.preventDefault(), options);
    }
  }

  get isDragging(): boolean {
    return this.drag !== null;
  }

  dispose(): void {
    this.end('cancel');
    this.listeners.abort();
  }

  private handleUnder(event: PointerEvent): Handle | null {
    if (!(event.target instanceof Element) || event.target.closest(IGNORED)) return null;
    const handle = this.findHandle({ x: event.clientX, y: event.clientY });
    return handle && !handle.includesButtons && event.target.closest('button') ? null : handle;
  }

  private onDown = (event: PointerEvent): void => {
    this.swallowClick = false;
    // A second finger makes it a pinch, so the first one no longer counts as a tap.
    if (this.drag) this.drag.moved = true;
    if (event.button !== 0 || this.drag) return;
    const handle = this.handleUnder(event);
    if (!handle) return;
    const point = { x: event.clientX, y: event.clientY };
    this.drag = {
      pointerId: event.pointerId,
      handle,
      origin: point,
      last: point,
      lastTime: event.timeStamp,
      threshold: DRAG_THRESHOLD[event.pointerType === 'touch' ? 'touch' : 'mouse'],
      moved: false,
    };
    handle.grab();
    if (handle.isGrabbable && !handle.isPressable) document.body.dataset.cursor = 'grabbing';
  };

  private onMove = (event: PointerEvent): void => {
    const { drag } = this;
    if (!drag) {
      if (event.pointerType !== 'touch') this.hover(event);
      return;
    }
    if (event.pointerId !== drag.pointerId) return;
    const point = { x: event.clientX, y: event.clientY };
    drag.moved ||= Math.hypot(point.x - drag.origin.x, point.y - drag.origin.y) >= drag.threshold;
    if (!drag.moved) return;
    if (drag.handle.isGrabbable) document.body.dataset.cursor = 'grabbing';
    drag.handle.drag(drag.last, point, Math.max(0.008, (event.timeStamp - drag.lastTime) / 1000));
    drag.last = point;
    drag.lastTime = event.timeStamp;
  };

  private onUp = (event: PointerEvent): void => {
    if (event.pointerId === this.drag?.pointerId) this.end(this.drag.moved ? 'drag' : 'tap');
  };

  private onCancel = (event: Event): void => {
    if (event instanceof PointerEvent && event.pointerId !== this.drag?.pointerId) return;
    this.end('cancel');
  };

  private end(outcome: Parameters<Handle['release']>[0]): void {
    const { drag } = this;
    if (!drag) return;
    this.drag = null;
    this.swallowClick = drag.moved;
    drag.handle.release(outcome, drag.last);
    delete document.body.dataset.cursor;
  }

  /** The browser sends a click after a drag too, which would press whatever is under the pointer by then. */
  private onClick = (event: MouseEvent): void => {
    if (!this.swallowClick) return;
    this.swallowClick = false;
    event.preventDefault();
    event.stopPropagation();
  };

  private hover(event: PointerEvent): void {
    const handle = this.handleUnder(event);
    if (handle?.isPressable) document.body.dataset.cursor = 'pointer';
    else if (handle?.isGrabbable) document.body.dataset.cursor = 'grab';
    else delete document.body.dataset.cursor;
  }
}
