import type { Session } from "../session.js";
import { toNdc } from "./pick.js";

/** Drag a declared part to change its model parameter; the background still orbits the camera. */
export function bindPieceDrags(s: Session): () => void {
  let active:
    | {
        pointer: number;
        x: number;
        start: number;
        value: number;
        drag: NonNullable<Session["options"]["drags"]>[number];
      }
    | undefined;
  const down = (e: PointerEvent): void => {
    const ndc = toNdc(e.clientX, e.clientY, s.canvas.getBoundingClientRect());
    const id = s.picker.pick(ndc, s.camera, s.graph.root);
    const drag = s.options.drags?.find((d) => d.target === id);
    if (!drag || !s.options.onParamInput || e.button > 0) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    s.canvas.setPointerCapture(e.pointerId);
    const start = s.graph.scope[drag.param] ?? drag.min;
    active = { pointer: e.pointerId, x: e.clientX, start, value: start, drag };
  };
  const move = (e: PointerEvent): void => {
    if (!active || e.pointerId !== active.pointer) return;
    e.stopImmediatePropagation();
    const { drag, start, x } = active;
    const width = Math.max(s.canvas.getBoundingClientRect().width, 1);
    const raw = start + ((e.clientX - x) / width) * (drag.max - drag.min);
    const snapped =
      drag.step > 0 ? drag.min + Math.round((raw - drag.min) / drag.step) * drag.step : raw;
    active.value = Math.min(drag.max, Math.max(drag.min, snapped));
    s.options.onParamInput?.(drag.param, active.value);
  };
  const up = (e: PointerEvent): void => {
    if (!active || e.pointerId !== active.pointer) return;
    e.stopImmediatePropagation();
    s.options.onParamSettle?.(active.drag.param, active.value);
    active = undefined;
  };
  s.canvas.addEventListener("pointerdown", down, true);
  s.canvas.addEventListener("pointermove", move, true);
  s.canvas.addEventListener("pointerup", up, true);
  s.canvas.addEventListener("pointercancel", up, true);
  return () => {
    s.canvas.removeEventListener("pointerdown", down, true);
    s.canvas.removeEventListener("pointermove", move, true);
    s.canvas.removeEventListener("pointerup", up, true);
    s.canvas.removeEventListener("pointercancel", up, true);
  };
}
