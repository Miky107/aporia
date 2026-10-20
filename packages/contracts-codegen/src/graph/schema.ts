import { z } from "zod";
import { ContractError } from "../schema/types.js";

const names = z.array(z.string().min(1)).min(1);

const NodeKindSchema = z.strictObject({
  layer: z.enum(["shared", "learner"]),
  alsoLayer: z.enum(["shared", "learner"]).optional(),
  privateAllowed: z.boolean().optional(),
  requires: z.array(z.string()).optional(),
  description: z.string().min(1),
});

const EdgeKindSchema = z.strictObject({
  layer: z.enum(["shared", "learner", "cross"]),
  from: names,
  to: names,
  acyclic: z.boolean().optional(),
  temporal: z.boolean().optional(),
  symmetric: z.boolean().optional(),
  attrs: z.array(z.string()).optional(),
  description: z.string().min(1),
});

const BOUND_KEYS = ["frontier", "due", "openMisconceptions", "recentEvidence", "prereqChain", "recentMoments"] as const;

export const GraphKindsSchema = z.strictObject({
  version: z.literal(1),
  layers: z.record(z.string(), z.string()),
  origins: z.record(z.string(), z.string()),
  nodes: z.record(z.string(), NodeKindSchema),
  edges: z.record(z.string(), EdgeKindSchema),
  masteryStates: names,
  evidenceKinds: names,
  evidenceOutcomes: names,
  verifiers: names,
  plannerBounds: z.strictObject(Object.fromEntries(BOUND_KEYS.map((key) => [key, z.number().int().positive()])) as Record<(typeof BOUND_KEYS)[number], z.ZodNumber>),
});

export type GraphKinds = z.infer<typeof GraphKindsSchema>;

/** Dangling references inside the vocabulary: edge endpoints and `requires` must name declared kinds. */
export function vocabularyProblems(kinds: GraphKinds): readonly string[] {
  const nodes = new Set(Object.keys(kinds.nodes));
  const edges = new Set(Object.keys(kinds.edges));
  const endpoints = Object.entries(kinds.edges).flatMap(([edge, def]) =>
    [...def.from, ...def.to].filter((n) => !nodes.has(n)).map((n) => `edge "${edge}" names unknown node kind "${n}"`),
  );
  const requires = Object.entries(kinds.nodes).flatMap(([node, def]) =>
    (def.requires ?? []).filter((e) => !edges.has(e)).map((e) => `node "${node}" requires unknown edge kind "${e}"`),
  );
  return [...endpoints, ...requires];
}

export function parseGraphKinds(raw: unknown): GraphKinds {
  const result = GraphKindsSchema.safeParse(raw);
  if (!result.success) {
    throw new ContractError(`graph/kinds.yaml: ${result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  }
  const problems = vocabularyProblems(result.data);
  if (problems.length > 0) throw new ContractError(`graph/kinds.yaml:\n- ${problems.join("\n- ")}`);
  return result.data;
}
