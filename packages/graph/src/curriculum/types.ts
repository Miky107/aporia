// Curriculum compiler types (SPEC-07, SPEC-15 Phase II). The draft is untrusted model output until compileCurriculum accepts it.
export interface OutlineSection {
  readonly id: string;
  readonly title: string;
  readonly order: number;
}

export interface CurriculumConcept {
  readonly key: string;
  readonly title: string;
  readonly summary: string;
  // Outline sections that ground the concept. Each concept needs at least one valid section.
  readonly sectionIds: readonly string[];
}

// `from` requires `to`: `to` must be learned first.
export interface PrerequisiteEdge {
  readonly from: string;
  readonly to: string;
  readonly confidence: number;
}

export interface RepresentationChoice {
  readonly conceptKey: string;
  readonly templateId: string;
  readonly params: Readonly<Record<string, unknown>>;
}

export interface CurriculumDraft {
  readonly concepts: readonly CurriculumConcept[];
  readonly prerequisites: readonly PrerequisiteEdge[];
  readonly representations: readonly RepresentationChoice[];
}

export interface CompilePolicy {
  readonly maxConcepts: number;
  readonly maxPrerequisites: number;
  readonly minEdgeConfidence: number;
}

// Hard failures: the draft cannot become a curriculum.
export type IssueCode =
  "no_concepts" | "too_many_concepts" | "invalid_key" | "duplicate_key" | "ungrounded_concept";

export interface CurriculumIssue {
  readonly code: IssueCode;
  readonly subject: string;
}

// Soft repairs: the draft is accepted with the item removed, and the removal is recorded.
export type RepairCode =
  | "unknown_section"
  | "unknown_endpoint"
  | "self_edge"
  | "duplicate_edge"
  | "low_confidence_edge"
  | "edge_limit"
  | "cycle_edge"
  | "unknown_representation_concept"
  | "template_rejected";

export interface RepairNote {
  readonly code: RepairCode;
  readonly subject: string;
}

export interface CompiledCurriculum {
  readonly concepts: readonly CurriculumConcept[];
  readonly prerequisites: readonly PrerequisiteEdge[];
  // Concept keys in learning order: prerequisites first, then outline order, then key.
  readonly path: readonly string[];
  readonly representations: readonly RepresentationChoice[];
  readonly repairs: readonly RepairNote[];
}

export type CompileResult =
  | { readonly ok: true; readonly curriculum: CompiledCurriculum }
  | { readonly ok: false; readonly issues: readonly CurriculumIssue[] };
