// Views of a project: the short texts the model reads and tells the person in words.
import { happenedText } from "./concepts.js";
import { continuationLines } from "./continuation.js";
import type { NodeKind, ProjectView } from "../shared/types.js";
import { timelineText } from "./modes.js";
import { liveNodes } from "./nodes.js";
import { progressLines } from "./progress.js";
import type { Concept, ProjectFile, StoredNode } from "./types.js";

export const PROJECT_VIEWS = [
  "map",
  "hypotheses",
  "claims",
  "decisions",
  "objections",
] as const satisfies readonly ProjectView[];

/** Node kinds each view lists; `map` shows every live node. */
const VIEW_KINDS: Readonly<Record<ProjectView, readonly NodeKind[] | "all">> = {
  map: "all",
  hypotheses: ["hypothesis", "prediction", "question"],
  claims: ["claim", "evidence", "source"],
  decisions: ["decision", "assumption"],
  objections: ["objection"],
};

/** Live nodes a view shows. */
export function nodesFor(
  project: ProjectFile,
  view: ProjectView,
  includeSuperseded = false,
): StoredNode[] {
  const kinds = VIEW_KINDS[view];
  const live = includeSuperseded ? [...project.nodes] : liveNodes(project);
  return kinds === "all" ? live : live.filter((n) => kinds.includes(n.kind));
}

export interface NodePage {
  readonly nodes: readonly StoredNode[];
  readonly total: number;
  readonly nextBefore?: string | undefined;
}

/** Cursor is a stored node identity, so appended records do not shift older pages. */
export function nodePage(
  project: ProjectFile,
  view: ProjectView,
  options: {
    before?: string | undefined;
    limit?: number | undefined;
    includeSuperseded?: boolean | undefined;
  } = {},
): NodePage {
  const all = nodesFor(project, view, options.includeSuperseded);
  const boundary =
    options.before === undefined
      ? project.nodes.length
      : project.nodes.findIndex((node) => node.id === options.before);
  if (boundary < 0) throw new Error("unknown node cursor");
  const prior = new Set(project.nodes.slice(0, boundary).map((node) => node.id));
  const eligible = all.filter((node) => prior.has(node.id));
  const limit = options.limit ?? 30;
  const nodes = eligible.slice(-limit);
  return {
    nodes,
    total: all.length,
    ...(eligible.length > limit ? { nextBefore: nodes[0]?.id } : {}),
  };
}

const conceptLine = (c: Concept): string => {
  const open = c.misconceptions.filter((m) => m.open).map((m) => m.text);
  const tensions = open.length > 0 ? ` · open misconceptions: ${open.join("; ")}` : "";
  const quote = c.quote === undefined ? "" : ` · said: "${c.quote}"`;
  return `- ${c.title} · happened here: ${happenedText(c)}${quote}${tensions}`;
};

const nodeLine = (n: StoredNode): string =>
  `- ${n.id} ${n.kind}${n.status === undefined ? "" : ` (${n.status})`}: ${n.text}${n.quote === undefined ? "" : ` — "${n.quote}"`} · ${n.provenance}${n.supersededBy === undefined ? "" : ` · superseded by ${n.supersededBy}`}`;

const section = (title: string, lines: readonly string[]): string[] =>
  lines.length === 0 ? [] : [title, ...lines];

/** The project summary the model reads: progress per mode used, the mode timeline, concepts, the view's nodes, figures. */
export function projectText(
  project: ProjectFile,
  view: ProjectView,
  selected = nodePage(project, view),
): string {
  const figures = project.figures.map(
    (f) =>
      `- Fig. ${String(f.figure)} · v${String(f.latest)} · ${f.title} · ${f.state}${f.activity === undefined ? "" : ` · ${f.activity}`}`,
  );
  const nodes = selected.nodes.map(nodeLine);
  return [
    `Project ${project.slug} · mode ${project.mode} · goal: ${project.goal}`,
    ...section(
      "Continuation (authored context, not proof of understanding):",
      continuationLines(project),
    ),
    ...(view === "map"
      ? [
          ...section(
            "Progress (say it in words; never name a mode to the person):",
            progressLines(project),
          ),
          timelineText(project),
          ...section(
            "Concepts (what happened in this project, with its record ids; not a measure of understanding):",
            project.concepts.map(conceptLine),
          ),
        ]
      : []),
    ...section(`Nodes (${view}):`, nodes),
    ...(selected.nextBefore === undefined
      ? []
      : [
          `More records available: aporia_project with view ${view} and before ${selected.nextBefore}. Showing ${String(nodes.length)} of ${String(selected.total)} matching records.`,
        ]),
    ...(view === "map" ? section("Figures:", figures) : []),
  ].join("\n");
}
