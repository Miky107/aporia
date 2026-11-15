// Project files written by older versions. Fields they carry that this version no longer reads (a concept's status,
// reviewStep, dueAt or lastEvidenceAt, the project's coverage) are kept as they are and ignored; nothing is migrated
// away. Only what this version reads and older files lack is filled in.
import type { Concept, ProjectFile } from "./types.js";

/** The concept with an empty event list when its file predates events. */
const withEvents = (concept: Concept): Concept =>
  Array.isArray((concept as Partial<Concept>).events) ? concept : { ...concept, events: [] };

/** A loaded project this version can read, whatever version wrote it. */
export const readable = (project: ProjectFile): ProjectFile => ({
  ...project,
  concepts: project.concepts.map(withEvents),
});
