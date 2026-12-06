// The only notices the view writes: one discreet line when a newer version of the figure exists or a newer card of it
// is live, and the reason when the figure is drawn in a simpler form. Nothing else: no state, no question, no news of what changed.
import type { Text } from "../../shared/i18n.js";
import { el } from "../../shared/dom.js";
import type { FigureModel } from "../state/machine.js";

export interface NoticesView {
  readonly el: HTMLElement;
  render(model: FigureModel, nativeReason?: string, updateFailed?: boolean): void;
}

/** The notice lines a model asks for, in order; pure, for tests. O(1). */
export function noticeLines(model: FigureModel, text: Text, nativeReason?: string): string[] {
  const { t } = text;
  const reason = model.degraded ?? nativeReason;
  return [
    ...(model.newerVersion === undefined ? [] : [t("widget.newer", { n: model.newerVersion })]),
    ...(model.superseded === true ? [t("widget.continues")] : []),
    ...(reason === undefined ? [] : [t("widget.degraded", { reason })]),
  ];
}

export function noticesView(text: Text): NoticesView {
  const root = el("div", { class: "notices" });
  return {
    el: root,
    render: (m, nativeReason, updateFailed = false) => {
      const lines = noticeLines(m, text, nativeReason);
      if (updateFailed) lines.push(text.t("widget.updateFailed"));
      root.replaceChildren(...lines.map((line) => el("p", { class: "notice", text: line })));
      root.hidden = lines.length === 0;
    },
  };
}
