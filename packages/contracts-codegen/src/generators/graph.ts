import { exportConst, unionType } from "../emit/literal.js";
import { bindingProblems } from "../graph/bindings.js";
import { parseGraphKinds, type GraphKinds } from "../graph/schema.js";
import { ContractError } from "../schema/types.js";
import type { Generator } from "./types.js";

const TYPES = `export interface NodeKindDef {
  readonly layer: "shared" | "learner";
  readonly alsoLayer?: "shared" | "learner";
  readonly privateAllowed?: boolean;
  readonly requires?: readonly EdgeKind[];
  readonly description: string;
}

export interface EdgeKindDef {
  readonly layer: "shared" | "learner" | "cross";
  readonly from: readonly NodeKind[];
  readonly to: readonly NodeKind[];
  readonly acyclic?: boolean;
  readonly temporal?: boolean;
  readonly symmetric?: boolean;
  readonly attrs?: readonly string[];
  readonly description: string;
}
`;

const keys = (record: Readonly<Record<string, unknown>>): readonly string[] => Object.keys(record);

function unions(kinds: GraphKinds): string {
  return [
    `export type NodeKind = ${unionType(keys(kinds.nodes))};`,
    `export type EdgeKind = ${unionType(keys(kinds.edges))};`,
    `export type GraphLayer = ${unionType(keys(kinds.layers))};`,
    `export type Origin = ${unionType(keys(kinds.origins))};`,
    `export type MasteryState = ${unionType(kinds.masteryStates)};`,
    `export type EvidenceKind = ${unionType(kinds.evidenceKinds)};`,
    `export type EvidenceOutcome = ${unionType(kinds.evidenceOutcomes)};`,
    `export type PlannerBound = ${unionType(keys(kinds.plannerBounds))};`,
    `export type Verifier = ${unionType(kinds.verifiers)};`,
    "",
  ].join("\n");
}

function tables(kinds: GraphKinds): string {
  const list = (name: string, type: string, values: readonly string[]): string => exportConst(name, `readonly ${type}[]`, values);
  return [
    list("NODE_KIND_LIST", "NodeKind", keys(kinds.nodes)),
    list("EDGE_KIND_LIST", "EdgeKind", keys(kinds.edges)),
    list("ORIGINS", "Origin", keys(kinds.origins)),
    list("MASTERY_STATES", "MasteryState", kinds.masteryStates),
    list("EVIDENCE_KINDS", "EvidenceKind", kinds.evidenceKinds),
    list("EVIDENCE_OUTCOMES", "EvidenceOutcome", kinds.evidenceOutcomes),
    list("VERIFIERS", "Verifier", kinds.verifiers),
    "/** Node kinds: layer, whether private nodes are allowed and which edges they must carry. */",
    exportConst("NODE_KINDS", "Readonly<Record<NodeKind, NodeKindDef>>", kinds.nodes),
    "/** Edge kinds: layer, allowed endpoint kinds and structural flags (acyclic, temporal, symmetric). */",
    exportConst("EDGE_KINDS", "Readonly<Record<EdgeKind, EdgeKindDef>>", kinds.edges),
    "/** Upper bounds of every list in the planner excerpt (PlannerExcerpt). */",
    exportConst("PLANNER_BOUNDS", "Readonly<Record<PlannerBound, number>>", kinds.plannerBounds),
    exportConst("GRAPH_KINDS_VERSION", "number", kinds.version),
  ].join("\n");
}

export const graphGenerator: Generator = {
  file: "graph.ts",
  generate: (ctx) => {
    const kinds = parseGraphKinds(ctx.load("graph/kinds.yaml"));
    const problems = bindingProblems(ctx, kinds);
    if (problems.length > 0) throw new ContractError(`graph vocabulary drift:\n- ${problems.join("\n- ")}`);
    return [unions(kinds), TYPES, tables(kinds)].join("\n");
  },
};
