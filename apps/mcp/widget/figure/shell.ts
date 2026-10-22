import type { FigureViewState, CameraPose } from "../../src/shared/types.js";
import { withCamera, versionKey, restoreView } from "./view-state.js";
export { versionKey } from "./view-state.js";
// Widget controller: server presentation, reader interaction and debounced persistence (decision 002).
import type { SceneControl } from "@aporia/scene-runtime";
import type { FigureStateResult, Localization, ShowMeta } from "../../src/shared/types.js";
import { REAL_TIMERS, type Timers } from "../shared/debounce.js";
import { mount } from "../shared/dom.js";
import { applyHostContext } from "../shared/host.js";
import { applyLocale, localizationOf, textFor, type Text } from "../shared/i18n.js";
import { figureStateOf, showStructuredOf, type ToolResultLike } from "../shared/tool-result.js";
import { figureContext } from "./context/figure-context.js";
import { DisplayFlow } from "./display.js";
import { MAX_CONTENT_HEIGHT } from "./engines/sandbox/protocol.js";
import { buildLayout, type Layout } from "./layout.js";
import { SelectionFlow } from "./selection.js";
import { assetsOf, openSession, type FigureSession } from "./session.js";
import type { ShellHost, ShellOptions } from "./shell-host.js";
import { InteractFlow } from "./interact/flow.js";
import { resultShape } from "./live/diag.js";
import { LiveFollow } from "./live/follow.js";
import { readBack, type FigureHint } from "./live/recover.js";
import {
  appliedOf,
  changedParams,
  NOTHING_APPLIED,
  shownFocus,
  shownText,
  type Applied,
} from "./shown.js";
import {
  flagsOf,
  INITIAL,
  liveOf,
  reduce,
  showOf,
  type FigureEvent,
  type FigureModel,
} from "./state/machine.js";
import { figureSync, persistInput, type FigureSync } from "./sync.js";
import { aspectOf } from "./view/aspect.js";
import { controlsView, type ControlsView } from "./view/controls.js";
import type { ReadoutRow } from "./view/readouts.js";
import { fitSession } from "./view/fit-session.js";
import { figureHeight } from "./view/stage.js";

export class FigureShell {
  private readonly timers: Timers;
  private readonly sync: FigureSync;
  private readonly seen = new Set<string>();
  private model: FigureModel = INITIAL;
  private text: Text;
  private textKey: string;
  private layout: Layout;
  private session: FigureSession | undefined;
  private sessionKey = "";
  private opening = 0;
  private height = 0;
  private controls: ControlsView | undefined;
  private viewState: FigureViewState = {};
  private viewKey = "";
  private readonly selection: SelectionFlow;
  private rows: ReadoutRow[] = [];
  private readonly display: DisplayFlow;
  private readonly live: LiveFollow;
  private readonly interact: InteractFlow;
  private applied: Applied = NOTHING_APPLIED;
  private fading: (() => void) | undefined;

  constructor(private readonly o: ShellOptions) {
    this.timers = o.timers ?? REAL_TIMERS;
    const localization = localizationOf(undefined, o.port.context()?.locale);
    this.text = textFor(localization);
    this.textKey = JSON.stringify(localization);
    const host = this.hostView();
    this.display = new DisplayFlow(host, {
      resize: (width) => {
        this.resize(width);
      },
    });
    this.selection = new SelectionFlow(host, {
      allowed: () => flagsOf(this.model).interactive,
      changed: () => {
        const selected = this.selection.current;
        this.viewState = { ...this.viewState, selection: selected ? [selected.id] : [] };
        this.persistSoon();
        this.sync.context();
      },
    });
    this.layout = this.build();
    this.interact = new InteractFlow(host, {
      allowed: () => flagsOf(this.model).interactive,
      input: (partial) => {
        this.setParams(partial);
      },
      settle: (param, value) => {
        this.settleParam(param, value);
      },
    });
    this.live = new LiveFollow({
      port: o.port,
      doc: o.doc,
      timers: this.timers,
      model: () => this.model,
      apply: (s) => {
        this.show(s, true);
      },
    });
    this.sync = figureSync(
      o.port,
      () => this.contextOf(),
      () => {
        this.speak();
      },
      this.timers,
    );
  }

