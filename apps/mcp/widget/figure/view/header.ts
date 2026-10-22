// The figure's head (docs/UX.md §3): "Fig. N · vM", the state in words, the title, and the open question repeated from
// the conversation while it is open. Re-rendered on each model change, O(1).
import type { Text } from "../../shared/i18n.js";
import { el } from "../../shared/dom.js";
import type { FigureModel, Phase } from "../state/machine.js";

export interface HeaderView {
  readonly el: HTMLElement;
  render(model: FigureModel, text: Text): void;
}

const STATE_KEY: Readonly<
  Partial<
    Record<Phase, "widget.state.question" | "widget.state.predicted" | "widget.state.exploring">
  >
> = {
  question: "widget.state.question",
  predicted: "widget.state.predicted",
  exploring: "widget.state.exploring",
};

/** "Fig. 3 · v2", or empty before the first figure arrives. O(1). */
export function figureLabel(model: FigureModel, text: Text): string {
  const ref = model.ref;
  return ref
    ? `${text.t("widget.figure", { n: ref.figure })} · ${text.t("widget.version", { n: ref.version })}`
    : "";
}

export function headerView(): HeaderView {
  const label = el("span", { class: "fig-label" });
  const state = el("span", { class: "fig-state" });
  const title = el("h2", { class: "fig-title" });
  const questionText = el("p", { class: "q-text" });
  const question = el("div", { class: "q" }, [questionText]);
  const root = el("header", { class: "fig-head" }, [
    el("p", { class: "fig-eyebrow" }, [label, state]),
    title,
    question,
  ]);
  return {
    el: root,
    render: (m, text) => {
      label.textContent = figureLabel(m, text);
      const key = STATE_KEY[m.phase];
      state.textContent = key ? text.t(key) : "";
      state.dataset["phase"] = m.phase;
      title.textContent = m.title;
      questionText.textContent = m.question ?? "";
      question.hidden = m.question === undefined || m.phase === "exploring";
      question.classList.toggle("done", m.phase !== "question");
      root.hidden = m.phase === "loading" && m.title === "";
    },
  };
}
