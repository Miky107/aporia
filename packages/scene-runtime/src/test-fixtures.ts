import { fillTemplate, type SceneSpec } from "@aporia/core";
import { TEMPLATES } from "./catalog/index.js";

export function riemannSpec(expr = "x^2", domain: [number, number] = [0, 1], yMax = 1.2): SceneSpec {
  return fillTemplate(TEMPLATES["riemann-area"], {
    expr,
    domain,
    yRange: [0, yMax],
    checks: [{ at: { x: domain[1] }, expect: { y: 1 }, tol: 1e9 }],
  });
}

export function sineSpec(): SceneSpec {
  return fillTemplate(TEMPLATES["function-curve"], {
    expr: "sin(x)",
    domain: [0, 6.28],
    yRange: [-1.2, 1.2],
    xLabel: "x",
    yLabel: "sen(x)",
    checks: [{ at: { x: 0 }, expect: { y: 0 }, tol: 1e-9 }],
  });
}

/** A spec with extra primitives appended; handy for per-primitive tests. */
export function withPrimitives(spec: SceneSpec, ...extra: Record<string, unknown>[]): SceneSpec {
  return { ...spec, primitives: [...spec.primitives, ...extra] as SceneSpec["primitives"] };
}
