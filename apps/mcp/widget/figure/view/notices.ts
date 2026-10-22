// The only notices the view writes (docs/UX.md §6): one discreet line when a newer version of the figure exists, and the
// reason when the figure is drawn in a simpler form. Nothing else: no state, no question, no news of what changed.
import type { Text } from "../../shared/i18n.js";
import { el } from "../../shared/dom.js";
import type { FigureModel } from "../state/machine.js";

export interface NoticesView {
  readonly el: HTMLElement;
  render(model: FigureModel): void;
}

/** The notice lines a model asks for, in order; pure, for tests. O(1). */
export function noticeLines(model: FigureModel, text: Text): string[] {
  const { t } = text;
  return [
    ...(model.newerVersion === undefined ? [] : [t("widget.newer", { n: model.newerVersion })]),
    ...(model.degraded === undefined ? [] : [t("widget.degraded", { reason: model.degraded })]),
  ];
}

export function noticesView(text: Text): NoticesView {
  const root = el("div", { class: "notices" });
  return {
    el: root,
    render: (m) => {
      const lines = noticeLines(m, text);
      root.replaceChildren(...lines.map((line) => el("p", { class: "notice", text: line })));
      root.hidden = lines.length === 0;
    },
  };
}
