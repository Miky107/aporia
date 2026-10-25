import { snapParameter } from "@aporia/core";
import type { SceneControl } from "@aporia/scene-runtime";
import type { ControlsOptions } from "./controls.js";
/** Keep partial drafts local; commit exact inputs consistently on blur or Enter. */
export function bindQuantityInput(port: {
  input: HTMLInputElement;
  control: SceneControl;
  options: ControlsOptions;
  show(value: number, commit?: boolean): void;
  current(): number;
}): void {
  const { input, control, options } = port;
  let dirty = false;
  const commit = (): void => {
    if (!dirty) return;
    dirty = false;
    if (!Number.isFinite(input.valueAsNumber)) {
      port.show(port.current(), true);
      return;
    }
    const value = snapParameter(input.valueAsNumber, control);
    port.show(value, true);
    options.onInput(control.param, value);
    options.onSettle(control, value);
  };
  input.addEventListener("input", () => {
    dirty = true;
    if (!Number.isFinite(input.valueAsNumber) || !input.validity.valid) return;
    const value = snapParameter(input.valueAsNumber, control);
    port.show(value);
    options.onInput(control.param, value);
  });
  input.addEventListener("change", () => {
    commit();
  });
  if (input.type !== "number") return;
  input.addEventListener("blur", () => {
    commit();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    commit();
  });
}
