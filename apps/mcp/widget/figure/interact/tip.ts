// The small tooltip a hovered, focused or tapped part of the figure shows inside the drawing: its name and, for a row,
// a callout or a dragged mark, its value. It never speaks in the chat; screen readers get the live region instead.
import { el } from "../../shared/dom.js";

/** Longest tooltip, in characters; longer text is cut with an ellipsis. */
const MAX_CHARS = 120;

const cut = (text: string): string =>
  text.length <= MAX_CHARS ? text : `${text.slice(0, MAX_CHARS - 1).trimEnd()}…`;

/**
 * The visible lines of a part: a wrapped label reads as one line; a table row's cells are told apart with " · ".
 * O(subtree).
 */
function linesOf(node: Element): string {
  const texts = Array.from(node.querySelectorAll("text")).map((t) => t.textContent.trim());
  const row = (node.getAttribute("data-key") ?? "").startsWith("row:");
  return texts.filter((t) => t !== "").join(row ? " · " : " ");
}

/** What a part says in its tooltip: its aria-label or title, else its drawn text; empty when it has none. O(subtree). */
export function tipText(node: Element): string {
  const named = node.getAttribute("aria-label") ?? node.getAttribute("data-readout");
  if (named) return cut(named);
  const title = Array.from(node.children).find((c) => c.tagName.toLowerCase() === "title");
  const text = title?.textContent.trim() || linesOf(node);
  return cut(text.replace(/\s+/g, " ").trim());
}

export interface TipView {
  readonly el: HTMLElement;
  /** Shows `text` above the point (`x`, `y`) of the stage box, kept inside it. */
  show(text: string, x: number, y: number): void;
  hide(): void;
}

/** A tooltip living in `box` (the stage box, positioned). */
export function tipView(box: HTMLElement): TipView {
  const tip = el("div", { class: "fig-tip", attrs: { "aria-hidden": "true" } });
  tip.hidden = true;
  box.append(tip);
  return {
    el: tip,
    show: (text, x, y) => {
      if (text === "") {
        tip.hidden = true;
        return;
      }
      tip.textContent = text;
      tip.hidden = false;
      const width = box.clientWidth || 390;
      tip.style.left = `${String(Math.min(Math.max(x, 70), Math.max(70, width - 70)))}px`;
      tip.style.top = `${String(Math.max(y, 28))}px`;
    },
    hide: () => {
      tip.hidden = true;
    },
  };
}
