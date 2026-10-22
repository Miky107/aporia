// What screen readers hear without moving focus: the runtime's live readouts (one span per region, rewritten only when
// its text changes) and the shell's own short announcements (committed, revealing, selected).
import type { LiveRegion } from "@aporia/scene-runtime";

import { el } from "../../shared/dom.js";

export interface LiveView {
  readonly el: HTMLElement;
  /** Mirrors the runtime's regions; unchanged texts are not re-announced. O(regions). */
  sync(regions: readonly LiveRegion[]): void;
  announce(text: string): void;
}

export function liveView(): LiveView {
  const regions = el("div", { attrs: { "aria-live": "polite", "aria-atomic": "false" } });
  const own = el("p", { attrs: { "aria-live": "polite" } });
  const spans = new Map<string, HTMLElement>();
  return {
    el: el("div", { class: "sr" }, [regions, own]),
    sync: (list) => {
      const ids = new Set(list.map((r) => r.id));
      for (const [id, span] of spans) {
        if (ids.has(id)) continue;
        span.remove();
        spans.delete(id);
      }
      for (const r of list) {
        const span =
          spans.get(r.id) ?? regions.appendChild(el("span", { attrs: { "data-region": r.id } }));
        spans.set(r.id, span);
        if (span.textContent !== r.text) span.textContent = r.text;
      }
    },
    announce: (text) => {
      own.textContent = text;
    },
  };
}
