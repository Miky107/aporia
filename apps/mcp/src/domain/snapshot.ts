// Views of a project: the widget snapshot (ProjectSnapshot) and the short texts the model reads.
import type { NodeKind, ProjectNodeView, ProjectSnapshot, ProjectView } from "../shared/types.js";
import { liveNodes } from "./nodes.js";
import { isDue } from "./review.js";
import type { Concept, ProjectFile, StoredNode } from "./types.js";

export const PROJECT_VIEWS = [
  "map",
  "hypotheses",
  "claims",
  "decisions",
  "objections",
  "coverage",
] as const satisfies readonly ProjectView[];

/** Node kinds each view lists; `map` shows every live node. */
const VIEW_KINDS: Readonly<Record<ProjectView, readonly NodeKind[] | "all">> = {
  map: "all",
  hypotheses: ["hypothesis", "prediction", "question"],
  claims: ["claim", "evidence", "source"],
  decisions: ["decision", "assumption"],
  objections: ["objection"],
  coverage: [],
};

const nodeView = (n: StoredNode): ProjectNodeView => ({
  id: n.id,
  kind: n.kind,
  text: n.text,
  provenance: n.provenance,
  createdAt: n.createdAt,
  ...(n.quote === undefined ? {} : { quote: n.quote }),
  ...(n.status === undefined ? {} : { status: n.status }),
  ...(n.figure === undefined ? {} : { figure: n.figure }),
});

/** Live nodes a view shows. */
export function nodesFor(project: ProjectFile, view: ProjectView): StoredNode[] {
  const kinds = VIEW_KINDS[view];
  const live = liveNodes(project);
  return kinds === "all" ? live : live.filter((n) => kinds.includes(n.kind));
}

/** Concepts whose review date has passed, oldest first. */
export const dueConcepts = (project: ProjectFile, now: Date): Concept[] =>
  project.concepts
    .filter((c) => isDue(c.dueAt, now))
    .sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));

const nextReview = (project: ProjectFile): ProjectSnapshot["nextReview"] => {
  const next = [...project.concepts]
    .filter((c) => c.dueAt !== undefined)
    .sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""))[0];
  return next?.dueAt === undefined ? undefined : { concept: next.title, dueAt: next.dueAt };
};

/** The data the project widget and the study rail draw. */
export function snapshotOf(project: ProjectFile, view: ProjectView): ProjectSnapshot {
  const review = nextReview(project);
  return {
    project: project.slug,
    title: project.title,
    mode: project.mode,
    goal: project.goal,
    localization: project.localization,
    concepts: project.concepts.map((c) => ({
      id: c.id,
      key: c.key,
      title: c.title,
      status: c.status,
      ...(c.quote === undefined ? {} : { quote: c.quote }),
      ...(c.figure === undefined ? {} : { figure: c.figure }),
      ...(c.dueAt === undefined ? {} : { dueAt: c.dueAt }),
    })),
    nodes: nodesFor(project, view).map(nodeView),
    figures: project.figures.map((f) => ({
      figure: f.figure,
      version: f.latest,
      title: f.title,
      state: f.state,
    })),
    ...(review === undefined ? {} : { nextReview: review }),
    ...(project.coverage.length === 0
      ? {}
      : { coverage: project.coverage.map((s) => ({ section: s.section, marks: [...s.marks] })) }),
    view,
  };
}

const conceptLine = (c: Concept): string => {
  const open = c.misconceptions.filter((m) => m.open).map((m) => m.text);
  const tensions = open.length > 0 ? ` · open misconceptions: ${open.join("; ")}` : "";
  const quote = c.quote === undefined ? "" : ` · said: "${c.quote}"`;
  const due = c.dueAt === undefined ? "" : ` · review ${c.dueAt.slice(0, 10)}`;
  return `- ${c.title} [${c.status}]${quote}${tensions}${due}`;
};

const nodeLine = (n: StoredNode): string =>
  `- ${n.id} ${n.kind}${n.status === undefined ? "" : ` (${n.status})`}: ${n.text}${n.quote === undefined ? "" : ` — "${n.quote}"`} · ${n.provenance}`;

const section = (title: string, lines: readonly string[]): string[] =>
  lines.length === 0 ? [] : [title, ...lines];

/** The project summary the model reads: concepts, the view's nodes, figures, coverage. */
export function projectText(project: ProjectFile, view: ProjectView): string {
  const figures = project.figures.map(
    (f) => `- Fig. ${String(f.figure)} · v${String(f.latest)} · ${f.title} · ${f.state}`,
  );
  const coverage = project.coverage.map((s) => `- ${s.section}: ${s.marks.join(", ")}`);
  const nodes = view === "coverage" ? [] : nodesFor(project, view).slice(-30).map(nodeLine);
  return [
    `Project ${project.slug} · mode ${project.mode} · goal: ${project.goal}`,
    ...section("Concepts:", project.concepts.map(conceptLine)),
    ...section(`Nodes (${view}):`, nodes),
    ...section("Figures:", figures),
    ...section("Coverage:", coverage),
  ].join("\n");
}
