// aporia_recall: what Aporia remembers across projects, and the concepts two projects share (bridges, never auto-linked).
import { liveNodes } from "./nodes.js";
import { isDue } from "./review.js";
import { conceptKey } from "./slug.js";
import type { ProjectFile } from "./types.js";

export interface RecallProject {
  readonly project: string;
  readonly mode: string;
  readonly goal: string;
  readonly updatedAt: string;
  readonly due: number;
}

export interface RecallMatch {
  readonly project: string;
  readonly id: string;
  readonly kind: string;
  readonly text: string;
}

export interface RecallBridge {
  readonly concept: string;
  readonly projects: readonly string[];
  readonly confirmed: boolean;
}

export interface Recall {
  readonly projects: readonly RecallProject[];
  readonly matches: readonly RecallMatch[];
  readonly bridges: readonly RecallBridge[];
}

const MAX_MATCHES = 20;

const summary = (p: ProjectFile, now: Date): RecallProject => ({
  project: p.slug,
  mode: p.mode,
  goal: p.goal,
  updatedAt: p.updatedAt,
  due: p.concepts.filter((c) => isDue(c.dueAt, now)).length,
});

/** Concepts and live nodes whose words contain the query (accents and case folded). */
function matchesOf(projects: readonly ProjectFile[], query: string): RecallMatch[] {
  const q = conceptKey(query);
  const hit = (text: string): boolean => conceptKey(text).includes(q);
  return projects
    .flatMap((p) => [
      ...p.concepts
        .filter((c) => hit(c.title))
        .map((c) => ({ project: p.slug, id: c.id, kind: "concept", text: c.title })),
      ...liveNodes(p)
        .filter((n) => hit(`${n.text} ${n.quote ?? ""}`))
        .map((n) => ({
          project: p.slug,
          id: n.id,
          kind: n.kind,
          text: n.quote === undefined ? n.text : `${n.text} — "${n.quote}"`,
        })),
    ])
    .slice(0, MAX_MATCHES);
}

/** Concept keys present in more than one project; `focus` limits them to one project's keys. */
function bridgesOf(projects: readonly ProjectFile[], focus: string | undefined): RecallBridge[] {
  const owners = new Map<string, string[]>();
  for (const p of projects)
    for (const c of p.concepts) owners.set(c.key, [...(owners.get(c.key) ?? []), p.slug]);
  const confirmed = (key: string, slugs: readonly string[]): boolean =>
    projects.some(
      (p) =>
        slugs.includes(p.slug) &&
        p.bridges.some((b) => b.concept === key && slugs.includes(b.project)),
    );
  return [...owners.entries()]
    .filter(([, slugs]) => slugs.length > 1 && (focus === undefined || slugs.includes(focus)))
    .map(([concept, slugs]) => ({
      concept,
      projects: slugs,
      confirmed: confirmed(concept, slugs),
    }));
}

export interface RecallInput {
  readonly query?: string | undefined;
  readonly project?: string | undefined;
}

/** Projects (most recent first), matches for the query and bridges between projects. */
export function recall(projects: readonly ProjectFile[], input: RecallInput, now: Date): Recall {
  const scoped =
    input.project === undefined ? projects : projects.filter((p) => p.slug === input.project);
  const ordered = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return {
    projects: ordered.map((p) => summary(p, now)),
    matches:
      input.query === undefined || input.query.trim() === "" ? [] : matchesOf(scoped, input.query),
    bridges: bridgesOf(projects, input.project),
  };
}

/** The text the model reads. Bridges are offered, never assumed. */
export function recallText(result: Recall): string {
  const projects = result.projects.map(
    (p) =>
      `- ${p.project} · ${p.mode} · ${p.goal} · ${p.updatedAt.slice(0, 10)}${p.due > 0 ? ` · ${String(p.due)} reviews due` : ""}`,
  );
  const matches = result.matches.map((m) => `- ${m.project}/${m.id} ${m.kind}: ${m.text}`);
  const bridges = result.bridges.map(
    (b) =>
      `- "${b.concept}" appears in ${b.projects.join(" and ")}${b.confirmed ? " (confirmed link)" : " (not confirmed: ask the person before linking)"}`,
  );
  const parts = [
    projects.length === 0 ? "No projects yet." : ["Projects:", ...projects].join("\n"),
    matches.length === 0 ? "" : ["Matches:", ...matches].join("\n"),
    bridges.length === 0 ? "" : ["Bridges between projects:", ...bridges].join("\n"),
  ];
  return parts.filter((p) => p !== "").join("\n\n");
}
