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
  if (title?.textContent.trim()) return cut(title.textContent.trim());
  if (node.hasAttribute("data-primitive") || node.querySelector("[data-primitive]")) return "";
  const text = linesOf(node);
  return cut(text.replace(/\s+/g, " ").trim());
}

export interface TipView {
  readonly el: HTMLElement;
  /** Shows `text` above the point (`x`, `y`) of the stage box, kept inside it. */
  show(text: string, x: number, y: number, bottom?: number): void;
  hide(): void;
}

/** A tooltip living in `box` (the stage box, positioned). */
export function tipView(box: HTMLElement): TipView {
  const tip = el("div", { class: "fig-tip", attrs: { "aria-hidden": "true" } });
  tip.hidden = true;
  box.append(tip);
  return {
    el: tip,
    show: (text, x, y, bottom = y) => {
      if (text === "") {
        tip.hidden = true;
        return;
      }
      tip.textContent = text;
      tip.hidden = false;
      const width = box.clientWidth || 390;
      const height = box.clientHeight || 340;
      const w = tip.offsetWidth;
      const h = tip.offsetHeight;
      const clamp = (v: number, max: number) => Math.max(8, Math.min(v, Math.max(8, max)));
      tip.style.left = `${String(clamp(x - w / 2, width - w - 8))}px`;
      const above = y - h - 8;
      tip.style.top = `${String(clamp(above >= 8 ? above : bottom + 8, height - h - 8))}px`;
    },
    hide: () => {
      tip.hidden = true;
    },
  };
}
