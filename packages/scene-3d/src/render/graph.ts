import type { Space3dProps } from "@aporia/core/generated";
import { Group, type Object3D } from "three";
import type { Scope } from "../api.js";
import {
  affectedPaths,
  buildDependencyIndex,
  changedNames,
  type DependencyIndex,
} from "../expr/deps.js";
import type { EvalCtx } from "../expr/evaluate.js";
import { buildContent } from "../geometry/build.js";
import type { Space3dTheme } from "../materials/resolve.js";
import { hasWork, planUpdate, type UpdatePlan } from "../scene/diff.js";
import { boundedResolution, assertVertexBudget, vertexCount } from "../scene/limits.js";
import { resolveOwn, walkObjects } from "../scene/resolve.js";
import type { Space3dObject } from "../scene/spec.js";
import { localMatrix } from "../scene/transform.js";
import type { OwnNode, ResolvedNode } from "../scene/types.js";
import { createKit, type MaterialKit } from "./materials.js";
import { retainGeometry } from "./retain-geometry.js";
import { disposeObject } from "./dispose.js";

/** One object of the scene: its wrapper (placement and visibility) and the content and materials it owns. */
export interface Entry {
  readonly path: string;
  /** Carries `userData.space3dId` and `userData.space3dPick` so picking can find the object. */
  readonly wrapper: Group;
  /** The latest resolution. Children are separate entries, so this holds only the object itself. */
  node: OwnNode;
  content: Object3D;
  kit: MaterialKit;
}

export interface SceneGraph {
  readonly root: Group;
  /** Every object, children included, depth first. */
  readonly entries: readonly Entry[];
  /** First entry per id; a duplicate id does not replace it. */
  readonly byId: ReadonlyMap<string, Entry>;
  readonly byPath: ReadonlyMap<string, Entry>;
  readonly objects: ReadonlyMap<string, Space3dObject>;
  readonly deps: DependencyIndex;
  readonly pickable: boolean;
  theme: Space3dTheme;
  scope: Scope;
  revision: number;
}

interface Prepared {
  readonly entry: Entry;
  readonly next: OwnNode;
  readonly plan: UpdatePlan;
}

/** O(generated vertices) Content and the kit that owns its materials, for one resolution. */
function contentOf(node: OwnNode, theme: Space3dTheme): { kit: MaterialKit; content: Object3D } {
  const kit = createKit(node.look.material, theme, node.look.opacity);
  try {
    return { kit, content: buildContent(node.shape, node.geometry, kit) };
  } catch (error) {
    kit.dispose();
    throw error;
  }
}

/** O(generated vertices) One object's wrapper, placed and tagged for picking, with its content inside. */
function buildEntry(node: OwnNode, theme: Space3dTheme): Entry {
  const { kit, content } = contentOf(node, theme);
  const wrapper = new Group();
  wrapper.matrixAutoUpdate = false;
  wrapper.matrix.copy(localMatrix(node.transform));
  wrapper.matrixWorldNeedsUpdate = true;
  wrapper.visible = node.look.visible;
  wrapper.userData["space3dId"] = node.id;
  wrapper.userData["space3dPick"] = node.pick;
  wrapper.add(content);
  return { path: node.path, wrapper, node, content, kit };
}

/** O(subtree) Builds an object and its children into `out`, depth first; returns the object's wrapper. */
function buildTree(node: ResolvedNode, theme: Space3dTheme, out: Entry[]): Group {
  const entry = buildEntry(node, theme);
  out.push(entry);
  node.children.forEach((child) => {
    entry.wrapper.add(buildTree(child, theme, out));
  });
  return entry.wrapper;
}

/** First entry per id, so a duplicate id never shadows an earlier object. */
function firstById(entries: readonly Entry[]): ReadonlyMap<string, Entry> {
  const byId = new Map<string, Entry>();
  entries.forEach((entry) => {
    if (!byId.has(entry.node.id)) byId.set(entry.node.id, entry);
  });
  return byId;
}

/**
 * O(objects + vertices) Checks the frame's limits, then builds the whole scene under one scope. Throws
 * `Space3dLimitError` before anything is built when the frame is over budget.
 */
