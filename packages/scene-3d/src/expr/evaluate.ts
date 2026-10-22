import { compile, type CompiledExpression } from "@aporia/core";
import type { Scope } from "../api.js";
import type { Num, Vector } from "../scene/spec.js";

/** An expression that failed to compile or evaluate, with the spec path that holds it. */
export class Space3dExprError extends Error {
  override readonly name = "Space3dExprError";
  constructor(
    readonly path: string,
    readonly source: string,
    readonly reason: string,
  ) {
    super(`${path}: ${reason} in "${source}"`);
  }
}

const CACHE = new Map<string, CompiledExpression>();
const CACHE_LIMIT = 2000;

/** O(len) once per distinct source, then O(1): the compiled closure, shared by every object. */
export function compiled(source: string, path: string): CompiledExpression {
  const hit = CACHE.get(source);
  if (hit) return hit;
  const result = compile(source);
  if (!result.ok) throw new Space3dExprError(path, source, result.error.message);
  if (CACHE.size >= CACHE_LIMIT) CACHE.clear();
  CACHE.set(source, result.value);
  return result.value;
}

/** What an expression reads: the scene scope, plus locals for one evaluation (`x` and `y` on a surface, `t` on a curve). */
export interface EvalCtx {
  readonly scope: Scope;
  readonly locals?: Scope;
}

/** Runs an expression source, throwing a path-tagged error. `$name` and bare names both read the scope. */
export function runSource(source: string, ctx: EvalCtx, path: string): number {
  const expr = compiled(source, path);
  const vars = ctx.locals === undefined ? ctx.scope : { ...ctx.scope, ...ctx.locals };
  const result = expr.safeRun({ params: ctx.scope, vars });
  if (!result.ok) throw new Space3dExprError(path, source, result.error.message);
  return result.value;
}

export type V2 = readonly [number, number];
export type V3 = readonly [number, number, number];

const ORIGIN: V3 = [0, 0, 0];

/** Bounds of an integer field; `fallback` applies when the field is absent. */
export interface IntBounds {
  readonly fallback: number;
  readonly range: V2;
}

/** A number field: literal, numeric string or expression. Absent fields take the fallback. */
export function evalNum(
  raw: Num | undefined,
  fallback: number,
  ctx: EvalCtx,
  path: string,
): number {
  if (raw === undefined) return fallback;
  return typeof raw === "number" ? raw : runSource(raw, ctx, path);
}

/** Each component has its own fallback, so a short list falls back component by component. */
export function evalVec2(raw: Vector | undefined, fallback: V2, ctx: EvalCtx, path: string): V2 {
  return [
    evalNum(raw?.[0], fallback[0], ctx, `${path}[0]`),
    evalNum(raw?.[1], fallback[1], ctx, `${path}[1]`),
  ];
}

export function evalVec3(raw: Vector | undefined, fallback: V3, ctx: EvalCtx, path: string): V3 {
  return [
    evalNum(raw?.[0], fallback[0], ctx, `${path}[0]`),
    evalNum(raw?.[1], fallback[1], ctx, `${path}[1]`),
    evalNum(raw?.[2], fallback[2], ctx, `${path}[2]`),
  ];
}

export function evalVec3List(raw: readonly Vector[] | undefined, ctx: EvalCtx, path: string): V3[] {
  return (raw ?? []).map((v, i) => evalVec3(v, ORIGIN, ctx, `${path}[${String(i)}]`));
}

export function evalVec2List(raw: readonly Vector[] | undefined, ctx: EvalCtx, path: string): V2[] {
  return (raw ?? []).map((v, i) => evalVec2(v, [0, 0], ctx, `${path}[${String(i)}]`));
}

/** A whole number clamped to the bounds' range. */
export function evalInt(
  raw: Num | undefined,
  bounds: IntBounds,
  ctx: EvalCtx,
  path: string,
): number {
  const value = Math.round(evalNum(raw, bounds.fallback, ctx, path));
  return Math.min(bounds.range[1], Math.max(bounds.range[0], value));
}
