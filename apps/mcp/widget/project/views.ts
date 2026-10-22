// The project widget's views (docs/UX.md §3): inline is a short summary (concepts with their status in words, the next
// review, open decisions, "Open project"); fullscreen adds one panel per project view. Pure renderers over a snapshot:
// no host calls, so the shell decides what each button does.
import type {
  CoverageMark,
  NodeKind,
  ProjectNodeView,
  ProjectSnapshot,
  ProjectView,
} from "../../src/shared/types.js";
import { conceptLegend, conceptMap } from "../shared/concepts.js";
import { button, el } from "../shared/dom.js";
import type { MessageKey, Text } from "../shared/i18n.js";
import { sealElement } from "../shared/seal.js";

export interface ViewOptions {
  readonly text: Text;
  readonly onOpenFigure: (figure: number) => void;
}

/** Views in tab order. */
export const VIEWS: readonly ProjectView[] = [
  "map",
  "hypotheses",
  "claims",
  "decisions",
  "objections",
  "coverage",
];

/** Concepts the inline summary lists before "and N more". */
export const INLINE_CONCEPTS = 6;
/** Open decisions the inline summary lists. */
export const INLINE_DECISIONS = 3;

const COVERAGE_MARKS: readonly CoverageMark[] = [
  "introduced",
  "practiced",
  "demonstrated",
  "reviewed",
];

/** Node statuses the catalog has words for; others are wire values and stay unsaid. */
const NODE_STATUS: Readonly<Record<string, MessageKey>> = {
  open: "widget.nodeStatus.open",
  closed: "widget.nodeStatus.closed",
};

/** A decision is open until it is closed. */
export const isOpenDecision = (n: ProjectNodeView): boolean =>
  n.kind === "decision" && n.status !== "closed";

/** Nodes grouped by kind, kinds in first-seen order. O(nodes). */
export function groupByKind(nodes: readonly ProjectNodeView[]): [NodeKind, ProjectNodeView[]][] {
  const groups = new Map<NodeKind, ProjectNodeView[]>();
  for (const n of nodes) groups.set(n.kind, [...(groups.get(n.kind) ?? []), n]);
  return Array.from(groups.entries());
}

export const projectTitle = (s: ProjectSnapshot): string => (s.title === "" ? s.project : s.title);

function section(title: string, ...body: readonly (HTMLElement | undefined)[]): HTMLElement {
  return el("section", { class: "proj-section" }, [
    el("h2", { class: "proj-h", text: title }),
    ...body,
  ]);
}

/** Mode word, title and goal. O(1). */
export function projectHeader(s: ProjectSnapshot, text: Text): HTMLElement {
  return el("header", { class: "proj-head" }, [
    el("p", {
      class: "proj-mode",
      text: `${text.t("widget.project")} · ${text.t(`widget.mode.${s.mode}`)}`,
    }),
    el("h1", { class: "proj-title", text: projectTitle(s) }),
    s.goal === "" ? undefined : el("p", { class: "proj-goal", text: s.goal }),
  ]);
}

function nextReview(s: ProjectSnapshot, text: Text): HTMLElement | undefined {
  const r = s.nextReview;
  if (!r) return undefined;
  return el("p", {
    class: "proj-review",
    text: text.t("widget.nextReview", { concept: r.concept, date: text.date(r.dueAt) }),
  });
}

/** One node: the person's words or the node's text, its seal, its status in words and its figure. O(1). */
function nodeItem(n: ProjectNodeView, o: ViewOptions): HTMLLIElement {
  const t = o.text.t;
  const statusKey = n.status === undefined ? undefined : NODE_STATUS[n.status];
  const figure = n.figure;
  const words =
    n.quote === undefined
      ? el("p", { class: "node-text", text: n.text })
      : el("blockquote", { class: "node-text node-quote", text: n.quote });
  const meta = el("div", { class: "node-meta" }, [
    sealElement(t, n.provenance),
    statusKey === undefined ? undefined : el("span", { class: "node-status", text: t(statusKey) }),
    figure === undefined
      ? undefined
      : button(
          t("widget.openFigure", { n: figure }),
          () => {
            o.onOpenFigure(figure);
          },
          { class: "quiet node-fig" },
        ),
  ]);
  return el("li", { class: "node", attrs: { "data-kind": n.kind, "data-status": n.status } }, [
    words,
    meta,
  ]);
}

