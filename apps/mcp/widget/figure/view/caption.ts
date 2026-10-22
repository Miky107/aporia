// The figure's minimal caption (docs/UX.md §3): "Fig. N · title", so the agent and the person can name it. Nothing else:
// no version, no state, no question.
import type { Text } from "../../shared/i18n.js";
import { el } from "../../shared/dom.js";
import type { FigureModel } from "../state/machine.js";

export interface CaptionView {
  readonly el: HTMLElement;
  render(model: FigureModel): void;
}

/** "Fig. 3 · Lever", "Fig. 3" without a title, or empty before the first figure arrives. O(1). */
export function captionText(model: FigureModel, text: Text): string {
  const ref = model.ref;
  if (!ref) return "";
  const label = text.t("widget.figure", { n: ref.figure });
  return model.title === "" ? label : `${label} · ${model.title}`;
}

export function captionView(text: Text): CaptionView {
  const root = el("span", { class: "fig-caption" });
  return {
    el: root,
    render: (m) => {
      root.textContent = captionText(m, text);
      root.hidden = root.textContent === "";
    },
  };
}