export function createGraph(props: Space3dProps, scope: Scope, theme: Space3dTheme): SceneGraph {
  const resolved = boundedResolution(props, scope);
  const entries: Entry[] = [];
  const root = new Group();
  resolved.forEach((node) => {
    root.add(buildTree(node, theme, entries));
  });
  const pathed = walkObjects(props);
  return {
    root,
    entries,
    byId: firstById(entries),
    byPath: new Map(entries.map((e): [string, Entry] => [e.path, e])),
    objects: new Map(pathed.map((p): [string, Space3dObject] => [p.path, p.object])),
    deps: buildDependencyIndex(pathed),
    pickable: props.pick === true,
    theme,
    scope,
    revision: 0,
  };
}

/** O(1) Re-resolves one object; undefined when it is unknown or nothing about it changed. */
function prepare(graph: SceneGraph, path: string, ctx: EvalCtx): Prepared | undefined {
  const object = graph.objects.get(path);
  const entry = graph.byPath.get(path);
  if (object === undefined || entry === undefined) return undefined;
  const next = resolveOwn(object, ctx, path, entry.node.pick);
  const plan = planUpdate(entry.node, next);
  return hasWork(plan) ? { entry, next, plan } : undefined;
}

/** O(generated vertices) Retains compatible meshes and buffers; replaces incompatible topology. */
function swapContent(entry: Entry, node: OwnNode, theme: Space3dTheme): void {
  const fresh = contentOf(node, theme);
  if (node.shape !== "label" && retainGeometry(entry.content, fresh.content)) {
    disposeObject(fresh.content);
    fresh.kit.dispose();
    entry.kit.restyle(theme, node.look.opacity);
    return;
  }
  entry.wrapper.remove(entry.content);
  disposeObject(entry.content);
  entry.kit.dispose();
  entry.wrapper.add(fresh.content);
  entry.content = fresh.content;
  entry.kit = fresh.kit;
}

/**
 * O(1) plus any rebuilt content. Moves, shows or hides the wrapper; rebuilds the content only when the geometry
 * or the material or opacity changed, since those are baked into the mesh and its kit.
 */
function commit(graph: SceneGraph, { entry, next, plan }: Prepared): void {
  const restyled = entry.node.look.material !== next.look.material;
  if (plan.transform) {
    entry.wrapper.matrix.copy(localMatrix(next.transform));
    entry.wrapper.matrixWorldNeedsUpdate = true;
  }
  entry.wrapper.visible = next.look.visible;
  if (plan.geometry || restyled) {
    swapContent(entry, next, graph.theme);
    graph.revision += 1;
  } else if (entry.node.look.opacity !== next.look.opacity)
    entry.kit.restyle(graph.theme, next.look.opacity);
  entry.node = next;
}

/**
 * O(affected objects) Re-evaluates only the objects whose expressions read a changed name, then commits.
 * Sampling fields are literal integers in the schema, so the scope never moves the vertex budget checked at build.
 */
export function updateGraph(graph: SceneGraph, scope: Scope): void {
  const ctx: EvalCtx = { scope };
  const prepared = affectedPaths(graph.deps, changedNames(graph.scope, scope))
    .map((path) => prepare(graph, path, ctx))
    .filter((p): p is Prepared => p !== undefined);
  if (prepared.some((p) => p.plan.geometry)) {
    const changes = new Map(prepared.map((p) => [p.entry.path, p.next]));
    const counts = graph.entries.map((e) => vertexCount(changes.get(e.path) ?? e.node));
    assertVertexBudget(
      counts.reduce((sum, c) => sum + c.vertices, 0),
      () => counts,
    );
  }
  prepared.forEach((p) => {
    commit(graph, p);
  });
  graph.scope = scope;
}

/** Frees every entry's geometry, materials and textures, and empties the root. */
export function disposeGraph(graph: SceneGraph): void {
  graph.entries.forEach((entry) => {
    disposeObject(entry.content);
    entry.kit.dispose();
  });
  graph.root.clear();
}

/** Theme changes reuse geometry, buffers and material identities. */
export function rethemeGraph(graph: SceneGraph, theme: Space3dTheme): void {
  graph.theme = theme;
  for (const entry of graph.entries) entry.kit.restyle(theme, entry.node.look.opacity);
}
