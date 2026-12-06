import type { FigureViewState, CameraPose } from "../../src/shared/types.js";
import { preserveFigureFocus } from "./view/focus-continuity.js";
import { publicationState } from "./publication-state.js";
import { readerContinuity, readerContinuityAllowed } from "./reader-continuity.js";
import { withCamera, versionKey, restoreView, inputView } from "./view-state.js";
export { versionKey } from "./view-state.js";
import type { FigureStateResult, Localization, ShowMeta } from "../../src/shared/types.js";
import { REAL_TIMERS, type Timers } from "../shared/debounce.js";
import { prepareVersionHandoff } from "./version-handoff.js";
import { mount } from "../shared/dom.js";
import { applyHostContext } from "../shared/host.js";
import { applyLocale, localizationOf } from "../shared/i18n.js";
import { type LiveText } from "../shared/live-text.js";
import { figureStateOf, showStructuredOf, type ToolResultLike } from "../shared/tool-result.js";
import { figureContext } from "./context/figure-context.js";
import { DisplayFlow } from "./display.js";
import { MAX_CONTENT_HEIGHT } from "./engines/sandbox/protocol.js";
import { buildLayout, type Layout } from "./layout.js";
import { SelectionFlow } from "./selection.js";
import { assetsOf, type FigureSession } from "./session.js";
import { type PreparedSession } from "./prepare-session.js";
import { SessionOpening, type PendingSession } from "./session-opening.js";
import { sessionControls } from "./session-controls.js";
import type { ShellHost, ShellOptions } from "./shell-host.js";
import { InteractFlow } from "./interact/flow.js";
import { resultShape } from "./live/diag.js";
import { monitoredLiveText, monitoredText } from "./live/localization.js";
import { LiveFollow } from "./live/follow.js";
import { readBack, type FigureHint } from "./live/recover.js";
import { shownText } from "./shown.js";
import { ShownFlow } from "./shown-flow.js";
import {
  arrive,
  flagsOf,
  INITIAL,
  reduce,
  type Arrival,
  type FigureEvent,
  type FigureModel,
} from "./state/machine.js";
import { figureSync, persistInput, type FigureSync } from "./sync.js";
import { aspectOf } from "./view/aspect.js";
import type { ControlsView } from "./view/controls.js";
import type { ReadoutRow } from "./view/readouts.js";
import { fitSession } from "./view/fit-session.js";
import { figureHeight } from "./view/stage.js";

export class FigureShell {
  private readonly timers: Timers;
  private readonly sync: FigureSync;
  private model: FigureModel = INITIAL;
  private text: LiveText;
  private layout: Layout;
  private session: FigureSession | undefined;
  private sessionKey = "";
  private readonly opening: SessionOpening;
  private renderFailure: string | undefined;
  private height = 0;
  private controls: ControlsView | undefined;
  private viewState: FigureViewState = {};
  private viewKey = "";
  private readonly selection: SelectionFlow;
  private rows: ReadoutRow[] = [];
  private readonly display: DisplayFlow;
  private readonly live: LiveFollow;
  private readonly interact: InteractFlow;
  private readonly shown: ShownFlow;

  constructor(private readonly o: ShellOptions) {
    this.timers = o.timers ?? REAL_TIMERS;
    const localization = localizationOf(undefined, o.port.context()?.locale);
    this.text = monitoredLiveText(localization, o.diag, () => this.model.meta !== undefined);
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
    this.opening = new SessionOpening({
      ready: this.mounted.bind(this),
      failed: this.openFailed.bind(this),
      timers: this.timers,
    });
    this.shown = new ShownFlow(host, {
      controls: () => this.controls,
      view: () => this.viewState,
      setView: (view) => {
        this.viewState = view;
      },
      selection: this.selection,
      changed: this.afterParams.bind(this),
    });
    this.interact = new InteractFlow(host, {
      allowed: () => flagsOf(this.model).interactive,
      input: this.setParams.bind(this),
      settle: (param, value) => {
        this.settleParam(param, value);
      },
    });
    this.live = this.followLive();
    this.sync = figureSync(
      o.port,
      () => this.contextOf(),
      () => {
        this.speak();
      },
      this.timers,
    );
  }

  /** The live follow of the figure on screen: a change applies in place; a newer card of the figure freezes this one. */
  private followLive(): LiveFollow {
    return new LiveFollow({
      port: this.o.port,
      doc: this.o.doc,
      timers: this.timers,
      model: () => this.opening.pending?.model ?? this.model,
      apply: (s) => {
        this.show(s, { live: true });
      },
      superseded: () => {
        this.dispatch({ type: "superseded" });
        this.render();
      },
    });
  }

