// The figure widget's controller (docs/UX.md §3–§6): it owns the model, the open session and the views, and is the only
// place that turns host events and the person's actions into state changes. Views render what it hands them; the
// session paints; sync.ts says what happened to the server and the model, debounced.
import type { SceneControl } from "@aporia/scene-runtime";

import type { FigureStateResult, Localization, ShowMeta } from "../../src/shared/types.js";
import { REAL_TIMERS, type Timers } from "../shared/debounce.js";
import { mount } from "../shared/dom.js";
import { applyHostContext, type HostPort } from "../shared/host.js";
import { applyLocale, localizationOf, textFor, type Text } from "../shared/i18n.js";
import { figureStateOf, type ToolResultLike } from "../shared/tool-result.js";
import { figureContext } from "./context/figure-context.js";
import { DisplayFlow } from "./display.js";
import { buildLayout, type Layout } from "./layout.js";
import { affordanceOf, figureFlags, type Affordance } from "./predict/affordance.js";
import { REVEAL_MS, RevealFlow } from "./reveal.js";
import { SelectionFlow } from "./selection.js";
import { assetsOf, openSession, type FigureSession } from "./session.js";
import type { ShellHost } from "./shell-host.js";
import {
  flagsOf,
  INITIAL,
  reduce,
  showOf,
  type Draft,
  type FigureEvent,
  type FigureModel,
  type ShellFlags,
} from "./state/machine.js";
import { figureSync, persistInput, readFigure, type FigureSync } from "./sync.js";
import { TourPlayer } from "./tour/player.js";
import { numericSet, type TourAction, type TourStep } from "./tour/tour.js";
import { aspectOf } from "./view/aspect.js";
import { controlsView, type ControlsView } from "./view/controls.js";
import { predictView, type PredictView } from "./view/predict.js";
import { changedKey, renderChips, type ReadoutRow } from "./view/readouts.js";
import { figureHeight } from "./view/stage.js";

export interface ShellOptions {
  readonly doc: Document;
  readonly port: HostPort;
  readonly reducedMotion: boolean;
  readonly timers?: Timers;
}

export { REVEAL_MS };

/** Identity of a painted figure version. O(1). */
export const versionKey = (m: ShowMeta): string =>
  `${m.project}:${String(m.figure)}:${String(m.version)}`;