/** Nodes as lists under kind headings; a calm line when there are none. O(nodes). */
export function nodeSections(nodes: readonly ProjectNodeView[], o: ViewOptions): HTMLElement {
  if (nodes.length === 0) return el("p", { class: "muted", text: o.text.t("widget.empty") });
  return el(
    "div",
    { class: "proj-groups" },
    groupByKind(nodes).map(([kind, list]) =>
      section(
        o.text.t(`widget.kind.${kind}`),
        el(
          "ul",
          { class: "nodes" },
          list.map((n) => nodeItem(n, o)),
        ),
      ),
    ),
  );
}

/** Coverage by section, each mark in words; a section with no marks says "not yet". O(sections). */
export function coverageView(s: ProjectSnapshot, text: Text): HTMLElement {
  const rows = s.coverage ?? [];
  if (rows.length === 0) return el("p", { class: "muted", text: text.t("widget.empty") });
  return el(
    "ul",
    { class: "coverage" },
    rows.map((row) => {
      const marks = COVERAGE_MARKS.filter((m) => row.marks.includes(m)).map((m) =>
        el("li", { attrs: { "data-mark": m }, text: text.t(`widget.coverage.${m}`) }),
      );
      const words =
        marks.length === 0
          ? [el("li", { class: "muted", text: text.t("widget.status.pending") })]
          : marks;
      return el("li", { class: "cov-row" }, [
        el("span", { class: "cov-section", text: row.section }),
        el("ul", { class: "cov-marks" }, words),
      ]);
    }),
  );
}

/** The project's figures; each opens again in the chat. O(figures). */
export function figureList(s: ProjectSnapshot, o: ViewOptions): HTMLElement {
  if (s.figures.length === 0) return el("p", { class: "muted", text: o.text.t("widget.empty") });
  const t = o.text.t;
  return el(
    "ul",
    { class: "proj-figures" },
    s.figures.map((f) => {
      const b = button(
        `${t("widget.figure", { n: f.figure })} · ${f.title}`,
        () => {
          o.onOpenFigure(f.figure);
        },
        { class: "proj-link" },
      );
      b.append(el("span", { class: "muted", text: t(`widget.state.${f.state}`) }));
      return el("li", {}, [b]);
    }),
  );
}

function decisionList(s: ProjectSnapshot, o: ViewOptions, limit: number): HTMLElement {
  const open = s.nodes.filter(isOpenDecision);
  if (open.length === 0) return el("p", { class: "muted", text: o.text.t("widget.noDecisions") });
  return el(
    "ul",
    { class: "nodes" },
    open.slice(0, limit).map((n) => nodeItem(n, o)),
  );
}

/** The inline summary. O(concepts + nodes). */
export function inlineView(s: ProjectSnapshot, o: ViewOptions): HTMLElement {
  const t = o.text.t;
  const shown = s.concepts.slice(0, INLINE_CONCEPTS);
  const more = s.concepts.length - shown.length;
  return el("div", { class: "proj-inline" }, [
    projectHeader(s, o.text),
    section(
      t("widget.concepts"),
      conceptMap(shown, { text: o.text, onOpenFigure: o.onOpenFigure }),
      more > 0 ? el("p", { class: "muted", text: t("widget.more", { n: more }) }) : undefined,
    ),
    nextReview(s, o.text),
    section(t("widget.openDecisions"), decisionList(s, o, INLINE_DECISIONS)),
  ]);
}

/** The map panel: the comprehension map with its legend, then the next review and the figures. O(concepts + figures). */
export function mapPanel(s: ProjectSnapshot, o: ViewOptions): HTMLElement {
  const t = o.text.t;
  return el("div", { class: "proj-map" }, [
    section(
      t("widget.map"),
      conceptMap(s.concepts, { text: o.text, onOpenFigure: o.onOpenFigure }),
      conceptLegend(o.text),
    ),
    el("div", { class: "proj-side" }, [
      nextReview(s, o.text),
      section(t("widget.figures"), figureList(s, o)),
    ]),
  ]);
}

/** The panel of `view`. O(snapshot). */
export function panelOf(view: ProjectView, s: ProjectSnapshot, o: ViewOptions): HTMLElement {
  if (view === "map") return mapPanel(s, o);
  if (view === "coverage") return coverageView(s, o.text);
  return nodeSections(s.nodes, o);
}
