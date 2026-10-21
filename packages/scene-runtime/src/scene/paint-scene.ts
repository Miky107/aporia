import { bindingTargets, bindOne } from "../bindings/index.js";
import { createContext } from "../context.js";
import { dirtyNodes } from "../graph/index.js";
import { createEvaluator, derivedOrder, type Params } from "../model/index.js";
import { paintNode, type Piece } from "../paint.js";
import type { RenderCtx } from "../primitives/types.js";
import { asString, type Props } from "../props/read.js";
import { paintAnnotations } from "./annotate.js";
import { assemble } from "./assemble.js";
import type { Compiled } from "./compiled.js";
import { buildFrames } from "./frames.js";
import { numbersOf, type Snapshot } from "./snapshot.js";

/** The inputs of one paint. */
export interface Inputs {
  readonly params: Params;
  readonly revealed: ReadonlySet<string>;
}

const changedParams = (prev: Params, next: Params): string[] =>
  [...new Set([...Object.keys(prev), ...Object.keys(next)])].filter(
    (name) => prev[name] !== next[name],
  );

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every((x) => b.has(x));

/** Nodes to repaint, in painting order: everything on the first paint, the dirty closure afterwards. */
function dirtyOf(
  c: Compiled,
  prev: Snapshot | undefined,
  next: Inputs,
): { dirty: number[]; names: string[] } {
  if (!prev) return { dirty: [...c.graph.order], names: [] };
  const names = changedParams(prev.params, next.params);
  const revealed = !sameSet(prev.revealed, next.revealed);
  return { dirty: dirtyNodes(c.graph, { params: names, revealed }), names };
}

const modelTouched = (c: Compiled, names: readonly string[]): boolean =>
  names.some((n) => c.graph.modelParams.has(n));

/** Params the simulation depends on, so unrelated slider moves hit the trajectory cache. */
const modelSlice = (c: Compiled, params: Params): Params =>
  Object.fromEntries(Object.entries(params).filter(([name]) => c.graph.modelParams.has(name)));

function propsOf(
  c: Compiled,
  prev: Snapshot | undefined,
  dirty: ReadonlySet<number>,
  params: Params,
): Props[] {
  const targets = bindingTargets(c.spec.bindings ?? [], params);
  return c.spec.primitives.map((primitive, index) => {
    const kept = prev?.props[index];
    return kept && !dirty.has(index) ? kept : bindOne(primitive, targets, params);
  });
}

/** What an update may reuse from the previous paint. */
interface Reuse {
  readonly prev: Snapshot | undefined;
  /** The model (samples, simulation, derived) did not change. */
  readonly clean: boolean;
}

function contextOf(c: Compiled, props: Props[], inputs: Inputs, { prev, clean }: Reuse): RenderCtx {
  const { settings, spec, ext } = c;
  const trajectory = ext.simulation
    ? clean && prev?.trajectory
      ? prev.trajectory
      : c.simulations.get(ext.simulation, modelSlice(c, inputs.params))
    : undefined;
  return createContext({
    model: spec.model,
    props,
    params: inputs.params,
    width: settings.width,
    height: settings.height,
    reducedMotion: settings.reducedMotion,
    lang: settings.lang,
    ext,
    revealed: inputs.revealed,
    ...(trajectory ? { sim: trajectory } : {}),
    ...(clean && prev ? { derivedVars: prev.modelDerived } : {}),
  });
}

/** Pieces of clean primitives are reused as they are; their derived values are republished for the dirty ones. */
function seed(
  ctx: RenderCtx,
  props: readonly Props[],
  reused: readonly (Piece | undefined)[],
): void {
  reused.forEach((piece, index) => {
    if (piece?.derived) ctx.derived.set(asString(props[index]?.["id"], ""), piece.derived);
  });
}

const MODEL_ALIASES: ReadonlySet<string> = new Set(["f", "model"]);

/**
 * O(derived) The params with every `model.derived` value under them as a param too, so `$name` reads a derived value
 * the way it reads a param (composers write both alike), a later derived value included. Declared params keep their
 * own value; a derived value that cannot be evaluated is left out and whatever reads it fails as before.
 */
function withDerivedParams(c: Compiled, params: Params): Params {
  const exprs = c.ext.derived;
  if (Object.keys(exprs).every((n) => Object.hasOwn(c.ext.params, n))) return params;
  let order: string[];
  try {
    order = derivedOrder(exprs);
  } catch {
    return params;
  }
  return order.reduce<Params>((acc, name) => {
    if (Object.hasOwn(c.ext.params, name)) return acc;
    try {
      const value = createEvaluator(c.spec.model, MODEL_ALIASES, acc)(exprs[name] ?? "", {});
      return Number.isFinite(value) ? { ...acc, [name]: value } : acc;
    } catch {
      return acc;
    }
  }, params);
}

/**
 * Paints the scene: only the dirty primitives are derived, rendered and described again; every clean one keeps the
 * piece (and so the node references) of the previous paint. Cost: O(dirty subgraph + its samples + nodes assembled).
 * The first paint (no `prev`) is a full render.
 */
export function paintScene(c: Compiled, prev: Snapshot | undefined, given: Inputs): Snapshot {
  const inputs: Inputs = { ...given, params: withDerivedParams(c, given.params) };
  const { dirty, names } = dirtyOf(c, prev, inputs);
  if (prev && dirty.length === 0) return { ...prev, ...inputs };
  const dirtySet = new Set(dirty);
  const props = propsOf(c, prev, dirtySet, inputs.params);
  const ctx = contextOf(c, props, inputs, {
    prev,
    clean: prev !== undefined && !modelTouched(c, names),
  });
  const reused = props.map((_, index) => (dirtySet.has(index) ? undefined : prev?.pieces[index]));
  seed(ctx, props, reused);
  const frames = buildFrames(c.ext.layout, props, c.settings.width, c.settings.height);
  const pieces: Piece[] = [];
  const painted = new Map<number, Piece>();
  for (const index of dirty) {
    const primitive = props[index];
    if (primitive)
      painted.set(index, paintNode(primitive, frames.ctxFor(ctx, index), c.settings.renderers));
  }
  props.forEach((_, index) => {
    const piece = painted.get(index) ?? reused[index];
    if (piece) pieces.push(piece);
  });
  const annotationsIndex = props.length;
  const annotations =
    prev && !dirtySet.has(annotationsIndex)
      ? prev.annotations
      : paintAnnotations(c.spec.annotations, frames, ctx);
  const result = assemble({
    graph: c.graph,
    pieces,
    props,
    frames,
    annotations,
    ctx,
    settings: c.settings,
  });
  return {
    ...inputs,
    props,
    pieces,
    annotations,
    trajectory: ctx.sim,
    modelDerived: numbersOf(ctx.derived.get("model")),
    result,
  };
}
