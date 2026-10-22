// Project graph nodes: appended, linked and superseded, never rewritten.
import { allocate } from "./project.js";
import type { Edge, ProjectFile, StoredNode } from "./types.js";

export type NodeInput = Omit<StoredNode, "id" | "createdAt" | "supersededBy">;

export class GraphError extends Error {}

/** Appends a node and returns its id. */
export function addNode(
  project: ProjectFile,
  input: NodeInput,
  now: string,
): { project: ProjectFile; node: StoredNode } {
  const { project: next, id } = allocate(project, "n");
  const node: StoredNode = { ...input, id, createdAt: now };
  return { project: { ...next, nodes: [...next.nodes, node] }, node };
}

const nodeExists = (project: ProjectFile, id: string): boolean =>
  project.nodes.some((n) => n.id === id);

/** Marks `oldId` as replaced by `newId`. The old node stays, so the history reads in order. */
export function supersede(project: ProjectFile, oldId: string, newId: string): ProjectFile {
  if (!nodeExists(project, oldId))
    throw new GraphError(`node ${oldId} does not exist; use an id from aporia_project`);
  return {
    ...project,
    nodes: project.nodes.map((n) => (n.id === oldId ? { ...n, supersededBy: newId } : n)),
  };
}

/** Links `from` to each target; unknown targets fail with the ids that exist. */
export function link(project: ProjectFile, from: string, targets: readonly string[]): ProjectFile {
  const missing = targets.filter((t) => !nodeExists(project, t));
  if (missing.length > 0)
    throw new GraphError(`links to nodes that do not exist: ${missing.join(", ")}`);
  const edges: Edge[] = targets.map((to) => ({ from, to }));
  return { ...project, edges: [...project.edges, ...edges] };
}

/** Nodes still in force (not superseded). */
export const liveNodes = (project: ProjectFile): StoredNode[] =>
  project.nodes.filter((n) => n.supersededBy === undefined);