  /** The tool's arguments arrived: the result is on its way. */
  input(): void {
    this.diag("tool-input");
    if (!this.model.ref) this.layout.stage.setLoading(true);
  }

  /** An `aporia_show` or `figure_state` result. */
  result(r: ToolResultLike): void {
    this.diag("tool-result", resultShape(r));
    const s = figureStateOf(r);
    if (s) this.show(s);
    else if (r.isError !== true && showStructuredOf(r)) void this.fetch(r);
    else if (r.isError === true || !this.model.ref) this.fail("unusable result");
  }

  /** True once a figure arrived (or is being read back). */
  get hasFigure(): boolean {
    return this.model.ref !== undefined;
  }

  /**
   * Reads a figure back from the server: by the ids of a result without `_meta`, by a tool's arguments, or (no hint) the
   * figure this server last showed, for a host that handed the view nothing.
   */
  async resume(hint: FigureHint, why: string): Promise<void> {
    this.diag(`fallback-${why}`, JSON.stringify(hint));
    const s = await readBack(this.o.port, hint);
    if (s) this.show(s);
    else if (!this.model.ref) this.fail(`no figure from ${why}`);
  }

  /**
   * Some hosts hand the view the tool's structuredContent but not its `_meta`, where the spec travels. The summary still
   * names the figure, so the full state is read back from the server with `figure_state`.
   */
  private async fetch(r: ToolResultLike): Promise<void> {
    const ref = showStructuredOf(r);
    if (!ref) return;
    const { project, figure, version } = ref;
    await this.resume({ project, figure, version }, "fetch");
  }

  private diag(event: string, detail?: string): void {
    this.o.diag?.(event, detail);
  }

  /** Theme, fonts, display mode or locale changed on the host. */
  hostChanged(): void {
    const ctx = this.o.port.context();
    applyHostContext(this.o.doc, ctx);
    this.session?.retheme();
    const meta = this.model.meta;
    if (this.retext(meta?.localization) && meta) this.open(meta);
    this.display.set(ctx?.displayMode ?? this.display.mode);
  }

  /** The host is closing the view: save what is pending, release the engines. */
  teardown(): void {
    this.live.close();
    this.sync.close();
    this.disposeSession();
  }

  /** What the flows the shell delegates to may read and do. */
  private hostView(): ShellHost {
    return {
      port: this.o.port,
      doc: this.o.doc,
      timers: this.timers,
      reducedMotion: this.o.reducedMotion,
      model: () => this.model,
      text: () => this.text,
      layout: () => this.layout,
      session: () => this.session,
      dispatch: (e) => {
        this.dispatch(e);
      },
      render: () => {
        this.render();
      },
    };
  }

  private build(): Layout {
    const layout = buildLayout(this.text, {
      onTap: (id, label, node) => {
        this.selection.select(id, label);
        this.interact.tapped(node);
      },
      onResize: (width) => {
        this.resize(width);
      },
    });
    this.o.doc.body.replaceChildren(layout.root);
    return layout;
  }

  private dispatch(e: FigureEvent): void {
    this.model = reduce(this.model, e);
  }

  /** A figure state: a tool result, or (`live`) a change the poll read while the figure is on screen. */
  private show(s: FigureStateResult, live = false): void {
    this.dispatch(live ? liveOf(s) : showOf(s));
    const rebuilt = this.retext(s.localization);
    if (rebuilt || versionKey(s) !== this.sessionKey) this.open(s);
    else this.refresh();
    this.render();
    this.live.follow(s, s.newerVersion);
  }

  /** The same version again (a reveal, a narrated step): reveal what the server allows and draw the asked state. */
  private refresh(): void {
    const s = this.session;
    if (!s) return;
    s.reveal(this.model.phase);
    this.applyShown(s);
    this.persistSoon();
  }

