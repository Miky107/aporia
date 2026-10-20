import type { CheckResult } from "../report/types";
import { createHistogram, type Histogram } from "./histogram";

/** Pass/fail counts, plus the sum of scores, for one key. */
export interface Tally {
  pass: number;
  fail: number;
  score: number;
}

/** Read-only view of what a run has measured so far. Metrics are computed from this, never from raw results. */
export interface Aggregate {
  readonly n: number;
  readonly passed: number;
  readonly graders: ReadonlyMap<string, Tally>;
  readonly tags: ReadonlyMap<string, Tally>;
  readonly tasks: ReadonlyMap<string, Tally>;
  readonly expectKeys: ReadonlyMap<string, Tally>;
  /** `<tag>|<field>` -> pass = field was true, fail = field was false. Tag `*` covers all cases. */
  readonly observed: ReadonlyMap<string, Tally>;
  readonly latencyMs: Histogram;
  readonly costMicroUsd: { readonly sum: number; readonly max: number };
  readonly primitives: ReadonlySet<string>;
  readonly interactions: ReadonlySet<string>;
}

export interface Aggregator {
  add(result: CheckResult): void;
  readonly view: Aggregate;
}

export const ALL_TAG = "*";

function bump(map: Map<string, Tally>, key: string, pass: boolean, score: number): void {
  const tally = map.get(key) ?? { pass: 0, fail: 0, score: 0 };
  tally.pass += pass ? 1 : 0;
  tally.fail += pass ? 0 : 1;
  tally.score += score;
  map.set(key, tally);
}

/** Incremental aggregator: every `add` is O(tags + graders + facets); nothing is retained per case. */
export function createAggregator(): Aggregator {
  const state: State = {
    n: 0,
    passed: 0,
    graders: new Map<string, Tally>(),
    tags: new Map<string, Tally>(),
    tasks: new Map<string, Tally>(),
    expectKeys: new Map<string, Tally>(),
    observed: new Map<string, Tally>(),
    latencyMs: createHistogram(),
    costMicroUsd: { sum: 0, max: 0 },
    primitives: new Set<string>(),
    interactions: new Set<string>(),
  };
  return {
    view: state,
    add(result: CheckResult): void {
      state.n += 1;
      state.passed += result.pass ? 1 : 0;
      addDimensions(state, result);
      addFacets(state, result);
      addMeta(state, result);
    },
  };
}

interface State {
  n: number;
  passed: number;
  graders: Map<string, Tally>;
  tags: Map<string, Tally>;
  tasks: Map<string, Tally>;
  expectKeys: Map<string, Tally>;
  observed: Map<string, Tally>;
  latencyMs: Histogram;
  costMicroUsd: { sum: number; max: number };
  primitives: Set<string>;
  interactions: Set<string>;
}

function addObserved(state: State, result: CheckResult): void {
  const tags = [ALL_TAG, ...(result.tags ?? [])];
  for (const [field, value] of Object.entries(result.observed ?? {})) {
    for (const tag of tags) {
      bump(state.observed, `${tag}|${field}`, value, value ? 1 : 0);
    }
  }
}

function addDimensions(state: State, result: CheckResult): void {
  for (const tag of result.tags ?? []) {
    bump(state.tags, tag, result.pass, result.score);
  }
  if (result.task !== undefined) {
    bump(state.tasks, result.task, result.pass, result.score);
  }
  for (const grader of result.graders ?? []) {
    bump(state.graders, grader.id, grader.pass, grader.score);
  }
  for (const key of result.expectKeys ?? []) {
    bump(state.expectKeys, key, result.pass, result.score);
  }
  addObserved(state, result);
}

function addFacets(state: State, result: CheckResult): void {
  for (const primitive of result.facets?.primitives ?? []) {
    state.primitives.add(primitive);
  }
  for (const interaction of result.facets?.interactions ?? []) {
    state.interactions.add(interaction);
  }
}

function addMeta(state: State, result: CheckResult): void {
  if (result.meta === undefined) {
    return;
  }
  state.latencyMs.record(result.meta.latencyMs);
  state.costMicroUsd.sum += result.meta.costMicroUsd;
  state.costMicroUsd.max = Math.max(state.costMicroUsd.max, result.meta.costMicroUsd);
}
