import { PRIMITIVE_PROPS_SCHEMAS } from "../../contracts.js";
import { indexed, violation, type Rule } from "../violation.js";

/** Instance keys that are not catalog props: identity, and the guardrail flag every primitive may carry. */
const INSTANCE_KEYS: readonly string[] = ["type", "id", "revealAfter"];

const schemaFor = (
  type: string,
):
  | {
      safeParse(v: unknown): {
        success: boolean;
        error?: { issues: { path: PropertyKey[]; message: string }[] };
      };
    }
  | undefined =>
  Object.hasOwn(PRIMITIVE_PROPS_SCHEMAS, type)
    ? PRIMITIVE_PROPS_SCHEMAS[type as keyof typeof PRIMITIVE_PROPS_SCHEMAS]
    : undefined;

/** Props are strict per primitive type: unknown keys and wrong shapes are rejected (contract, not a template). */
export const strictPrimitiveProps: Rule = {
  id: "strict-primitive-props",
  check: (spec) =>
    indexed(spec).flatMap(({ p, path }) => {
      const schema = schemaFor(p.type);
      if (!schema) return [];
      const props = Object.fromEntries(
        Object.entries(p).filter(([key]) => !INSTANCE_KEYS.includes(key)),
      );
      const result = schema.safeParse(props);
      return (result.error?.issues ?? []).map((issue) => {
        const where = issue.path.map(String).join(".");
        return violation(
          "strict-primitive-props",
          where ? `${path}.${where}` : path,
          issue.message,
        );
      });
    }),
};
