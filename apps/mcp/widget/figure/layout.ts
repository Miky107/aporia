// The figure widget's views for one Text, in reading order (docs/UX.md §3): head, figure, chips, notices, the prediction,
// the controls, the tour, "Ask about this" and the actions; the study rail takes the left column in fullscreen. Views
// are rebuilt only when the person's language changes; the shell (shell.ts) owns every state change.
import type { McpUiDisplayMode } from "@modelcontextprotocol/ext-apps";

import type { Text } from "../shared/i18n.js";
import { button, el } from "../shared/dom.js";
import { sealElement } from "../shared/seal.js";
import type { FigureModel } from "./state/machine.js";
import type { TourAction } from "./tour/tour.js";
import { actionsView, type ActionsView } from "./view/actions.js";
import { headerView, type HeaderView } from "./view/header.js";
import { liveView, type LiveView } from "./view/live.js";
import { noticesView, type NoticesView } from "./view/notices.js";
import { stageView, type StageView } from "./view/stage.js";
import { tourBar, type TourBarView } from "./view/tour-bar.js";

export interface LayoutHandlers {
  readonly onTap: (id: string, label: string) => void;
  readonly onResize: (width: number) => void;
  readonly onCommit: () => void;
  readonly onDisplay: (mode: McpUiDisplayMode) => void;
  readonly onGoCurrent: () => void;
  readonly onTour: (action: TourAction) => void;
  readonly onAsk: () => void;
  readonly onRail: (open: boolean) => void;
}

/** The committed prediction shown back after Commit, with its seal. */
export interface MarkView {
  readonly el: HTMLElement;
  render(model: FigureModel): void;
}

/** "Ask about this" for the selected element. */
export interface AskView {
  readonly el: HTMLElement;
  show(label: string | undefined): void;
}

export interface Layout {
  readonly root: HTMLElement;
  readonly header: HeaderView;
  readonly stage: StageView;
  readonly chips: HTMLElement;
  readonly notices: NoticesView;
  readonly predictSlot: HTMLElement;
  readonly mark: MarkView;
  readonly controlsSlot: HTMLElement;
  readonly tour: TourBarView;
  /** The tour with every caption, for the study rail. */
  readonly tourFull: TourBarView;
  readonly ask: AskView;
  readonly actions: ActionsView;
  readonly live: LiveView;
  readonly error: HTMLElement;
  /** Left column in fullscreen; the shell mounts the study rail here. */
  readonly rail: HTMLElement;
  setRailOpen(open: boolean): void;
}

/** The committed prediction; a seal only when it came from chat ("your words"), as the title already says the rest. */
function markView(text: Text): MarkView {
  const label = el("span", { class: "mark-label" });
  const seal = el("span");
  const root = el("p", { class: "prediction-mark" }, [
    el("span", { class: "mark-title", text: text.t("widget.yourPrediction") }),
    label,
    seal,
  ]);
  root.hidden = true;
  return {
    el: root,
    render: (m) => {
      const p = m.prediction;
      root.hidden = p === undefined || m.phase === "question";
      label.textContent = p?.label ?? "";
      seal.replaceChildren(
        ...(p === undefined || p.provenance === "person-figure"
          ? []
          : [sealElement(text.t, p.provenance)]),
      );
    },
  };
}

function askView(text: Text, onAsk: () => void): AskView {
  const target = el("span", { class: "ask-target" });
  const root = el("div", { class: "ask" }, [
    target,
    button(text.t("widget.askAbout"), onAsk, { class: "quiet" }),
  ]);
  root.hidden = true;
  return {
    el: root,
    show: (label) => {
      root.hidden = label === undefined;
      target.textContent = label ?? "";
    },
  };
}

/** The rail's column, its toggle (bottom sheet under 760 px) and the scrim behind the open sheet. */
function railParts(
  text: Text,
  onRail: (open: boolean) => void,
): { rail: HTMLElement; toggle: HTMLButtonElement; scrim: HTMLElement } {
  const rail = el("aside", {
    class: "study",
    attrs: { "aria-label": text.t("widget.map"), id: "study-rail" },
  });
  const toggle = button(
    text.t("widget.map"),
    () => {
      onRail(!rail.classList.contains("open"));
    },
    {
      class: "rail-toggle quiet",
      attrs: { "aria-controls": "study-rail", "aria-expanded": "false" },
    },
  );
  const scrim = el("div", {
    class: "scrim",
    on: {
      click: () => {
        onRail(false);
      },
    },
  });
  scrim.hidden = true;
  return { rail, toggle, scrim };
}

/** The hidden alert paragraph shown when the figure cannot render. */
function errorBanner(text: Text): HTMLElement {
  const error = el("p", {
    class: "fig-error",
    attrs: { role: "alert" },
    text: text.t("widget.error"),
  });
  error.hidden = true;
  return error;
}

/** Opens or closes the rail, keeping the toggle's aria state and the scrim in step. */
function railOpener(parts: ReturnType<typeof railParts>): (open: boolean) => void {
  return (open) => {
    parts.rail.classList.toggle("open", open);
    parts.toggle.setAttribute("aria-expanded", String(open));
    parts.scrim.hidden = !open;
  };
}

export function buildLayout(text: Text, reducedMotion: boolean, h: LayoutHandlers): Layout {
  const stage = stageView({ onTap: h.onTap, onResize: h.onResize });
  const header = headerView();
  const notices = noticesView(text, h.onGoCurrent);
  const chips = el("ul", { class: "chips", attrs: { "aria-label": text.t("widget.readouts") } });
  const predictSlot = el("div", { class: "predict-slot" });
  const controlsSlot = el("div", { class: "controls-slot" });
  const tour = tourBar({ text, reducedMotion, full: false, onAction: h.onTour });
  const tourFull = tourBar({ text, reducedMotion, full: true, onAction: h.onTour });
  const actions = actionsView({ text, onCommit: h.onCommit, onDisplay: h.onDisplay });
  const mark = markView(text);
  const ask = askView(text, h.onAsk);
  const live = liveView();
  const error = errorBanner(text);
  const parts = railParts(text, h.onRail);
  const { rail, toggle, scrim } = parts;
  actions.el.prepend(toggle);
  chips.hidden = true;
  const main = el("main", { class: "fig-main" }, [
    header.el,
    stage.el,
    error,
    chips,
    notices.el,
    mark.el,
    predictSlot,
    controlsSlot,
    tour.el,
    ask.el,
    actions.el,
    live.el,
  ]);
  const setRailOpen = railOpener(parts);
  const root = el("div", { class: "fig-app" }, [rail, main, scrim]);
  return {
    root,
    header,
    stage,
    chips,
    notices,
    predictSlot,
    mark,
    controlsSlot,
    tour,
    tourFull,
    ask,
    actions,
    live,
    error,
    rail,
    setRailOpen,
  };
}
