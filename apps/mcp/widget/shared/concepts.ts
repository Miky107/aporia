// The comprehension map (docs/mockups/escenas-v2, `.path`): the project's concepts in order, each with a status glyph and
// its status in words, never a percentage. A concept expands to the person's own words and the figure it was seen on.
// Shared by the figure's study rail and the project widget.
import type { ConceptStatus, ProjectSnapshot } from "../../src/shared/types.js";
import { button, el } from "./dom.js";
import { statusLabel, type Text } from "./i18n.js";
import { sealElement } from "./seal.js";

export type Concept = ProjectSnapshot["concepts"][number];

export interface ConceptMapOptions {
  readonly text: Text;
  /** The figure on screen; its concepts are ringed. */
  readonly current?: number;
  /** Shows "Open Fig. N" in an expanded concept that has a figure. */
  readonly onOpenFigure?: (figure: number) => void;
}

/** Statuses in their order of depth. */
export const STATUSES: readonly ConceptStatus[] = [
  "seen",
  "practiced",
  "explained",
  "consolidated",
];

let mapCount = 0;

function details(c: Concept, o: ConceptMapOptions, id: string): HTMLElement {
  const t = o.text.t;
  const quote = c.quote
    ? el("blockquote", { class: "exp-quote" }, [c.quote, " ", sealElement(t, "person")])
    : undefined;
  const due = c.dueAt
    ? el("p", {
        class: "exp-due",
        text: t("widget.nextReview", { concept: c.title, date: o.text.date(c.dueAt) }),
      })
    : undefined;
  const figure = c.figure;
  const open =
    figure !== undefined && o.onOpenFigure
      ? button(t("widget.openFigure", { n: figure }), () => o.onOpenFigure?.(figure), {
          class: "quiet",
        })
      : undefined;
  const empty = !quote && !due && !open ? el("p", { text: t("widget.empty") }) : undefined;
  const exp = el("div", { class: "exp", attrs: { id } }, [quote, due, open, empty]);
  exp.hidden = true;
  return exp;
}

function conceptNode(c: Concept, o: ConceptMapOptions, id: string): HTMLLIElement {
  const exp = details(c, o, id);
  const main = el(
    "button",
    { class: "main", attrs: { type: "button", "aria-expanded": "false", "aria-controls": id } },
    [
      el("span", { class: "st", attrs: { "aria-hidden": "true" } }),
      el("span", { class: "nt", text: c.title }),
      el("span", { class: "ns", text: statusLabel(o.text.t, c.status) }),
    ],
  );
  main.addEventListener("click", () => {
    exp.hidden = !exp.hidden;
    main.setAttribute("aria-expanded", String(!exp.hidden));
  });
  const current = o.current !== undefined && c.figure === o.current;
  const li = el(
    "li",
    { class: current ? "nd cur" : "nd", attrs: { "data-status": c.status, "data-key": c.key } },
    [main, exp],
  );
  if (current) main.setAttribute("aria-current", "true");
  return li;
}

/** The map of `concepts`, or a calm empty line. O(concepts). */
export function conceptMap(concepts: readonly Concept[], o: ConceptMapOptions): HTMLElement {
  if (concepts.length === 0)
    return el("p", { class: "muted", text: o.text.t("widget.noConcepts") });
  mapCount += 1;
  const prefix = `concept-${String(mapCount)}`;
  return el(
    "ol",
    { class: "path" },
    concepts.map((c, i) => conceptNode(c, o, `${prefix}-${String(i)}`)),
  );
}

/** The four statuses with their glyphs, in words. O(1). */
export function conceptLegend(text: Text): HTMLElement {
  return el(
    "ul",
    { class: "lg", attrs: { "aria-hidden": "true" } },
    STATUSES.map((s) =>
      el("li", { attrs: { "data-status": s } }, [
        el("span", { class: "st" }),
        statusLabel(text.t, s),
      ]),
    ),
  );
}

export const CONCEPTS_CSS = `
.path { position: relative; display: flex; flex-direction: column; gap: 4px; }
.path::before { content: ""; position: absolute; left: 7px; top: 24px; bottom: 24px; width: 1px; background: var(--scene-line); }
.nd { position: relative; }
.st { position: absolute; left: 0; top: 12px; width: 15px; height: 15px; border-radius: 50%; z-index: 1;
  border: 1.5px solid var(--scene-muted); background: var(--scene-surface-2); }
[data-status="practiced"] > .st, [data-status="practiced"] > .main .st { border-color: var(--scene-ink);
  background: linear-gradient(90deg, var(--scene-ink) 50%, var(--scene-surface-2) 50%); }
[data-status="explained"] > .st, [data-status="explained"] > .main .st { border-color: var(--scene-accent); background: var(--scene-accent); }
[data-status="consolidated"] > .st, [data-status="consolidated"] > .main .st { border-color: var(--scene-accent);
  background: var(--scene-accent); box-shadow: inset 0 0 0 2.5px var(--scene-surface-2); }
.nd.cur .st { outline: 3px solid var(--scene-accent-soft); }
.nd .main { display: block; width: 100%; min-height: 44px; text-align: left; border: 0; background: none; cursor: pointer;
  padding: 8px 12px 8px 30px; border-radius: 10px; }
.nd .main:hover, .nd.cur .main { background: var(--scene-surface); }
.nd.cur .main { box-shadow: 0 0 0 1px var(--scene-line); }
.nt { display: block; font-size: 14.5px; font-weight: 600; line-height: 1.35; }
.ns { display: block; font-size: 13px; line-height: 1.4; color: var(--scene-text-muted); }
[data-status="explained"] .ns, [data-status="consolidated"] .ns { color: var(--scene-accent); font-weight: 600; }
.exp { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin: 0 0 8px 30px; padding: 8px 12px;
  font-size: 14px; color: var(--scene-text-muted); border-left: 2px solid var(--scene-accent); background: var(--scene-surface);
  border-radius: 0 10px 10px 0; }
.exp[hidden] { display: none; }
.exp-quote { margin: 0; color: var(--scene-ink); }
.lg { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; padding: 12px; font-size: 12.5px;
  color: var(--scene-text-muted); background: var(--scene-surface); border: 1px solid var(--scene-line); border-radius: 10px; }
.lg li { display: flex; align-items: center; gap: 8px; }
.lg .st { position: static; flex: none; width: 12px; height: 12px; }
`;
