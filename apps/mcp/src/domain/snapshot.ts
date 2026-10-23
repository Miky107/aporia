// Views of a project: the short texts the model reads and tells the person in words.
import { continuationLines } from "./continuation.js";
import type { NodeKind, ProjectView } from "../shared/types.js";
import { timelineText } from "./modes.js";
import { liveNodes } from "./nodes.js";
import { progressLines } from "./progress.js";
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

/** The project summary the model reads: progress per mode used, the mode timeline, concepts, the view's nodes, figures, coverage. */
export function projectText(project: ProjectFile, view: ProjectView): string {
  const figures = project.figures.map(
    (f) =>
      `- Fig. ${String(f.figure)} · v${String(f.latest)} · ${f.title} · ${f.state}${f.activity === undefined ? "" : ` · ${f.activity}`}`,
  );
  const coverage = project.coverage.map((s) => `- ${s.section}: ${s.marks.join(", ")}`);
  const nodes = view === "coverage" ? [] : nodesFor(project, view).slice(-30).map(nodeLine);
  return [
    `Project ${project.slug} · mode ${project.mode} · goal: ${project.goal}`,
    ...section(
      "Continuation (authored context, not proof of understanding):",
      continuationLines(project),
    ),
    ...section(
      "Progress (say it in words; never name a mode to the person):",
      progressLines(project),
    ),
    timelineText(project),
    ...section("Concepts:", project.concepts.map(conceptLine)),
    ...section(`Nodes (${view}):`, nodes),
    ...section("Figures:", figures),
    ...section("Coverage:", coverage),
  ].join("\n");
}
