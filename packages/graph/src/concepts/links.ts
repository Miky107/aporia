// Cross-thread concept links (ADR-036 decisions 2 and 4): a link starts as `suggested` and only the person decides.
export const LINK_RELATIONS = [
  "same_concept",
  "prerequisite",
  "analogy",
  "contrasts_with",
] as const;
export type LinkRelation = (typeof LINK_RELATIONS)[number];

export const LINK_STATUSES = ["suggested", "confirmed", "rejected"] as const;
export type LinkStatus = (typeof LINK_STATUSES)[number];
export type LinkDecision = Exclude<LinkStatus, "suggested">;

// Who asked for the decision. Only the person may confirm; the system may only reject or leave a suggestion open.
export type DecisionActor = "person" | "system";

export interface LinkDraft {
  readonly relation: LinkRelation;
  readonly nodeA: string;
  readonly nodeB: string;
  readonly mapping: string | null;
}

export type LinkViolation = "self_link" | "analogy_needs_mapping";

// Symmetric relations keep the smaller id in `nodeA` so each pair has exactly one row (ADR-036 decision 2).
const SYMMETRIC: ReadonlySet<LinkRelation> = new Set<LinkRelation>([
  "same_concept",
  "contrasts_with",
]);

export function isSymmetric(relation: LinkRelation): boolean {
  return SYMMETRIC.has(relation);
}

export function orderedPair(
  relation: LinkRelation,
  a: string,
  b: string,
): { readonly nodeA: string; readonly nodeB: string } {
  if (isSymmetric(relation) && b < a) return { nodeA: b, nodeB: a };
  return { nodeA: a, nodeB: b };
}

export function pairKey(draft: Pick<LinkDraft, "relation" | "nodeA" | "nodeB">): string {
  return `${draft.relation}|${draft.nodeA}|${draft.nodeB}`;
}

// Structural rules only: the semantic judgement of a link belongs to the person, not to this function.
export function linkViolations(draft: LinkDraft): LinkViolation[] {
  const violations: LinkViolation[] = [];
  if (draft.nodeA === draft.nodeB) violations.push("self_link");
  if (
    draft.relation === "analogy" &&
    (draft.mapping === null || draft.mapping.trim().length === 0)
  ) {
    violations.push("analogy_needs_mapping");
  }
  return violations;
}

export class LinkDecisionError extends Error {
  constructor(
    readonly from: LinkStatus,
    readonly to: LinkDecision,
    readonly reason: "not_suggested" | "not_by_person",
  ) {
    super(`link cannot move from ${from} to ${to} (${reason})`);
    this.name = "LinkDecisionError";
  }
}

// Pure transition: suggested -> confirmed | rejected. Anything else is an error, so a replayed decision cannot flip a link.
export function decideLink(
  current: LinkStatus,
  decision: LinkDecision,
  actor: DecisionActor,
): LinkDecision {
  if (current !== "suggested") throw new LinkDecisionError(current, decision, "not_suggested");
  if (decision === "confirmed" && actor !== "person")
    throw new LinkDecisionError(current, decision, "not_by_person");
  return decision;
}

// Only confirmed links reach the tutor (ADR-036 decision 5).
export function isVisibleToTutor(status: LinkStatus): boolean {
  return status === "confirmed";
}
