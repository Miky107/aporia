import type { SceneSpec } from "../contracts.js";
import type { Catalog } from "./catalog.js";

export interface Violation {
  /** Id of the rule that produced it. */
  readonly rule: string;
  /** Location in the spec, e.g. `primitives[2].on`. */
  readonly path: string;
  readonly message: string;
}

/** A passage of the ingested material the engine hands to `validateScene` so citations can be checked against it. */
export interface SourceSpan {
  readonly sourceDocumentId: string;
  readonly spanId: string;
  readonly text: string;
}

export interface RuleEnv {
  readonly catalog: Catalog;
  /** Passages of the material; when absent, quote-in-span cannot be checked and is skipped. */
  readonly sources?: readonly SourceSpan[];
  /** Fact-pack fact ids a `curated` claim may reference (empty when no pack). */
  readonly facts?: readonly { readonly id: string }[];
}

export interface Rule {
  readonly id: string;
  check(spec: SceneSpec, env: RuleEnv): Violation[];
}

export type Primitive = SceneSpec["primitives"][number];

export const violation = (rule: string, path: string, message: string): Violation => ({ rule, path, message });

/** Primitives paired with their index, optionally filtered by family or type. */
export function indexed(spec: SceneSpec): { readonly p: Primitive; readonly i: number; readonly path: string }[] {
  return spec.primitives.map((p, i) => ({ p, i, path: `primitives[${String(i)}]` }));
}