  /** Switches the person's language; rebuilds the views (and drops the session) only when it changed. */
  private retext(given: Localization | undefined): boolean {
    const localization = localizationOf(given, this.o.port.context()?.locale);
    const key = JSON.stringify(localization);
    if (key === this.textKey) return false;
    this.textKey = key;
    this.text = textFor(localization);
    applyLocale(this.o.doc, this.text.locale);
    this.disposeSession();
    this.layout = this.build();
    return true;
  }

  private fail(reason = "render failed"): void {
    this.diag("render-failed", reason);
    this.disposeSession();
    this.dispatch({ type: "fail" });
    this.render();
  }

  private open(meta: ShowMeta): void {
    const { stage } = this.layout;
    // A painted figure swapping to another version fades out over the new one instead of flashing a skeleton.
    this.fading?.();
    this.fading = this.session ? stage.crossfade(this.o.reducedMotion) : undefined;
    this.disposeSession();
    const key = versionKey(meta);
    if (this.viewKey !== key) {
      this.viewKey = key;
      this.viewState = meta.view ?? {};
    }
    this.sessionKey = key;
    const seq = this.opening;
    if (!this.fading) stage.setLoading(true);
    const width = stage.width();
    this.height = figureHeight(width, this.display.maxHeight(), aspectOf(meta.spec));
    stage.setHeight(this.height);
    void openSession({
      meta: { ...meta, view: this.viewState },
      onView: (slot, pose) => {
        this.saveCamera(slot, pose);
      },
      host: stage.host,
      layer: stage.layer,
      text: this.text,
      reducedMotion: this.o.reducedMotion,
      assets: assetsOf(meta, (uri) => this.o.port.readResource(uri)),
      phase: this.model.phase,
      width,
      height: this.height,
      onHeight: (height) => {
        this.height = Math.max(180, Math.min(MAX_CONTENT_HEIGHT, height));
        stage.setHeight(this.height);
        this.session?.resize(stage.width(), this.height);
      },
      onChange: () => {
        this.afterParams();
      },
      onParamInput: (param, value) => {
        this.setParams({ [param]: value });
      },
      onParamSettle: (param, value) => {
        this.settleParam(param, value);
      },
      onSelect: (id) => {
        this.selection.select(id, id);
      },
      onDegrade: (reason) => {
        this.degrade(reason);
      },
    })
      .catch(() => undefined)
      .then((s) => {
        this.mounted(s, seq, key);
      });
  }

  private mounted(s: FigureSession | undefined, seq: number, key: string): void {
    if (seq !== this.opening) {
      s?.dispose();
      return;
    }
    if (!s) {
      this.fail("the drawing could not be painted");
      return;
    }
    this.diag("render-ok", key);
    this.session = s;
    this.applied = NOTHING_APPLIED;
    s.reveal(this.model.phase);
    const { stage } = this.layout;
    stage.setLoading(false);
    stage.describe(s.scene.instance.a11yText);
    const rung = s.scene.instance.degradation.rung;
    if (rung !== "none")
      this.dispatch({ type: "degrade", reason: this.text.t(`widget.rung.${rung}`) });
    this.mountControls(s);
    this.fitDrawing();
    this.interact.mount(s, this.model.meta?.spec);
    if (!this.seen.has(key)) stage.highlight(this.model.meta?.added ?? []);
    this.seen.add(key);
    this.applyShown(s);
    this.render();
    this.speak();
    this.fading?.();
    this.fading = undefined;
  }

  /**
   * Draws the state the server asked for: the prediction param, the agent's set, then its focus. Only what changed since
   * the last time is applied, so the person's own values stay unless the agent sets them.
   */
  private applyShown(s: FigureSession): void {
    const meta = this.model.meta;
    if (!meta) return;
    const params = changedParams(meta, s.scene.instance.params, this.applied);
    if (Object.keys(params).length > 0) s.setParams(params);
    this.controls?.sync(s.scene.instance.params);
    const now = appliedOf(meta);
    const focus = shownFocus(meta);
    if (
      now.focus !== this.applied.focus &&
      (focus.length > 0 || this.applied !== NOTHING_APPLIED)
    ) {
      s.focus(focus);
      this.layout.stage.markSelected(focus);
    }
    if (now.presentation !== this.applied.presentation)
      s.present?.(meta.presentation, this.applied !== NOTHING_APPLIED);
    if (this.applied === NOTHING_APPLIED) restoreView(s, this.viewState, this.selection);
    this.applied = now;
    this.afterParams();
  }

