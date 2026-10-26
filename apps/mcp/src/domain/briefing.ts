import { CURRENT_INTENT } from "../guide/continuity.js";
import { activeFigure, continuationLines } from "./continuation.js";
import { liveNodes } from "./nodes.js";
import { timelineText } from "./modes.js";
import type { ProjectFile } from "./types.js";

/** Keep the source route visible without turning the compact briefing into its history. */
function coverageLines(project: ProjectFile): string[] {
  const recent = project.coverage.slice(-5);
  if (recent.length === 0) return [];
  return [
    `Recorded source coverage (latest ${String(recent.length)} of ${String(project.coverage.length)} parts; not a complete route or evidence of mastery):`,
    ...recent.map((part) => {
      const label =
        part.section.length > 200 ? `${part.section.slice(0, 200)}… (excerpt)` : part.section;
      return `- ${label}: ${part.marks.join(", ")}`;
    }),
    'Use aporia_project view "coverage" for the full recorded route. Missing coverage is unrecorded, not proof that a part was skipped or understood.',
  ];
}

/** Working context, not the complete history or evidence needed to assess mastery. */
export function projectBriefing(project: ProjectFile): string {
  const current = activeFigure(project);
  const figure = project.figures.find((entry) => entry.figure === current);
  const nodes = liveNodes(project);
  const open = nodes.filter(
    (node) =>
      ["question", "objection"].includes(node.kind) &&
      node.status !== "closed" &&
      node.status !== "refuted",
  );
  const excerpts = open.slice(-5).map((node) => {
    const text = node.text.length > 200 ? `${node.text.slice(0, 200)}… (excerpt)` : node.text;
    return `- ${node.id} ${node.kind}: ${text}`;
  });
  const concepts = project.concepts
    .slice(-5)
    .map(
      (concept) =>
        `- ${concept.title} [${concept.status}] (stored status; inspect evidence before inferring capability)`,
    );
  const work = nodes
    .filter((node) => ["hypothesis", "requirement", "symptom", "decision"].includes(node.kind))
    .slice(-3)
    .map(
      (node) =>
        `- ${node.id} ${node.kind} (${node.provenance}): ${node.text.slice(0, 200)}${node.text.length > 200 ? "… (excerpt)" : ""}`,
    );
  return [
    `Goal: ${project.goal}`,
    CURRENT_INTENT,
    ...continuationLines(project),
    timelineText(
      project.modeHistory === undefined
        ? project
        : {
            ...project,
            modeHistory:
              project.modeHistory.length > 3
                ? [...project.modeHistory.slice(0, 1), ...project.modeHistory.slice(-2)]
                : project.modeHistory,
          },
    ),
    ...(project.modeHistory !== undefined && project.modeHistory.length > 3
      ? [
          "Timeline abbreviated to its origin and two latest transitions; aporia_project retains the full timeline.",
        ]
      : []),
    ...(figure === undefined
      ? []
      : [
          `Active figure: ${String(figure.figure)} · v${String(figure.latest)} · ${figure.title} · ${figure.state}`,
        ]),
    ...excerpts,
    ...concepts,
    ...work,
    ...coverageLines(project),
    `History available: ${String(project.concepts.length)} concepts, ${String(project.nodes.length)} records, ${String(project.figures.length)} figures. Open questions/objections: ${String(open.length)}; showing up to five excerpts.`,
    "Use aporia_project for full history or a targeted view, and with figure for its editable source. This briefing is not evidence of understanding.",
  ].join("\n");
}
