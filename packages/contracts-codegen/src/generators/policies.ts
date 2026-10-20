import { exportConst, tsLiteral, unionType } from "../emit/literal.js";
import { parsePolicyExtras } from "../policies/validate.js";
import { asArray, asRecord } from "../schema/types.js";
import type { Generator } from "./types.js";

const TYPES = `export interface InterpretationThresholds {
  readonly acceptAt: number;
  readonly reflectBetween: readonly [number, number];
  readonly clarifyBelow: number;
  readonly maxClarifications: number;
}

export interface PolicyAction {
  readonly action: PolicyActionName;
  /** Action-specific parameters, as written in the contract. */
  readonly [param: string]: JsonValue;
}

export interface Policy {
  readonly id: PolicyId;
  /** Condition over the decision context (SPEC-05 §4). */
  readonly when: string;
  readonly then: PolicyAction;
}
`;

/** `export const NAME = <literal> as const;` for sections whose shape is the contract itself. */
function exportAsConst(name: string, value: unknown): string {
  return `export const ${name} = ${tsLiteral(value)} as const;\n`;
}

export const policiesGenerator: Generator = {
  file: "policies.ts",
  generate: (ctx) => {
    const doc = asRecord(ctx.load("policies.yaml"), "policies.yaml");
    const policies = asArray(doc["policies"], "policies").map((p) => asRecord(p, "policy"));
    const extras = parsePolicyExtras(doc);
    const actions = policies.map((p) => String(asRecord(p["then"], "then")["action"]));
    return [
      'import type { JsonValue } from "./common.js";\n',
      `export type PolicyId = ${unionType(policies.map((p) => String(p["id"])))};`,
      `export type PolicyActionName = ${unionType(actions)};\n`,
      TYPES,
      exportConst("INTERPRETATION_THRESHOLDS", "InterpretationThresholds", doc["interpretation"]),
      "/** Policies in evaluation order (order is significant). */",
      exportConst("POLICIES", "readonly Policy[]", policies),
      "/** Turn orchestration limits and the degradation chain (repair, degrade scene, keep previous moment, Socratic text turn). */",
      exportAsConst("TURN_LIMITS", extras.turn),
      "/** Surface-text limits; verdict words live in LEXICONS (verdicts, per language). */",
      exportAsConst("TEXT_RULES", extras.text),
      exportAsConst("CONTEXT_RULES", extras.context),
      "/** Move filters the engine applies before plan.turn. */",
      exportAsConst("MOVE_FILTERS", extras.moves),
      "/** ADR-034 model-layer runtime behaviour. */",
      exportAsConst("RUNTIME_POLICY", extras.runtime),
      "/** R-08 guardrail configuration. */",
      exportAsConst("GUARDRAILS", extras.guardrails),
    ].join("\n");
  },
};