const now = (): string => new Date().toISOString();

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
  private affordance: Affordance | undefined;
  private predict: PredictView | undefined;
  private controls: ControlsView | undefined;
  private readonly tour: TourPlayer;
  private readonly selection: SelectionFlow;
  private rows: ReadoutRow[] = [];
  private lit: string | undefined;
  private added: string[] = [];
  private readonly display: DisplayFlow;
  private readonly reveals: RevealFlow;
  private shown = false;

  constructor(private readonly o: ShellOptions) {
    this.timers = o.timers ?? REAL_TIMERS;
    this.tour = new TourPlayer(this.timers, o.reducedMotion, () => {
      this.onTour("tick");
    });
    const localization = localizationOf(undefined, o.port.context()?.locale);
    this.text = textFor(localization);
    this.textKey = JSON.stringify(localization);
    const host = this.hostView();
    this.display = new DisplayFlow(host, {
      resize: (width) => {
        this.resize(width);
      },
      openVersion: (figure, version) => {
        this.openVersion(figure, version);
      },
    });
    this.reveals = new RevealFlow(host, {
      dropPredict: () => {
        this.dropPredict();
      },
      revealed: () => {
        this.revealed();
      },
    });
    this.selection = new SelectionFlow(host, {
      predict: () => this.predict,
      changed: () => {
        this.sync.context();
      },
    });
    this.layout = this.build();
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
    if (!this.model.ref) this.layout.stage.setLoading(true);
  }

  /** A `figure_show` or `figure_state` result. */
  result(r: ToolResultLike): void {
    const s = figureStateOf(r);
    if (s) this.show(s);
    else if (r.isError === true || !this.model.ref) this.fail();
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
    const layout = buildLayout(this.text, this.o.reducedMotion, {
      onTap: (id, label) => {
        this.selection.tap(id, label);
      },
      onResize: (width) => {
        this.resize(width);
      },
      onCommit: () => {
        void this.reveals.commit();
      },
      onDisplay: (mode) => {
        this.display.request(mode);
      },
      onGoCurrent: () => {
        this.goCurrent();
      },
      onTour: (action) => {
        this.onTour(action);
      },
      onAsk: () => {
        this.selection.askAbout();
      },
      onRail: (open) => {
        this.layout.setRailOpen(open);
      },
    });
    this.o.doc.body.replaceChildren(layout.root);
    this.display.dropRail();
    return layout;
  }

  private dispatch(e: FigureEvent): void {
    this.model = reduce(this.model, e);
  }

  private show(s: FigureStateResult): void {
    this.dispatch(showOf(s));
    const rebuilt = this.retext(s.localization);
    if (rebuilt || versionKey(s) !== this.sessionKey) this.open(s);
    else this.session?.reveal(this.model.phase);
    this.render();
    if (this.display.mode === "fullscreen") this.display.ensureRail();
    if (this.shown) return;
    this.shown = true;
    if (s.display === "fullscreen") this.display.request("fullscreen");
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

  private fail(): void {
    this.disposeSession();
    this.dispatch({ type: "fail", notice: this.text.t("widget.error") });
    this.render();
  }

  private open(meta: ShowMeta): void {
    this.disposeSession();
    const key = versionKey(meta);
    this.sessionKey = key;
    const seq = this.opening;
    const { stage } = this.layout;
    stage.setLoading(true);
    const width = stage.width();
    const height = figureHeight(width, this.display.maxHeight(), aspectOf(meta.spec));
    stage.setHeight(height);
    void openSession({
      meta,
      host: stage.host,
      layer: stage.layer,
      text: this.text,
      reducedMotion: this.o.reducedMotion,
      assets: assetsOf(meta, (uri) => this.o.port.readResource(uri)),
      phase: this.model.phase,
      width,
      height,
      onChange: () => {
        this.afterParams();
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
      this.fail();
      return;
    }
    this.session = s;
    s.reveal(this.model.phase);
    const { stage } = this.layout;
    stage.setLoading(false);
    stage.describe(s.scene.instance.a11yText);
    const rung = s.scene.instance.degradation.rung;
    if (rung !== "none")
      this.dispatch({ type: "degrade", reason: this.text.t(`widget.rung.${rung}`) });
    this.mountControls(s);
    this.mountPredict();
    this.tour.load(this.model.meta?.spec);
    this.rows = s.readouts();
    this.added = this.seen.has(key) ? [] : stage.highlight(this.model.meta?.added ?? []);
    this.seen.add(key);
    this.render();
    this.speak();
    this.sync.context();
  }

  private mountControls(s: FigureSession): void {
    if (s.controls.length === 0) return;
    const view = controlsView(s.controls, {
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

  private mountPredict(): void {
    const a = affordanceOf(this.model.meta?.spec);
    this.affordance = a;
    if (!a || !flagsOf(this.model).showPredict) return;
    this.predict = predictView({
      text: this.text,
      affordance: a,
      overlay: this.layout.stage.overlay,
      onDraft: (d) => {
        this.draft(d);
      },
      onPreview: (v) => {
        this.preview(v);
      },
    });
    mount(this.layout.predictSlot, this.predict.el);
  }

  private dropPredict(): void {
    this.predict?.dispose();
    this.predict = undefined;
    mount(this.layout.predictSlot);
  }

  private flags(): ShellFlags {
    return figureFlags(flagsOf(this.model), this.affordance);
  }

  private render(): void {
    const m = this.model;
    const f = this.flags();
    const l = this.layout;
    l.root.dataset["phase"] = m.phase;
    l.header.render(m, this.text);
    l.notices.render(m, this.added);
    l.mark.render(m);
    l.error.hidden = m.phase !== "error";
    l.stage.el.hidden = m.phase === "error";
    renderChips(l.chips, this.rows, this.text, this.lit);
    this.controls?.setLocked(f.controlsLocked, f.lockHint);
    if (!f.showPredict && this.predict) this.dropPredict();
    l.stage.setTappable(this.session ? (this.predict?.targets ?? []) : undefined);
    this.renderTour(f.controlsLocked);
    l.actions.render({
      mode: this.display.mode,
      flags: f,
      committing: m.committing,
      available: this.o.port.context()?.availableDisplayModes ?? [],
    });
    l.ask.show(this.selection.current?.label);
  }

  private renderTour(locked: boolean): void {
    this.tour.render([this.layout.tour, this.layout.tourFull], locked);
  }

  private speak(): void {
    this.layout.live.sync(this.session?.scene.instance.live ?? []);
  }

  private setParams(partial: Readonly<Record<string, number>>): void {
    this.session?.setParams(partial);
    this.afterParams();
  }

  /** Readouts after a change: the one that moved is lit; live regions and the context follow, debounced. O(readouts). */
  private afterParams(): void {
    const s = this.session;
    if (!s) return;
    if (this.tour.follow(s.scene.instance.params))
      this.layout.stage.markSelected(this.selection.current ? [this.selection.current.id] : []);
    const rows = s.readouts();
    this.lit = changedKey(this.rows, rows) ?? this.lit;
    this.rows = rows;
    renderChips(this.layout.chips, rows, this.text, this.lit);
    this.sync.live();
    this.sync.context();
  }

  private settle(control: SceneControl, value: number): void {
    this.dispatch({ type: "moved", step: { control: control.param, value, at: now() } });
    this.persistSoon();
    this.sync.context();
  }

  private persistSoon(): void {
    const input = persistInput(this.model, this.rows);
    if (input) this.sync.persist(input);
  }

  private degrade(reason: string): void {
    this.dispatch({ type: "degrade", reason });
    this.layout.notices.render(this.model, this.added);
    this.sync.context();
  }

  /** A value prediction previews on the figure when the spec has a `prediction` param. */
  private preview(value: number): void {
    if (this.session && "prediction" in this.session.scene.instance.params)
      this.setParams({ prediction: value });
  }

  private draft(d: Draft | undefined): void {
    this.dispatch({ type: "draft", draft: d });
    this.render();
  }

  private onTour(action: TourAction): void {
    if (this.flags().controlsLocked) return;
    const step = this.tour.act(action);
    if (!step) return;
    this.applyStep(step);
    this.renderTour(false);
  }

  private applyStep(step: TourStep): void {
    const s = this.session;
    if (!s) return;
    s.setParams(numericSet(step));
    this.controls?.sync(s.scene.instance.params);
    s.focus(step.focus);
    this.layout.stage.markSelected(step.focus);
    this.afterParams();
  }

  /** The answer is showing: readouts, save, context and the study rail catch up with it. */
  private revealed(): void {
    this.rows = this.session?.readouts() ?? this.rows;
    this.render();
    this.persistSoon();
    this.sync.context();
    this.display.refreshRail();
  }

  private resize(width: number): void {
    const height = figureHeight(width, this.display.maxHeight(), aspectOf(this.model.meta?.spec));
    this.layout.stage.setHeight(height);
    this.session?.resize(width, height);
  }

  private goCurrent(): void {
    const { ref, newerVersion } = this.model;
    if (ref && newerVersion !== undefined) this.openVersion(ref.figure, newerVersion);
  }

  /** Reads another figure or version of the project and shows it here; the pending save goes first. */
  private openVersion(figure: number, version: number): void {
    const ref = this.model.ref;
    if (!ref) return;
    this.sync.persist.flush();
    this.layout.setRailOpen(false);
    void readFigure(this.o.port, ref.project, figure, version).then((s) => {
      if (s) this.show(s);
      else this.layout.live.announce(this.text.t("widget.error"));
    });
  }

  private disposeSession(): void {
    this.opening += 1;
    this.session?.dispose();
    this.session = undefined;
    this.sessionKey = "";
    this.dropPredict();
    this.controls?.dispose();
    this.controls = undefined;
    mount(this.layout.controlsSlot);
    this.selection.clear();
    this.tour.reset();
    this.reveals.cancel();
  }

  /** What the model is told: the figure, what the person did, and what they see. Empty before the figure paints. */
  private contextOf(): string {
    return figureContext({
      model: this.model,
      session: this.session,
      rows: this.rows,
      tourStep: this.tour.current()?.title,
      selected: this.selection.current?.label,
    });
  }
}
