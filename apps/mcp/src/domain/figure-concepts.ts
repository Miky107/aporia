// Which concepts a figure shows, decided simply and deterministically: a record entry that names both a concept and a
// figure links them; a figure act (aporia_show, aporia_update) links the concepts named by the figure's title, by a
// focused piece's id, or by that piece's label in the spec. A concept keeps the first figure it was linked to.
import { findConcept } from "./concepts.js";
import type { ProjectFile } from "./types.js";

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const list = (v: unknown, key: string): Json[] => {
  const items = isObject(v) ? v[key] : undefined;
  return Array.isArray(items) ? items.filter(isObject) : [];
};

/** Collections whose items are pieces a focus may name, with the field that labels them. */
const PIECES = ["nodes", "parts", "events", "states", "claims", "items"] as const;

/** The label of the piece `piece` of primitive `owner` in the spec, if it has one. O(primitives + pieces). */
function pieceLabel(spec: unknown, owner: string, piece: string): string | undefined {
  const primitive = list(spec, "primitives").find((p) => p["id"] === owner);
  const found = PIECES.flatMap((key) => list(primitive, key)).find((p) => p["id"] === piece);
  const label = found?.["label"];
  return typeof label === "string" ? label : undefined;
}

/** The names a figure act points at: the title, then each focused piece's id and label. O(focus × spec). */
export function namesOf(title: string, spec: unknown, focus: readonly string[]): string[] {
  const pieces = focus.flatMap((target) => {
    const dot = target.indexOf(".");
    if (dot < 1) return [target];
    const piece = target.slice(dot + 1);
    const label = pieceLabel(spec, target.slice(0, dot), piece);
    return label === undefined ? [piece] : [piece, label];
  });
  return [title, ...pieces];
}

/** The project with every concept `names` match linked to `figure`, unless it already has one. O(names × concepts). */
export function linkConcepts(
  project: ProjectFile,
  figure: number,
  names: readonly string[],
): ProjectFile {
  const ids = new Set(
    names.flatMap((name) => {
      const c = findConcept(project, name);
      return c && c.figure === undefined ? [c.id] : [];
    }),
  );
  if (ids.size === 0) return project;
  return {
    ...project,
    concepts: project.concepts.map((c) => (ids.has(c.id) ? { ...c, figure } : c)),
  };
}
