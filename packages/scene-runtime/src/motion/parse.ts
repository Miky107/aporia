import { MotionValueBudget } from "./budget.js";
import type { MotionPlan, MotionValue, Easing } from "./plan.js";
import { MOTION_LIMITS } from "./plan.js";
const EASES: readonly Easing[] = [
  "linear",
  "smooth",
  "easeIn",
  "easeOut",
  "easeInOut",
  "anticipate",
  "overshoot",
  "thereAndBack",
  "step",
];
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("motion clip must be an object");
  return value as Record<string, unknown>;
}
function time(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MOTION_LIMITS.duration
  )
    throw new Error("invalid motion duration");
  return value;
}
function text(value: unknown): string {
  if (typeof value !== "string" || !value.length || value.length > 200)
    throw new Error("invalid motion identity");
  return value;
}
function visual(value: unknown, budget: MotionValueBudget): MotionValue {
  budget.consume(value, 0, 4);
  return structuredClone(value) as MotionValue;
}
/** Parse untrusted wire plans before compilation, with the same bounded clock budget. */
export function parseMotionPlan(input: unknown): MotionPlan {
  let count = 0;
  const budget = new MotionValueBudget();
  const parse = (input: unknown, depth: number): MotionPlan => {
    if (++count > MOTION_LIMITS.clips || depth > MOTION_LIMITS.depth)
      throw new Error("motion plan exceeds compilation budget");
    const p = record(input),
      kind = p["kind"];
    if (kind === "pause") return { kind, duration: time(p["duration"]) };
    if (kind === "marker") {
      const name = text(p["name"]);
      budget.identity(name);
      return { kind, name };
    }
    if (kind === "tween") return parseTween(p, budget);
    assertComposition(kind);
    if (!Array.isArray(p["clips"])) throw new Error("motion composition needs clips");
    return {
      kind,
      clips: p["clips"].map((child) => parse(child, depth + 1)),
      ...(p["delay"] === undefined ? {} : { delay: time(p["delay"]) }),
    };
  };
  return parse(input, 0);
}
function parseTween(p: Record<string, unknown>, budget: MotionValueBudget): MotionPlan {
  const easing = p["easing"],
    interpolation = p["interpolation"];
  if (easing !== undefined && !EASES.includes(easing as Easing))
    throw new Error("unknown motion easing");
  if (
    interpolation !== undefined &&
    !["value", "quaternion", "positive"].includes(interpolation as string)
  )
    throw new Error("unknown motion interpolation");
  budget.identity(text(p["target"]));
  budget.identity(text(p["property"]));
  return {
    kind: "tween",
    target: text(p["target"]),
    property: text(p["property"]),
    to: visual(p["to"], budget),
    duration: time(p["duration"]),
    ...(p["from"] === undefined ? {} : { from: visual(p["from"], budget) }),
    ...(easing === undefined ? {} : { easing: easing as Easing }),
    ...(interpolation === undefined
      ? {}
      : { interpolation: interpolation as "value" | "quaternion" | "positive" }),
  };
}

function assertComposition(kind: unknown): asserts kind is "sequence" | "parallel" | "stagger" {
  if (kind !== "sequence" && kind !== "parallel" && kind !== "stagger")
    throw new Error("unknown motion clip kind");
}
