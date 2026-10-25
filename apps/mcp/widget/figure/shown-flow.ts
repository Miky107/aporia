import { presentationView } from "../../src/shared/presentation-view.js";
import { appliedOf, changedParams, NOTHING_APPLIED, shownFocus } from "./shown.js";
import type { Applied } from "./shown.js";
import type { ShellHost } from "./shell-host.js";
import type { FigureSession } from "./session.js";
import type { ShowMeta, FigureViewState } from "../../src/shared/types.js";
import type { ControlsView } from "./view/controls.js";
import type { SelectionFlow } from "./selection.js";
import { restoreView } from "./view-state.js";
interface ShownPort {
  readonly controls: () => ControlsView | undefined;
  readonly view: () => FigureViewState;
  readonly setView: (view: FigureViewState) => void;
  readonly selection: SelectionFlow;
  readonly changed: () => void;
}
/** Apply authored changes independently of reader gestures and retained view state. */
export class ShownFlow {
  private applied: Applied = NOTHING_APPLIED;
  private prior: ShowMeta | undefined;
  constructor(
    private readonly host: ShellHost,
    private readonly port: ShownPort,
  ) {}
  reset(meta?: ShowMeta): void {
    this.applied = meta ? appliedOf(meta) : NOTHING_APPLIED;
    this.prior = meta;
  }
  apply(session: FigureSession): void {
    const meta = this.host.model().meta;
    if (!meta) return;
    const view = presentationView(this.port.view(), this.prior, meta);
    this.port.setView(view);
    const params = changedParams(meta, session.scene.instance.params, this.applied);
    if (Object.keys(params).length) session.setParams(params);
    this.port.controls()?.sync(session.scene.instance.params);
    const next = appliedOf(meta);
    this.focus(session, shownFocus(meta), next);
    if (next.presentation !== this.applied.presentation) {
      session.present?.(
        meta.presentation,
        meta.transition === "animate" && this.applied !== NOTHING_APPLIED,
      );
      session.restoreView?.({ cameras: view.cameras });
    }
    if (this.applied === NOTHING_APPLIED)
      restoreView(session, this.port.view(), this.port.selection);
    this.applied = next;
    this.prior = meta;
    this.port.changed();
  }
  private focus(session: FigureSession, focus: readonly string[], next: Applied): void {
    if (next.focus === this.applied.focus || (!focus.length && this.applied === NOTHING_APPLIED))
      return;
    session.focus(focus);
    this.host.layout().stage.markSelected(focus);
  }
}