  input(): void {
    this.o.diag?.("tool-input");
    if (!this.model.ref) this.layout.stage.setLoading(true);
  }

  result(r: ToolResultLike): void {
    this.o.diag?.("tool-result", resultShape(r));
    const s = figureStateOf(r),
      fallback = showStructuredOf(r);
    if (s) this.show(s);
    else if (r.isError !== true && fallback) void this.resume(fallback, "fetch");
    else if (r.isError === true || !this.model.ref) this.fail("unusable result");
  }

  /** True once a figure arrived (or is being read back). */
  get hasFigure(): boolean {
    return this.model.ref !== undefined || this.opening.pending !== undefined;
  }

  /** Reads the card's own figure back from the server (a result without `_meta`, or a tool's arguments); with no figure named there is nothing to read. */
  async resume(hint: FigureHint, why: string): Promise<void> {
    this.o.diag?.(`fallback-${why}`, JSON.stringify(hint));
    const read = await readBack(this.o.port, hint);
    if (read) this.show(read.state, { superseded: read.superseded });
    else if (!this.model.ref) this.fail(`no result received (${why})`);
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
    this.layout.stage.dispose();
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
      dispatch: this.dispatch.bind(this),
      render: this.render.bind(this),
    };
  }

  private build(): Layout {
    const layout = buildLayout(this.text, {
      onTap: (id, label, node) => {
        this.selection.select(id, label);
        this.interact.tapped(node);
      },
      onResize: this.resize.bind(this),
    });
    this.o.doc.body.replaceChildren(layout.root);
    return layout;
  }

  private dispatch(e: FigureEvent): void {
    this.model = reduce(this.model, e);
  }

  private show(s: FigureStateResult, how: Arrival = {}): void {
    const next = arrive(this.opening.pending?.model ?? this.model, s, how);
    const key = versionKey(s);
    const locale = this.o.port.context()?.locale;
    if (!this.opening.updatePending(key, next)) {
      if (!this.text.matches(s.localization, locale) || key !== this.sessionKey) this.open(s, next);
      else {
        this.opening.cancel();
        this.refreshModel(next);
      }
    }
    this.render();
    if (this.o.offline) return;
    if (how.superseded === true) this.live.stop();
    else this.live.follow(s, s.newerVersion);
  }

  private refreshModel(next: FigureModel): void {
    const reason = this.shown.refresh(next, (model) => {
      this.model = model;
    });
    if (reason !== undefined) this.openFailed(reason);
    else {
      this.renderFailure = undefined;
      this.persistSoon();
    }
  }

  private retext(given: Localization | undefined): boolean {
    if (!this.text.set(given, this.o.port.context()?.locale)) return false;
    applyLocale(this.o.doc, this.text.locale);
    return true;
  }

  private fail(reason = "render failed"): void {
    this.o.diag?.("render-failed", reason);
    this.disposeSession();
    this.dispatch({ type: "fail" });
    this.render();
  }

  private open(meta: ShowMeta, model = this.model): void {
    this.renderFailure = undefined;
    const { stage } = this.layout;
    const key = versionKey(meta);
    const view = this.viewKey === key ? this.viewState : (meta.view ?? {});
    if (!this.session) stage.setLoading(true);
    const width = stage.width();
    const height = figureHeight(width, this.display.maxHeight(), aspectOf(meta.spec));
    if (!this.session) stage.setHeight(height);
    this.opening.start(
      { key, model, view, height },
      {
        meta: { ...meta, view },
        allowDegrade: !this.session,
        onViewAvailability: () => {
          this.render();
        },
        onView: (slot, pose) => {
          this.saveCamera(slot, pose);
        },
        host: stage.host,
        layer: stage.layer,
        text: monitoredText(meta.localization, this.o.diag),
        reducedMotion: this.o.reducedMotion,
        assets: assetsOf(meta, (uri) => this.o.port.readResource(uri)),
        phase: model.phase,
        width,
        height,
        maxHeight: this.display.maxHeight(),
        onHeight: (height) => {
          const nextHeight = Math.max(180, Math.min(MAX_CONTENT_HEIGHT, height));
          if (nextHeight === this.height) return;
          this.height = nextHeight;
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
      },
    );
  }

  private mounted(prepared: PreparedSession, next: PendingSession): void {
    const restoreFocus = preserveFigureFocus(
      this.layout.root,
      readerContinuityAllowed(this.model, next.model),
    );
    const retained = readerContinuity(
      {
        model: this.model,
        params: this.session?.scene.instance.params ?? {},
        view: this.viewState,
      },
      next.model,
    );
    const { model, view, height } = publicationState(prepared.session, {
      retained,
      initialView: this.session ? undefined : next.view,
      width: this.layout.stage.width(),
      maxHeight: this.display.maxHeight(),
    });
    const s = prepared.session,
      animate = prepareVersionHandoff({
        prior: this.session,
        previous: this.model,
        next: model,
        session: s,
      });
    prepared.commit(this.layout.stage.host, this.layout.stage.layer);
    this.disposeSession();
    this.model = model;
    this.retext(model.meta?.localization);
    this.sessionKey = next.key;
    this.viewKey = next.key;
    this.viewState = view;
    this.height = height;
    this.o.diag?.("render-ok", next.key);
    this.session = s;
    this.layout.stage.setHeight(this.height);
    s.resize(this.layout.stage.width(), this.height);
    this.shown.reset(model.meta);
    s.reveal(this.model.phase);
    const { stage } = this.layout;
    stage.setLoading(false);
    this.mountControls(s);
    this.fitDrawing();
    stage.describe(s.scene.instance.a11yText);
    this.interact.mount(s, this.model.meta?.spec);
    restoreView(s, view, this.selection);
    this.shown.apply(s);
    this.render();
    restoreFocus();
    prepared.activate?.();
    animate?.();
    this.speak();
    this.persistSoon();
  }
  private openFailed(reason: string): void {
    if (this.session) {
      this.renderFailure = reason;
      this.o.diag?.("update-failed", reason);
      this.sync.context();
    } else this.fail("the drawing could not be painted");
    this.render();
  }

  private mountControls(s: FigureSession): void {
    this.controls = sessionControls(s, this.hostView(), {
      input: (param, value) => {
        this.setParams({ [param]: value });
      },
      settle: (param, value) => {
        this.settleParam(param, value);
        this.interact.refresh();
      },
    });
  }

  private render(): void {
    const m = this.model;
    const { interactive } = flagsOf(m);
    const l = this.layout;
    const reset = interactive && this.session?.hasSpatial;
    l.stage.setResetView(
      reset ? () => this.session?.resetView() : undefined,
      reset ? this.text.t("widget.resetView") : "",
    );
    l.root.dataset["phase"] = m.phase;
    l.caption.render(m);
    l.notices.render(m, this.nativeReason(), this.renderFailure !== undefined);
    l.error.hidden = m.phase !== "error";
    l.error.textContent = m.phase === "error" ? this.text.t("widget.error") : "";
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
    this.viewState = inputView(s, this.viewState, partial);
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
    const params = this.session?.scene.instance.params;
    const input = persistInput(this.model, this.rows, params);
    if (input) this.sync.persist({ ...input, view: this.viewState });
  }

  private nativeReason(): string | undefined {
    const rung = this.session?.scene.instance.degradation.rung;
    return rung && rung !== "none" ? this.text.t(`widget.rung.${rung}`) : undefined;
  }

  private degrade(reason: string): void {
    this.dispatch({ type: "degrade", reason });
    this.layout.notices.render(this.model, this.nativeReason());
    this.sync.context();
  }

  private resize(width: number): void {
    const meta = this.model.meta;
    this.height = figureHeight(width, this.display.maxHeight(), aspectOf(meta?.spec));
    this.layout.stage.setHeight(this.height);
    this.session?.resize(width, this.height);
    this.fitDrawing();
    if (this.session) this.layout.stage.describe(this.session.scene.instance.a11yText);
    this.layout.notices.render(this.model, this.nativeReason());
  }

  private fitDrawing(): void {
    this.height = fitSession(this.session, this.layout.stage, {
      height: this.height,
      maxHeight: this.display.maxHeight(),
      spec: this.model.meta?.spec,
    });
  }

  private disposeSession(): void {
    this.opening.cancel();
    this.session?.dispose();
    this.session = undefined;
    this.sessionKey = "";
    this.controls?.dispose();
    this.controls = undefined;
    this.interact.dispose();
    mount(this.layout.controlsSlot);
    this.selection.clear();
  }

  private contextOf(): string {
    return figureContext({
      model: this.model,
      session: this.session,
      rows: this.rows,
      shown: shownText(this.model.meta),
      selected: this.selection.current?.label,
      renderFailure: this.renderFailure,
    });
  }
}
