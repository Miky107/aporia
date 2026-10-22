// Course coverage: the author's sections with marks. A deepening branch is not a section, so it never counts.
import type { Bridge, CoverageMark, ProjectFile } from "./types.js";

/** Adds `mark` to `section`, creating the section in the author's order of first mention. */
export function markCoverage(
  project: ProjectFile,
  section: string,
  mark: CoverageMark,
): ProjectFile {
  const name = section.trim();
  const exists = project.coverage.some((s) => s.section === name);
  const coverage = exists
    ? project.coverage.map((s) =>
        s.section === name && !s.marks.includes(mark) ? { ...s, marks: [...s.marks, mark] } : s,
      )
    : [...project.coverage, { section: name, marks: [mark] }];
  return { ...project, coverage };
}

/** Records a cross-project link the person confirmed. Idempotent. */
export function confirmBridge(project: ProjectFile, bridge: Bridge): ProjectFile {
  const known = project.bridges.some(
    (b) => b.concept === bridge.concept && b.project === bridge.project,
  );
  return known ? project : { ...project, bridges: [...project.bridges, bridge] };
}
