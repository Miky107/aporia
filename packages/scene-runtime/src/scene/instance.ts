import { SceneSpecSchema } from "../catalog/index.js";
import { resolveParamsV2, numericParams } from "../bindings/index.js";
import { messageOf } from "../degrade/index.js";
import { compileGraph } from "../graph/index.js";
import {
  createInteractionRuntime,
  interactionsFromSpec,
  type EvidenceEvent,
  type InteractionRuntime,
} from "../interaction/index.js";
import type { Params } from "../model/index.js";
import { createSimulationCache } from "../simulation/index.js";
import { splitSpec } from "../spec/index.js";
import { specProblems } from "../validate.js";
import { patch, type PatchOp, type VNode } from "../vdom/index.js";
import type { Derived } from "../primitives/types.js";
import type { Degradation } from "../degrade/index.js";
import type { LiveRegion } from "../paint.js";
import type { Compiled } from "./compiled.js";
import { modelOf, tableRung } from "./ladder.js";
import { paintScene, type Inputs } from "./paint-scene.js";
import { visibleSpec } from "./visible.js";
import { settingsOf, type RenderOptions, type RenderResult, type Settings } from "./settings.js";
import type { Snapshot } from "./snapshot.js";

/** A live scene: set params or reveal stages and get the patches that turn the previous tree into the new one. */
export interface SceneInstance extends RenderResult {
  readonly tree: VNode;
  readonly derived: Readonly<Record<string, Derived>>;
  readonly a11yText: string;
  readonly degradation: Degradation;
  readonly live: readonly LiveRegion[];
  /** The current param values. */
  readonly params: Params;
  /** Merges `partial` into the params and repaints only what depends on them. O(affected nodes + samples). */
  setParams(partial: Readonly<Record<string, number>>): PatchOp[];
  /** Declares the stages passed (`prediction`, `answer`), replacing the previous ones. O(gated nodes + dependents). */
  reveal(stages: readonly string[]): PatchOp[];
  /** Dispatches a learner interaction: applies its `sets`, emits the evidence event, returns it with the patches. */
  interact(
    id: string,
    value: unknown,
  ): { readonly event: EvidenceEvent; readonly patches: PatchOp[] };
  /** Releases caches; later updates are no-ops. */
  dispose(): void;
}

/** What an instance does on update; a scene that cannot be painted repaints through the degradation ladder instead. */
type Engine = (previous: Snapshot | undefined, inputs: Inputs) => Snapshot;

const ladderSnapshot = (result: RenderResult, inputs: Inputs): Snapshot => ({
  ...inputs,
  props: [],
  pieces: [],
  annotations: new Map(),
  trajectory: undefined,
  modelDerived: {},
  result,
});

function ladderEngine(
  model: Parameters<typeof tableRung>[0],
  raw: unknown,
  reasons: readonly string[],
  settings: Settings,
): Engine {
  return (_previous, inputs) =>
    ladderSnapshot(tableRung(model, raw, reasons, { ...settings, params: inputs.params }), inputs);
}

function sceneEngine(c: Compiled, raw: unknown): Engine {
  return (previous, inputs) => {
    try {
      return paintScene(c, previous, inputs);
    } catch (error) {
      return ladderSnapshot(
        tableRung(c.spec.model, raw, [messageOf(error)], { ...c.settings, params: inputs.params }),
        inputs,
      );
    }
  };
}

function build(
  input: unknown,
  options: RenderOptions,
): { engine: Engine; params: Params; compiled?: Compiled } {
  const settings = settingsOf(options);
  const split = splitSpec(input);
  const parsed = SceneSpecSchema.safeParse(split.core);
  if (!parsed.success || split.problems.length > 0) {
    const reasons = [
      ...split.problems,
      ...(parsed.success
        ? []
        : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)),
    ];
    return {
      engine: ladderEngine(modelOf(split.core), input, reasons, settings),
      params: numericParams(settings.params),
    };
  }
  const { spec, ext } = visibleSpec(parsed.data, split.ext);
  const params = resolveParamsV2(spec, ext, settings.params);
  const problems = specProblems(spec, ext, split.extended);
  if (problems.length > 0)
    return { engine: ladderEngine(spec.model, spec, problems, settings), params };
  const compiled: Compiled = {
    spec,
    ext,
    graph: compileGraph(spec, ext, settings.renderers),
    settings,
    simulations: options.simulationCache ?? createSimulationCache(),
  };
  return { engine: sceneEngine(compiled, spec), params, compiled };
}

function interactionsOf(
  compiled: Compiled | undefined,
  host: Parameters<typeof createInteractionRuntime>[1],
): InteractionRuntime {
  const specs = compiled
    ? interactionsFromSpec(compiled.ext, compiled.spec.control ?? undefined)
    : [];
  return createInteractionRuntime(specs, host);
}

/**
 * Creates a live scene. Never throws: an invalid or unpaintable spec walks the ADR-028 ladder (table, text) and keeps
 * answering updates. The first paint is a full render, O(primitives + samples); each update is incremental.
 */
export function createSceneInstance(input: unknown, options: RenderOptions = {}): SceneInstance {
  const { engine, params, compiled } = build(input, options);
  const settings = settingsOf(options);
  let state = engine(undefined, { params, revealed: settings.revealed });
  let disposed = false;
  let pending: PatchOp[] = [];

  const move = (next: Inputs): PatchOp[] => {
    if (disposed) return [];
    const before = state.result.tree;
    state = engine(state, next);
    return patch(before, state.result.tree);
  };
  const setParams = (partial: Readonly<Record<string, number>>): PatchOp[] =>
    move({ params: { ...state.params, ...numericParams(partial) }, revealed: state.revealed });

  const interactions = interactionsOf(compiled, {
    momentId: options.momentId ?? "moment",
    now: options.now ?? Date.now,
    setParams: (partial) => {
      pending = [...pending, ...setParams(partial)];
    },
    emit: (event) => options.onEvidence?.(event),
  });

  return {
    get tree() {
      return state.result.tree;
    },
    get derived() {
      return state.result.derived;
    },
    get a11yText() {
      return state.result.a11yText;
    },
    get degradation() {
      return state.result.degradation;
    },
    get live() {
      return state.result.live;
    },
    get params() {
      return state.params;
    },
    setParams,
    reveal: (stages) => move({ params: state.params, revealed: new Set(stages) }),
    interact(id, value) {
      pending = [];
      const event = interactions.dispatch(id, value);
      const patches = pending;
      pending = [];
      return { event, patches };
    },
    dispose() {
      disposed = true;
      compiled?.simulations.clear();
    },
  };
}
