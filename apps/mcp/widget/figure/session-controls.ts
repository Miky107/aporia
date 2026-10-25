import type { ShellHost } from "./shell-host.js";
import type { FigureSession } from "./session.js";
import { controlsView, type ControlsView } from "./view/controls.js";
import { mount } from "../shared/dom.js";
/** Control wiring is shared across every prepared scene version. */
export function sessionControls(
  session: FigureSession,
  host: ShellHost,
  hooks: {
    readonly input: (name: string, value: number) => void;
    readonly settle: (name: string, value: number) => void;
  },
): ControlsView | undefined {
  if (!session.controls.length) return;
  const controls = controlsView(session.controls, {
    text: host.text(),
    reducedMotion: host.reducedMotion,
    onInput: hooks.input,
    onSettle: (control, value) => {
      hooks.settle(control.param, value);
    },
  });
  controls.sync(session.scene.instance.params);
  mount(host.layout().controlsSlot, controls.el);
  return controls;
}
