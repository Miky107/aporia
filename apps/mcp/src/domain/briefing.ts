import { CURRENT_INTENT } from "../guide/continuity.js";
import { happenedText } from "./concepts.js";
import { activeFigure, continuationLines } from "./continuation.js";
import { liveNodes } from "./nodes.js";
import { timelineText } from "./modes.js";
import type { ProjectFile } from "./types.js";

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
        `- ${concept.title}: ${happenedText(concept)} (what happened here, not a measure of understanding)`,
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
    `History available: ${String(project.concepts.length)} concepts, ${String(project.nodes.length)} records, ${String(project.figures.length)} figures. Open questions/objections: ${String(open.length)}; showing up to five excerpts.`,
    "Use aporia_project for full history or a targeted view, and with figure for its editable source. This briefing is not evidence of understanding.",
  ].join("\n");
}
