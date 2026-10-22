// Notices above the figure (docs/UX.md §4): an older version with "Go to current", a simplified view and its reason,
// what is new in this version (once), and the shell's own notice (a commit that failed). Calm surfaces, never coral:
// coral means a contradiction in the person's reasoning, not an error.
import type { Text } from "../../shared/i18n.js";
import { button, el } from "../../shared/dom.js";
import type { FigureModel } from "../state/machine.js";

export interface NoticesView {
  readonly el: HTMLElement;
  /** `added` lists the labels of what this version added, while that is still news. O(1). */
  render(model: FigureModel, added: readonly string[]): void;
}

export function noticesView(text: Text, onGoCurrent: () => void): NoticesView {
  const t = text.t;
  const olderText = el("span");
  const older = el("p", { class: "notice older" }, [
    olderText,
    button(t("widget.goCurrent"), onGoCurrent, { class: "quiet" }),
  ]);
  const degraded = el("p", { class: "notice degraded" });
  const added = el("p", { class: "notice added" });
  const own = el("p", { class: "notice", attrs: { role: "status" } });
  const root = el("div", { class: "notices" }, [older, degraded, added, own]);
  return {
    el: root,
    render: (m, labels) => {
      older.hidden = m.newerVersion === undefined;
      olderText.textContent =
        m.newerVersion === undefined ? "" : t("widget.newer", { n: m.newerVersion });
      degraded.hidden = m.degraded === undefined;
      degraded.textContent =
        m.degraded === undefined ? "" : t("widget.degraded", { reason: m.degraded });
      added.hidden = labels.length === 0;
      added.textContent =
        labels.length === 0 ? "" : t("widget.added", { items: labels.join(", ") });
      own.hidden = m.notice === undefined;
      own.textContent = m.notice ?? "";
      root.hidden = older.hidden && degraded.hidden && added.hidden && own.hidden;
    },
  };
}
