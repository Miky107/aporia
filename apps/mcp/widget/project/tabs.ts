// The fullscreen project's view tabs (WAI-ARIA tabs, automatic activation): one tab stop, arrows move and select,
// Home and End jump to the ends. Tabs only appear in fullscreen (docs/UX.md §3).
import type { ProjectView } from "../../src/shared/types.js";
import { el } from "../shared/dom.js";
import type { Text } from "../shared/i18n.js";
import { VIEWS } from "./views.js";

export const tabId = (view: ProjectView): string => `tab-${view}`;
export const PANEL_ID = "proj-panel";

/** The view a key moves to from `current`; undefined for keys tabs ignore. O(1). */
export function tabTarget(key: string, current: ProjectView): ProjectView | undefined {
  const i = VIEWS.indexOf(current);
  const last = VIEWS.length - 1;
  const moves: Readonly<Record<string, number>> = {
    ArrowRight: i + 1,
    ArrowLeft: i - 1,
    Home: 0,
    End: last,
  };
  const to = moves[key];
  if (to === undefined) return undefined;
  return VIEWS[(to + VIEWS.length) % VIEWS.length];
}

/** The tab list with `current` selected; `onSelect` runs on click and on arrow keys. O(views). */
export function tabList(
  current: ProjectView,
  text: Text,
  onSelect: (view: ProjectView) => void,
): HTMLElement {
  const tabs = VIEWS.map((view) => {
    const selected = view === current;
    return el("button", {
      class: "tab",
      text: text.t(`widget.view.${view}`),
      attrs: {
        type: "button",
        role: "tab",
        id: tabId(view),
        "aria-selected": String(selected),
        "aria-controls": PANEL_ID,
        tabindex: selected ? 0 : -1,
      },
      on: {
        click: () => {
          onSelect(view);
        },
      },
    });
  });
  const list = el(
    "div",
    { class: "tabs", attrs: { role: "tablist", "aria-label": text.t("widget.views") } },
    tabs,
  );
  list.addEventListener("keydown", (e) => {
    const to = tabTarget(e.key, current);
    if (to === undefined) return;
    e.preventDefault();
    onSelect(to);
  });
  return list;
}
