import type { SceneControl } from "@aporia/scene-runtime";
import { snapped } from "./targets.js";

/** Drag across a plot to sweep its primary continuous control; marks keep their own drags. */
export function bindSweep(
  host: HTMLElement,
  controls: readonly SceneControl[],
  hooks: {
    allowed(): boolean;
    input(param: string, value: number): void;
    settle(param: string, value: number): void;
  },
): () => void {
  const control = controls.find((c) => c.kind === "slider");
  let active: { id: number; value: number } | undefined;
  const valueAt = (x: number): number | undefined => {
    const line = host.querySelector("[data-primitive='axes'] > line");
    const box = line?.getBoundingClientRect();
    if (!box || box.width <= 0 || !control) return undefined;
    return snapped(
      control,
      control.min + ((x - box.left) / box.width) * (control.max - control.min),
    );
  };
  const down = (event: PointerEvent): void => {
    if (
      !control ||
      !hooks.allowed() ||
      (event.target instanceof Element && event.target.closest("[data-draggable]"))
    )
      return;
    const value = valueAt(event.clientX);
    if (value === undefined) return;
    event.preventDefault();
    host.setPointerCapture(event.pointerId);
    active = { id: event.pointerId, value };
    hooks.input(control.param, value);
  };
  const move = (event: PointerEvent): void => {
    if (!active || event.pointerId !== active.id || !control) return;
    const value = valueAt(event.clientX);
    if (value === undefined) return;
    active.value = value;
    hooks.input(control.param, value);
  };
  const up = (event: PointerEvent): void => {
    if (!active || !control || event.pointerId !== active.id) return;
    hooks.settle(control.param, active.value);
    active = undefined;
  };
  host.addEventListener("pointerdown", down);
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerup", up);
  host.addEventListener("pointercancel", up);
  return () => {
    host.removeEventListener("pointerdown", down);
    host.removeEventListener("pointermove", move);
    host.removeEventListener("pointerup", up);
    host.removeEventListener("pointercancel", up);
  };
}
