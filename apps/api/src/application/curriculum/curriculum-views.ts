import {
  CurriculumVersionSchema,
  type CoverageRow,
  type CurriculumVersion,
  type Job as JobView,
} from "@aporia/core/generated";
import type { CoverageMark, CoverageRow as GraphCoverageRow } from "@aporia/graph";
import type { Job } from "../../ports/jobs.js";
import type { StoredCurriculumVersion } from "../../ports/curriculum.js";

/** The contract view of a stored version. A row whose JSON no longer matches the schema throws (an internal error, not a silent cast). */
export function curriculumView(stored: StoredCurriculumVersion): CurriculumVersion {
  return {
    version: stored.version,
    inputHash: stored.inputHash,
    createdAt: stored.createdAt.toISOString(),
    compiled: CurriculumVersionSchema.shape.compiled.parse(stored.compiled),
  };
}

/** The public job view: no owner, payload or lease. */
export function jobView(job: Job): JobView {
  return {
    id: job.id,
    kind: job.kind,
    status: job.status,
    attempt: job.attempt,
    progress: job.progress,
    resultRef: job.resultRef,
  };
}

export function coverageView(row: GraphCoverageRow): CoverageRow {
  return {
    conceptKey: row.conceptKey,
    current: row.current,
    lastAt: row.lastAt.toISOString(),
    marks: marksView(row.marks),
  };
}

function marksView(marks: Readonly<Partial<Record<CoverageMark, Date>>>): CoverageRow["marks"] {
  const out: Partial<Record<CoverageMark, string>> = {};
  for (const [mark, at] of Object.entries(marks) as [CoverageMark, Date | undefined][]) {
    if (at !== undefined) out[mark] = at.toISOString();
  }
  return out;
}
