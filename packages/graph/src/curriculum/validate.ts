import { isCanonicalKey } from "../concepts/canonical-key.js";
import type { CompilePolicy, CurriculumDraft, CurriculumIssue } from "./types.js";

// Hard checks on the draft's shape. Anything repairable is left to normalize.ts and dag.ts.
export function hardIssues(draft: CurriculumDraft, policy: CompilePolicy): CurriculumIssue[] {
  const issues: CurriculumIssue[] = [];
  if (draft.concepts.length === 0) issues.push({ code: "no_concepts", subject: "draft" });
  if (draft.concepts.length > policy.maxConcepts)
    issues.push({ code: "too_many_concepts", subject: String(draft.concepts.length) });
  const seen = new Set<string>();
  for (const concept of draft.concepts) {
    if (!isCanonicalKey(concept.key)) issues.push({ code: "invalid_key", subject: concept.key });
    if (seen.has(concept.key)) issues.push({ code: "duplicate_key", subject: concept.key });
    seen.add(concept.key);
  }
  return issues;
}
