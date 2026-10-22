import type { SceneSpec } from "@aporia/core";
import { isFrameType } from "../frame/index.js";
import type { RendererMap } from "../primitives/types.js";
import type { SpecExtensions } from "../spec-extensions.js";
import { isGated } from "../reveal.js";
import { hasRevealItems, paramsIn, wordsIn } from "./deps.js";

/** Id of the pseudo node that paints annotations on top of the figure. */
export const ANNOTATIONS_ID = "@annotations";

/** Primitives that draw from their own props and `model.data`; they do not read the sampled model. */
const STRUCTURAL: ReadonlySet<string> = new Set([
  "axes",
  "number-line",
  "text-frame",
  "timeline",
  "annotated-text",
  "argument-map",
]);

export interface GraphNode {
  readonly id: string;
  readonly index: number;
  readonly type: string;
  readonly phase: number;
  readonly paramDeps: ReadonlySet<string>;
  /** Indices of the nodes whose derived values or frame this one may read. */
  readonly primDeps: readonly number[];
  /** Reads the model samples, the simulation trajectory or `model.derived`. */
  readonly usesModel: boolean;
  /** Has `revealAfter` or `reveal: true` items: its output depends on the stages already passed. */
  readonly gated: boolean;
}

/** Reactive model graph: params -> model (samples, simulation, derived) -> primitives -> annotations. */
export interface Graph {
  /** Scene order; the annotations pseudo node is last. */
  readonly nodes: readonly GraphNode[];
  readonly byId: ReadonlyMap<string, number>;
  /** Param name -> nodes that mention it directly (props or bindings). */
  readonly paramIndex: ReadonlyMap<string, readonly number[]>;
  /** Node -> nodes that read it. */
  readonly dependents: readonly (readonly number[])[];
  /** Params the model, its derived expressions or the simulation read. */
  readonly modelParams: ReadonlySet<string>;
  readonly modelNodes: readonly number[];
  readonly gatedNodes: readonly number[];
  /** Painting order: (phase, scene index). */
  readonly order: readonly number[];
  /** Position of each node in `order`. */
  readonly rank: Int32Array;
}

type Binding = NonNullable<SceneSpec["bindings"]>[number];

interface Raw {
  readonly id: string;
  readonly type: string;
  readonly body: unknown;
  readonly extraParams: readonly string[];
}

const withoutIdentity = (primitive: Record<string, unknown>): unknown =>
  Object.fromEntries(Object.entries(primitive).filter(([key]) => key !== "id" && key !== "type"));

function bindingParams(bindings: readonly Binding[]): ReadonlyMap<string, string[]> {
  const byId = new Map<string, string[]>();
  for (const { param, to } of bindings) {
    for (const target of to) {
      const id = target.split(".")[0] ?? "";
      byId.set(id, [...(byId.get(id) ?? []), param]);
    }
  }
  return byId;
}

function rawNodes(spec: SceneSpec): Raw[] {
  const bound = bindingParams(spec.bindings ?? []);
  const primitives = spec.primitives.map((p) => {
    const record = p as Record<string, unknown>;
    return {
      id: p.id,
      type: p.type,
      body: withoutIdentity(record),
      extraParams: bound.get(p.id) ?? [],
    };
  });
  return [
    ...primitives,
    { id: ANNOTATIONS_ID, type: ANNOTATIONS_ID, body: spec.annotations ?? [], extraParams: [] },
  ];
}

function modelParamsOf(spec: SceneSpec, ext: SpecExtensions): ReadonlySet<string> {
  return new Set([
    ...paramsIn(spec.model),
    ...paramsIn(ext.derived),
    ...paramsIn(ext.simulation ?? {}),
  ]);
}

/** Order: phase, then scene index; annotations come after everything. */
function paintOrder(nodes: readonly GraphNode[]): number[] {
  return nodes
    .map((n) => n.index)
    .sort((a, b) => (nodes[a]?.phase ?? 0) - (nodes[b]?.phase ?? 0) || a - b);
}

