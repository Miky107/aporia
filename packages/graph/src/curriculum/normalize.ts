import type { CompilePolicy, CurriculumConcept, PrerequisiteEdge, RepairNote } from "./types.js";

// Keeps only outline sections that exist; the rest are recorded as repairs (grounding, SPEC-07).
export function groundConcept(
  concept: CurriculumConcept,
  sectionIds: ReadonlySet<string>,
): { readonly concept: CurriculumConcept; readonly repairs: RepairNote[] } {
  const known = [...new Set(concept.sectionIds)].filter((id) => sectionIds.has(id));
  const repairs: RepairNote[] = concept.sectionIds
    .filter((id, i, all) => !sectionIds.has(id) && all.indexOf(id) === i)
    .map((id) => ({ code: "unknown_section", subject: `${concept.key}:${id}` }));
  return { concept: { ...concept, sectionIds: known }, repairs };
}

function edgeId(edge: PrerequisiteEdge): string {
  return `${edge.from}->${edge.to}`;
}

// Drops edges that cannot be used (unknown endpoints, self loops, weak confidence) and keeps one edge per pair.
function usable(
  edge: PrerequisiteEdge,
  keys: ReadonlySet<string>,
  policy: CompilePolicy,
): RepairNote | null {
  if (!keys.has(edge.from) || !keys.has(edge.to))
    return { code: "unknown_endpoint", subject: edgeId(edge) };
  if (edge.from === edge.to) return { code: "self_edge", subject: edgeId(edge) };
  if (!(edge.confidence >= policy.minEdgeConfidence))
    return { code: "low_confidence_edge", subject: edgeId(edge) };
  return null;
}

export function normalizeEdges(
  edges: readonly PrerequisiteEdge[],
  keys: ReadonlySet<string>,
  policy: CompilePolicy,
): { readonly edges: PrerequisiteEdge[]; readonly repairs: RepairNote[] } {
  const repairs: RepairNote[] = [];
  const best = new Map<string, PrerequisiteEdge>();
  for (const edge of edges) {
    const reason = usable(edge, keys, policy);
    if (reason !== null) {
      repairs.push(reason);
      continue;
    }
    const id = edgeId(edge);
    const known = best.get(id);
    if (known === undefined) best.set(id, edge);
    else {
      repairs.push({ code: "duplicate_edge", subject: id });
      if (edge.confidence > known.confidence) best.set(id, edge);
    }
  }
  const ranked = [...best.values()].sort(
    (a, b) => b.confidence - a.confidence || (edgeId(a) < edgeId(b) ? -1 : 1),
  );
  for (const edge of ranked.slice(policy.maxPrerequisites))
    repairs.push({ code: "edge_limit", subject: edgeId(edge) });
  return { edges: ranked.slice(0, policy.maxPrerequisites), repairs };
}