  private mountControls(s: FigureSession): void {
    if (s.controls.length === 0 && !s.hasSpatial) return;
    const view = controlsView(s.controls, {
      ...(s.hasSpatial
        ? {
            onResetView: () => {
              s.resetView();
            },
          }
        : {}),
      text: this.text,
      reducedMotion: this.o.reducedMotion,
      onInput: (param, value) => {
        this.setParams({ [param]: value });
      },
      onSettle: (control, value) => {
        this.settle(control, value);
      },
    });
    view.sync(s.scene.instance.params);
    this.controls = view;
    mount(this.layout.controlsSlot, view.el);
  }

  private render(): void {
    const m = this.model;
    const { interactive } = flagsOf(m);
    const l = this.layout;
    l.root.dataset["phase"] = m.phase;
    l.caption.render(m);
    l.notices.render(m);
    l.error.hidden = m.phase !== "error";
    l.stage.el.hidden = m.phase === "error";
    this.controls?.setAvailable(interactive);
    l.stage.setTappable(this.session && interactive ? [] : undefined);
    if (this.session) this.interact.refresh();
  }

  private speak(): void {
    this.layout.live.sync(this.session?.scene.instance.live ?? []);
  }

  private setParams(partial: Readonly<Record<string, number>>): void {
    const s = this.session;
    if (!s) return;
    s.setParams(partial);
    this.controls?.sync(s.scene.instance.params);
    this.afterParams();
  }

  /** Readouts after a change; live regions and the context follow, debounced. O(readouts). */
  private afterParams(): void {
    const s = this.session;
    if (!s) return;
    this.rows = s.readouts();
    this.sync.live();
    this.sync.context();
  }

  private settle(control: SceneControl, value: number): void {
    this.settleParam(control.param, value);
    this.interact.refresh();
  }

  /** One step of what the person did, kept in the trail and told to the model. */
  private settleParam(param: string, value: number): void {
    this.dispatch({ type: "moved", step: { control: param, value, at: new Date().toISOString() } });
    this.persistSoon();
    this.sync.context();
  }

  private saveCamera(slot: string, pose: CameraPose): void {
    const next = withCamera(this.viewState, slot, pose);
    if (next === this.viewState) return;
    this.viewState = next;
    this.persistSoon();
  }

  private persistSoon(): void {
    const input = persistInput(this.model, this.rows);
    if (input) this.sync.persist({ ...input, view: this.viewState });
  }

  private degrade(reason: string): void {
    this.dispatch({ type: "degrade", reason });
    this.layout.notices.render(this.model);
    this.sync.context();
  }

  private resize(width: number): void {
    const meta = this.model.meta;
    this.height = figureHeight(width, this.display.maxHeight(), aspectOf(meta?.spec));
    this.layout.stage.setHeight(this.height);
    this.session?.resize(width, this.height);
    this.fitDrawing();
  }

  private fitDrawing(): void {
    this.height = fitSession(this.session, this.layout.stage, {
      height: this.height,
      spec: this.model.meta?.spec,
    });
  }

  private disposeSession(): void {
    this.opening += 1;
    this.session?.dispose();
    this.session = undefined;
    this.sessionKey = "";
    this.controls?.dispose();
    this.controls = undefined;
    this.interact.dispose();
    mount(this.layout.controlsSlot);
    this.selection.clear();
  }

  /** What the model is told: the figure, what the person did, and what they see. Empty before the figure paints. */
  private contextOf(): string {
    return figureContext({
      model: this.model,
      session: this.session,
      rows: this.rows,
      shown: shownText(this.model.meta),
      selected: this.selection.current?.label,
    });
  }
}