const isNamed = (ctx: BuildCtx, word: string, self: number): boolean =>
  ctx.ids.has(word) && ctx.ids.get(word) !== self;

function readsModel(raw: Raw, words: ReadonlySet<string>, ctx: BuildCtx): boolean {
  if (ctx.modelParams.size === 0) return false;
  if (raw.id === ANNOTATIONS_ID || !STRUCTURAL.has(raw.type) || words.has("sim")) return true;
  return [...words].some((w) => ctx.derivedNames.has(w));
}

function buildNode(raw: Raw, index: number, ctx: BuildCtx): GraphNode {
  const words = wordsIn(raw.body);
  const isAnnotations = raw.id === ANNOTATIONS_ID;
  const frames = isFrameType(raw.type) ? [] : ctx.frames;
  const named = [...words].filter((w) => isNamed(ctx, w, index)).map((w) => ctx.ids.get(w) ?? 0);
  return {
    id: raw.id,
    index,
    type: raw.type,
    phase: isAnnotations ? Number.MAX_SAFE_INTEGER : (ctx.renderers[raw.type]?.phase ?? 0),
    paramDeps: new Set([
      ...paramsIn(raw.body),
      ...raw.extraParams,
      ...(words.has("sim") ? ["t"] : []),
    ]),
    primDeps: [...new Set([...named, ...frames])],
    usesModel: readsModel(raw, words, ctx),
    gated: !isAnnotations && (isGated(ctx.gates.get(raw.id)) || hasRevealItems(raw.body)),
  };
}

interface BuildCtx {
  readonly ids: ReadonlyMap<string, number>;
  /** Indices of the frame primitives (axes, number-line): every other node may read their frame. */
  readonly frames: readonly number[];
  readonly derivedNames: ReadonlySet<string>;
  readonly modelParams: ReadonlySet<string>;
  readonly renderers: RendererMap;
  readonly gates: ReadonlyMap<string, unknown>;
}

function paramIndexOf(nodes: readonly GraphNode[]): Map<string, number[]> {
  const map = new Map<string, number[]>();
  for (const node of nodes) {
    for (const param of node.paramDeps) {
      const list = map.get(param) ?? [];
      list.push(node.index);
      map.set(param, list);
    }
  }
  return map;
}

/** Reverse edges. O(edges). */
function dependentsOf(nodes: readonly GraphNode[]): number[][] {
  const out = nodes.map((): number[] => []);
  for (const node of nodes) for (const dep of node.primDeps) out[dep]?.push(node.index);
  return out;
}

/**
 * Compiles the dependency graph of a validated spec. O(total size of props + bindings + extension expressions).
 * Dependencies are over-approximated (a word equal to a primitive id counts); that only costs extra recomputation.
 */
export function compileGraph(spec: SceneSpec, ext: SpecExtensions, renderers: RendererMap): Graph {
  const raws = rawNodes(spec);
  const ids = new Map(raws.map((r, i) => [r.id, i] as const));
  const ctx: BuildCtx = {
    ids,
    frames: raws.flatMap((r, i) => (isFrameType(r.type) ? [i] : [])),
    derivedNames: new Set(Object.keys(ext.derived)),
    modelParams: modelParamsOf(spec, ext),
    renderers,
    gates: new Map(
      spec.primitives.map((p) => [p.id, (p as Record<string, unknown>)["revealAfter"]] as const),
    ),
  };
  const nodes = raws.map((raw, i) => buildNode(raw, i, ctx));
  const order = paintOrder(nodes);
  const rank = new Int32Array(nodes.length);
  order.forEach((index, position) => {
    rank[index] = position;
  });
  return {
    nodes,
    byId: ids,
    paramIndex: paramIndexOf(nodes),
    dependents: dependentsOf(nodes),
    modelParams: ctx.modelParams,
    modelNodes: nodes.filter((n) => n.usesModel).map((n) => n.index),
    gatedNodes: nodes.filter((n) => n.gated).map((n) => n.index),
    order,
    rank,
  };
}
