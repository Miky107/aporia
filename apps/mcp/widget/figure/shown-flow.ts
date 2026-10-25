import type { FigureModel } from "./state/machine.js";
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
  refresh(next: FigureModel, replaceModel: (model: FigureModel) => void): string | undefined {
    const previous = this.host.model();
    replaceModel(next);
    try {
      const session = this.host.session();
      if (session) {
        this.apply(session);
        session.reveal(next.phase);
      }
      return undefined;
    } catch (error) {
      replaceModel(previous);
      return error instanceof Error ? error.message : "presentation failure";
    }
  }
  apply(session: FigureSession): void {
    const meta = this.host.model().meta;
    if (!meta) return;
    const oldView = this.port.view(),
      oldParams = { ...session.scene.instance.params };
    const view = presentationView(oldView, this.prior, meta);
    const params = changedParams(meta, session.scene.instance.params, this.applied);
    const next = appliedOf(meta);
    try {
      if (Object.keys(params).length) session.setParams(params);
      const commit = this.preparePresentation(session, meta, next);
      this.port.setView(view);
      this.port.controls()?.sync(session.scene.instance.params);
      this.focus(session, shownFocus(meta), next);
      commit?.();
      if (commit) session.restoreView?.({ cameras: view.cameras });
    } catch (error) {
      session.setParams(oldParams);
      this.port.controls()?.sync(oldParams);
      this.port.setView(oldView);
      throw error;
    }
    if (this.applied === NOTHING_APPLIED)
      restoreView(session, this.port.view(), this.port.selection);
    this.applied = next;
    this.prior = meta;
    this.port.changed();
  }
  private preparePresentation(
    session: FigureSession,
    meta: ShowMeta,
    next: Applied,
  ): (() => void) | undefined {
    if (
      next.presentation === this.applied.presentation &&
      next.presentationRevision === this.applied.presentationRevision
    )
      return;
    const animate = meta.transition === "animate" && this.applied !== NOTHING_APPLIED;
    return (
      session.preparePresentation?.(meta.presentation, animate) ??
      (() => {
        session.present?.(meta.presentation, animate);
      })
    );
  }
  private focus(session: FigureSession, focus: readonly string[], next: Applied): void {
    if (next.focus === this.applied.focus || (!focus.length && this.applied === NOTHING_APPLIED))
      return;
    session.focus(focus);
    this.host.layout().stage.markSelected(focus);
  }
}
