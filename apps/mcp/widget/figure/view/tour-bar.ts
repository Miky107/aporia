// The guided tour (docs/UX.md §8): numbered cards "2 · 30°", the step's caption, previous / next and a calm play. Locked
// until the figure reveals. The `full` variant lists every step with its caption, for the study rail.
import type { Text } from "../../shared/i18n.js";
import { button, el } from "../../shared/dom.js";
import { cardLabel, type TourAction, type TourState, type TourStep } from "../tour/tour.js";

export interface TourBarOptions {
  readonly text: Text;
  readonly reducedMotion: boolean;
  /** Every step with its caption (study rail) instead of compact cards. */
  readonly full: boolean;
  readonly onAction: (action: TourAction) => void;
}

export interface TourBarView {
  readonly el: HTMLElement;
  /**
   * Rebuilds the cards only when `steps` changed; otherwise updates the current step and the lock. `state` is undefined
   * until the person uses the tour: then no card is current and no caption shows. O(steps).
   */
  render(steps: readonly TourStep[], state: TourState | undefined, locked: boolean): void;
}

function card(step: TourStep, i: number, o: TourBarOptions): HTMLLIElement {
  const go = button(
    cardLabel(step, i),
    () => {
      o.onAction({ go: i });
    },
    { class: "tour-card" },
  );
  if (!o.full) return el("li", {}, [go]);
  return el("li", { class: "tour-step" }, [
    go,
    el("p", { class: "tour-step-caption muted", text: step.caption }),
  ]);
}

function navButtons(
  o: TourBarOptions,
  playing: () => boolean,
): { nav: HTMLElement; play: HTMLButtonElement } {
  const t = o.text.t;
  const prev = button(
    "‹",
    () => {
      o.onAction("prev");
    },
    { class: "quiet", attrs: { "aria-label": t("widget.prev") } },
  );
  const next = button(
    "›",
    () => {
      o.onAction("next");
    },
    { class: "quiet", attrs: { "aria-label": t("widget.next") } },
  );
  const play = button(
    t("widget.play"),
    () => {
      o.onAction(playing() ? "pause" : "play");
    },
    { class: "quiet tour-play" },
  );
  play.hidden = o.reducedMotion;
  return { nav: el("div", { class: "tour-nav" }, [prev, play, next]), play };
}

/** Marks the current card and locks every card and nav button while `locked`. O(steps). */
function markControls(
  list: HTMLElement,
  nav: HTMLElement,
  index: number | undefined,
  locked: boolean,
): void {
  Array.from(list.children).forEach((li, i) => {
    const b = li.querySelector("button");
    b?.setAttribute("aria-current", i === index ? "step" : "false");
    if (b) b.disabled = locked;
  });
  for (const b of Array.from(nav.querySelectorAll("button")))
    b.disabled = locked || list.children.length < 2;
}

interface Now {
  readonly counter: HTMLElement;
  readonly caption: HTMLElement;
}

/** The screen-reader counter and the live caption of the current step; empty before the tour is used. O(1). */
function showNow(
  now: Now,
  steps: readonly TourStep[],
  state: TourState | undefined,
  o: TourBarOptions & { locked: boolean },
): void {
  const step = state ? steps[state.index] : undefined;
  now.counter.textContent = state
    ? o.text.t("widget.stepOf", { n: state.index + 1, total: steps.length })
    : "";
  now.caption.textContent = step && !o.full ? step.caption : "";
  now.caption.hidden = o.full || o.locked || !step;
}

export function tourBar(o: TourBarOptions): TourBarView {
  const t = o.text.t;
  let shown: readonly TourStep[] = [];
  let playing = false;
  const list = el("ol", { class: o.full ? "tour-list" : "tour-cards" });
  const now: Now = {
    counter: el("span", { class: "sr" }),
    caption: el("p", { class: "tour-caption", attrs: { "aria-live": "polite" } }),
  };
  const { nav, play } = navButtons(o, () => playing);
  const title = el("h3", { class: "tour-title", text: t("widget.tour") });
  const root = el(
    "section",
    { class: o.full ? "tour tour-full" : "tour", attrs: { "aria-label": t("widget.tour") } },
    [title, list, el("div", { class: "tour-now" }, [now.counter, now.caption]), nav],
  );
  root.hidden = true;
  return {
    el: root,
    render: (steps, state, locked) => {
      if (steps !== shown) list.replaceChildren(...steps.map((s, i) => card(s, i, o)));
      shown = steps;
      playing = state?.playing ?? false;
      root.hidden = steps.length === 0;
      root.classList.toggle("locked", locked);
      markControls(list, nav, state?.index, locked);
      play.textContent = t(playing ? "widget.pause" : "widget.play");
      showNow(now, steps, state, { ...o, locked });
    },
  };
}
