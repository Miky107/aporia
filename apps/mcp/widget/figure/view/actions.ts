// The figure's actions per display mode (docs/UX.md §3): inline shows at most two (Commit, Expand); fullscreen adds a
// top bar with Keep in view and Back to chat; picture-in-picture keeps Commit and Expand. Nothing else, no menus.
import type { McpUiDisplayMode } from "@modelcontextprotocol/ext-apps";

import type { Text } from "../../shared/i18n.js";
import { button, el } from "../../shared/dom.js";
import type { ShellFlags } from "../state/machine.js";

export interface ActionsOptions {
  readonly text: Text;
  readonly onCommit: () => void;
  readonly onDisplay: (mode: McpUiDisplayMode) => void;
}

export interface ActionsState {
  readonly mode: McpUiDisplayMode;
  readonly flags: ShellFlags;
  readonly committing: boolean;
  /** Display modes the host offers this view. */
  readonly available: readonly McpUiDisplayMode[];
}

export interface ActionsView {
  readonly el: HTMLElement;
  render(state: ActionsState): void;
}

/** Which actions show in a state; pure, for tests. O(1). */
export function visibleActions(s: ActionsState): {
  commit: boolean;
  expand: boolean;
  pip: boolean;
  inline: boolean;
} {
  const offers = (m: McpUiDisplayMode): boolean => s.available.includes(m);
  return {
    commit: s.flags.showFix,
    expand: s.mode !== "fullscreen" && offers("fullscreen"),
    pip: s.mode === "fullscreen" && offers("pip"),
    inline: s.mode === "fullscreen",
  };
}

export function actionsView(o: ActionsOptions): ActionsView {
  const t = o.text.t;
  const commit = button(t("widget.commit"), o.onCommit, { class: "primary commit" });
  const expand = button(
    t("widget.expand"),
    () => {
      o.onDisplay("fullscreen");
    },
    { class: "expand" },
  );
  const pip = button(
    t("widget.pip"),
    () => {
      o.onDisplay("pip");
    },
    { class: "quiet" },
  );
  const inline = button(
    t("widget.inline"),
    () => {
      o.onDisplay("inline");
    },
    { class: "quiet" },
  );
  const root = el("div", { class: "actions" }, [commit, expand, pip, inline]);
  return {
    el: root,
    render: (s) => {
      const v = visibleActions(s);
      commit.hidden = !v.commit;
      commit.disabled = !s.flags.fixEnabled;
      commit.setAttribute("aria-busy", String(s.committing));
      expand.hidden = !v.expand;
      pip.hidden = !v.pip;
      inline.hidden = !v.inline;
      root.hidden = !(v.commit || v.expand || v.pip || v.inline);
    },
  };
}
