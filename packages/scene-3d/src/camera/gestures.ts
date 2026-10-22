/** Pointer and wheel input on one element, reported as plain intents. No camera state lives here. */

/** Travel in CSS pixels below which a press and release counts as a tap, not a drag. */
export const TAP_PX = 4;

interface Point {
  readonly x: number;
  readonly y: number;
}

export interface GestureSink {
  readonly onPress: () => void;
  /** One pointer moved by (dx, dy) CSS pixels. */
  readonly onDrag: (dx: number, dy: number) => void;
  /** Two pointers changed their separation by `factor`; below 1 means they moved apart. */
  readonly onPinch: (factor: number) => void;
  readonly onWheel: (deltaY: number) => void;
  /** The last pointer lifted after moving at most `TAP_PX`, at client coordinates (x, y). */
  readonly onTap: (x: number, y: number) => void;
  /** The last pointer lifted, whether or not it was a tap. */
  readonly onRelease: () => void;
}

const separation = (points: ReadonlyMap<number, Point>): number => {
  const [a, b] = [...points.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
};

/** Attaches pointer and wheel listeners that feed `sink`; returns the function that removes them. */
export function attachGestures(el: HTMLElement, sink: GestureSink): () => void {
  const pointers = new Map<number, Point>();
  let pinch = 0;
  let travel = 0;
  let multiTouch = false;

  const pinchStep = (): void => {
    const distance = separation(pointers);
    if (pinch > 0 && distance > 0) sink.onPinch(pinch / distance);
    pinch = distance;
  };
  const onDown = (e: PointerEvent): void => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = separation(pointers);
    if (pointers.size === 1) {
      travel = 0;
      multiTouch = false;
    } else multiTouch = true;
    sink.onPress();
    el.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent): void => {
    const last = pointers.get(e.pointerId);
    if (last === undefined) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    travel += Math.hypot(e.clientX - last.x, e.clientY - last.y);
    if (pointers.size >= 2) {
      pinchStep();
      return;
    }
    sink.onDrag(e.clientX - last.x, e.clientY - last.y);
  };
  const onUp = (e: PointerEvent): void => {
    if (!pointers.delete(e.pointerId)) return;
    pinch = separation(pointers);
    if (pointers.size > 0) return;
    if (e.type === "pointerup" && !multiTouch && travel <= TAP_PX) sink.onTap(e.clientX, e.clientY);
    sink.onRelease();
  };
  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    sink.onWheel(e.deltaY);
  };

  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  el.addEventListener("wheel", onWheel, { passive: false });

  return () => {
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onUp);
    el.removeEventListener("pointercancel", onUp);
    el.removeEventListener("wheel", onWheel);
  };
}
