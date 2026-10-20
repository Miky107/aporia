import { PRIMITIVES } from "@aporia/core/generated";
import { asRecord } from "../checks";
import { walkKeyedStrings } from "./keyed-strings";
import { objectsOf } from "./spec";

export interface Criterion {
  readonly id: string;
  readonly ok: boolean;
  readonly label: string;
}

const A11Y_KEYS: ReadonlySet<string> = new Set(["alt", "description", "ariaLabel", "aria", "caption", "title"]);
const NON_DEGRADED = new Set(["none", "full", "0", "ok", "primary"]);

function bindableProps(type: unknown): readonly string[] {
  return typeof type === "string" && Object.hasOwn(PRIMITIVES, type) ? PRIMITIVES[type as keyof typeof PRIMITIVES].bindable : [];
}

/** Ids named by `bindings[].to` entries (`<primitiveId>.<prop>`). */
function boundIds(spec: Record<string, unknown>): ReadonlySet<string> {
  const targets = objectsOf(spec["bindings"]).flatMap((binding) => (Array.isArray(binding["to"]) ? (binding["to"] as unknown[]) : []));
  return new Set(targets.flatMap((to) => (typeof to === "string" ? (to.split(".")[0] ?? []) : [])));
}

/** A primitive is bound to the model when it reads it (`of: model`), sets one of its bindable props, or is a `bindings` target. */
export function boundPrimitives(spec: Record<string, unknown>): number {
  const targets = boundIds(spec);
  return objectsOf(spec["primitives"]).filter(
    (p) => p["of"] === "model" || bindableProps(p["type"]).some((prop) => p[prop] !== undefined) || targets.has(String(p["id"])),
  ).length;
}

const hasItems = (value: unknown): boolean => Array.isArray(value) && value.length > 0;

/** An interaction: `interaction[]`, the deprecated `control`, or a `question` the learner answers. */
export const hasInteraction = (spec: Record<string, unknown>): boolean =>
  hasItems(spec["interaction"]) || asRecord(spec["control"]) !== undefined || asRecord(spec["question"]) !== undefined;

/** Derived values: `model.derived` has entries, or a `label-readout` primitive shows one. */
export function hasDerived(spec: Record<string, unknown>): boolean {
  const derived = asRecord(asRecord(spec["model"])?.["derived"]);
  return (derived !== undefined && Object.keys(derived).length > 0) || objectsOf(spec["primitives"]).some((p) => p["type"] === "label-readout");
}

/** Accessibility text: a non-empty string at alt/description/ariaLabel/aria/caption/title anywhere in the draft. */
export function hasA11yText(output: unknown): boolean {
  let found = false;
  walkKeyedStrings(output, (key, text) => {
    found ||= A11Y_KEYS.has(key) && text.trim().length > 0;
  });
  return found;
}

/** Degraded when `degraded` is true, or `rung` is a positive number / a string other than none|full|0|ok|primary. */
export function isDegraded(output: unknown): boolean {
  const record = asRecord(output);
  const rung = record?.["rung"];
  if (record?.["degraded"] === true) return true;
  if (typeof rung === "number") return rung > 0;
  return typeof rung === "string" && !NON_DEGRADED.has(rung.toLowerCase());
}
