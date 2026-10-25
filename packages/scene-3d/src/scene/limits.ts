import type { Space3dProps } from "@aporia/core/generated";
import type { Scope } from "../api.js";
import { estimateVertices } from "../geometry/tessellation.js";
import { flatten, resolveSpec, walkObjects } from "./resolve.js";
import type { OwnNode, ResolvedNode } from "./types.js";

export const SPACE3D_LIMITS = { objects: 400, vertices: 50_000 } as const;

export type LimitKind = keyof typeof SPACE3D_LIMITS;

/** Where a frame went over budget: `path` names the object where it ran out, `paths` the heaviest contributors. */
export interface LimitReport {
  readonly kind: LimitKind;
  readonly path: string;
  readonly actual: number;
  readonly limit: number;
  readonly paths: readonly string[];
}

export class Space3dLimitError extends Error {
  override readonly name = "Space3dLimitError";
  constructor(readonly report: LimitReport) {
    super(
      `${report.path}: ${report.kind} ${String(report.actual)} exceed the limit of ${String(report.limit)} (largest: ${report.paths.join(", ")})`,
    );
  }
}

export interface VertexCount {
  readonly path: string;
  readonly vertices: number;
}

/** O(objects) Throws when the frame has more than 400 objects (groups and their children count). */
export function checkObjectCount(props: Space3dProps): void {
  const all = walkObjects(props);
  const over = all[SPACE3D_LIMITS.objects];
  if (over) {
    throw new Space3dLimitError({
      kind: "objects",
      path: over.path,
      actual: all.length,
      limit: SPACE3D_LIMITS.objects,
      paths: [over.path],
    });
  }
}

/** O(1) Generated vertices of one object (its children excluded). */
export const vertexCount = (node: OwnNode): VertexCount => ({
  path: node.path,
  vertices: estimateVertices(node.shape, node.geometry),
});

/** Throws when the total exceeds the budget. `contributors` is only called on failure, so the success path stays O(1). */
export function assertVertexBudget(
  total: number,
  contributors: () => readonly VertexCount[],
): void {
  if (total <= SPACE3D_LIMITS.vertices) return;
  const heaviest = [...contributors()].sort((a, b) => b.vertices - a.vertices).slice(0, 3);
  throw new Space3dLimitError({
    kind: "vertices",
    path: heaviest[0]?.path ?? "objects",
    actual: total,
    limit: SPACE3D_LIMITS.vertices,
    paths: heaviest.map(({ path, vertices }) => `${path} (${String(vertices)})`),
  });
}

/** Full check for servers and widgets: object count, then the vertex budget under this scope. Returns the vertex total. */
export function checkSpace3dLimits(props: Space3dProps, scope: Scope): number {
  const counts = flatten(boundedResolution(props, scope)).map(vertexCount);
  const total = counts.reduce((sum, c) => sum + c.vertices, 0);
  assertVertexBudget(total, () => counts);
  return total;
}
/** Stop before sampling later objects once the cumulative geometry exceeds its budget. */
export function boundedResolution(props: Space3dProps, scope: Scope): ResolvedNode[] {
  checkObjectCount(props);
  const counts: VertexCount[] = [];
  let total = 0;
  return resolveSpec(props, scope, (node) => {
    const count = vertexCount(node);
    counts.push(count);
    total += count.vertices;
    assertVertexBudget(total, () => counts);
  });
}
