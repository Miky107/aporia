import { compileAst, parseOrThrow, type CompiledExpression } from "@aporia/core";
import { RenderError } from "../props/read.js";
import type { Params } from "../model/types.js";
import type { SimulationSpec } from "../spec-extensions.js";
import type { Derivs } from "./step.js";

/** Series prefix of the `conserved` checks: `conserved.0` is the first expression of the list. */
const CONSERVED_PREFIX = "conserved.";

export const conservedName = (k: number): string => `${CONSERVED_PREFIX}${String(k)}`;
export const isConservedName = (name: string): boolean => name.startsWith(CONSERVED_PREFIX);

export interface CompiledSimulation {
  readonly names: readonly string[];
  readonly derivs: Derivs;
  /** One check per `conserved` expression, in declaration order. */
  readonly conserved: readonly ((state: Float64Array, t: number) => number)[];
}

function compileSource(source: string, what: string): CompiledExpression {
  try {
    return compileAst(parseOrThrow(source), source);
  } catch (error) {
    throw new RenderError(`simulation: ${what}: ${error instanceof Error ? error.message : "invalid expression"}`);
  }
}

function runSafely(expr: CompiledExpression, params: Params, vars: Record<string, number>): number {
  try {
    return expr.run({ params, vars });
  } catch (error) {
    throw new RenderError(`simulation: ${expr.source}: ${error instanceof Error ? error.message : "evaluation failed"}`);
  }
}

/** O(total expression size) parses every expression once; the closures never re-parse. */
export function compileSimulation(sim: SimulationSpec, params: Params, rand: () => number): CompiledSimulation {
  const names = Object.keys(sim.state);
  const exprs = names.map((name) => {
    const source = sim.step[name];
    return source === undefined ? undefined : compileSource(source, name);
  });
  const conservedExprs = (sim.conserved ?? []).map((source, k) => compileSource(source, `conserved[${String(k)}]`));
  const vars: Record<string, number> = { t: 0, rand: 0 };
  const load = (state: Float64Array, t: number): void => {
    names.forEach((name, i) => {
      vars[name] = state[i] ?? 0;
    });
    vars["t"] = t;
  };
  const derivs: Derivs = (state, t) => {
    load(state, t);
    vars["rand"] = rand();
    const out = new Float64Array(names.length);
    const discrete = sim.integrator === "discrete";
    exprs.forEach((expr, i) => {
      out[i] = expr === undefined ? (discrete ? (state[i] ?? 0) : 0) : runSafely(expr, params, vars);
    });
    return out;
  };
  const conserved = conservedExprs.map((expr) => (state: Float64Array, t: number): number => {
    load(state, t);
    return runSafely(expr, params, vars);
  });
  return { names, derivs, conserved };
}
