import type { SceneSpec } from "@aporia/core";
import { asPair, RenderError, type Pair } from "../props/read.js";
import { datasetPoints, interpolate, pointsTable } from "./dataset.js";
import { modelFunction } from "./evaluator.js";
import type { Fn, Params, Sample, SceneModel, TableData } from "./types.js";

type ModelSpec = SceneSpec["model"];

const TABLE_ROWS = 9;
const paramsKey = (params: Params): string => JSON.stringify(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)));

export function sampleFunction(fn: Fn, [a, b]: Pair, n: number): Sample[] {
  const count = Math.max(2, Math.trunc(n));
  return Array.from({ length: count }, (_, i) => {
    const x = a + ((b - a) * i) / (count - 1);
    return { x, y: fn(x) };
  });
}

function buildModel(spec: ModelSpec, params: Params): SceneModel {
  const points = spec.kind === "dataset" ? datasetPoints(spec.data) : undefined;
  const fn = points ? interpolate(points) : modelFunction(spec, params);
  const domain = asPair(spec.domain);
  const memo = new Map<string, readonly Sample[]>();
  const sample = (range: Pair, n: number): readonly Sample[] => {
    if (!fn) throw new RenderError(`model of kind ${spec.kind} cannot be sampled`);
    const key = `${String(range)}|${String(n)}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const made = sampleFunction(fn, range, n);
    memo.set(key, made);
    return made;
  };
  const table = (): TableData => {
    if (points) return pointsTable(points);
    if (!domain) throw new RenderError("model has no domain to tabulate");
    return pointsTable(sample(domain, TABLE_ROWS).filter((p) => Number.isFinite(p.y)));
  };
  return { kind: spec.kind, expr: spec.expr, domain, fn, sample, table };
}

const cache = new WeakMap<object, Map<string, SceneModel>>();

/** Truth model for these params; memoized per (model object, params) so repeated renders reuse samples. */
export function createModel(spec: ModelSpec, params: Params): SceneModel {
  const perParams = cache.get(spec) ?? new Map<string, SceneModel>();
  cache.set(spec, perParams);
  const key = paramsKey(params);
  const hit = perParams.get(key);
  if (hit) return hit;
  const made = buildModel(spec, params);
  perParams.set(key, made);
  return made;
}
