import { PRIMITIVE_PROPS_SCHEMAS, type SceneSpec } from "../../contracts.js";
import { templateSources } from "../../expression/text-template.js";
import { indexed, violation, type Rule } from "../violation.js";
import { isRecord } from "./records.js";

/** An expression a primitive evaluates every frame (tone by value, a text template slot), with where it sits. */
interface DynamicSource {
  readonly path: string;
  readonly source: string;
}

/** Text templates sit no deeper than this below the primitive (items, cells, nodes). */
const WALK_DEPTH = 4;
/** Long prose and code are shown as written: their braces are content, not slots. */
const LITERAL_PROPS: ReadonlySet<string> = new Set(["code", "source", "lines"]);

/** O(nested values) The template slots of every string under `value`. */
function templateWalk(value: unknown, path: string, level: number): DynamicSource[] {
  if (typeof value === "string") return templateSources(value).map((source) => ({ path, source }));
  if (level >= WALK_DEPTH) return [];
  if (Array.isArray(value))
    return value.flatMap((v, k) => templateWalk(v, `${path}[${String(k)}]`, level + 1));
  if (!isRecord(value)) return [];
  return Object.entries(value)
    .filter(([key]) => !LITERAL_PROPS.has(key))
    .flatMap(([key, v]) => templateWalk(v, `${path}.${key}`, level + 1));
}

/** The `toneWhen` rule of a primitive, when it has a readable one. */
export function toneWhenOf(
  p: Readonly<Record<string, unknown>>,
): { when: string; then: string; else?: string } | undefined {
  const raw = p["toneWhen"];
  if (!isRecord(raw) || typeof raw["when"] !== "string" || typeof raw["then"] !== "string")
    return undefined;
  const otherwise = typeof raw["else"] === "string" ? { else: raw["else"] } : {};
  return { when: raw["when"], then: raw["then"], ...otherwise };
}

/**
 * O(props) Expressions evaluated every frame: `toneWhen.when` and the `{{ … }}` slots of text props, so the
 * expression rules (parses, params declared) cover them like any other expression.
 */
export const dynamicSources = (spec: SceneSpec): DynamicSource[] =>
  indexed(spec).flatMap(({ p, path }) => {
    const rule = toneWhenOf(p);
    const tone = rule ? [{ path: `${path}.toneWhen.when`, source: rule.when }] : [];
    const texts = Object.entries(p)
      .filter(([key]) => key !== "toneWhen" && !LITERAL_PROPS.has(key))
      .flatMap(([key, v]) => templateWalk(v, `${path}.${key}`, 0));
    return [...tone, ...texts];
  });

type PropsSchema = {
  safeParse(v: unknown): {
    error?: { issues: { path: PropertyKey[]; keys?: readonly string[] }[] };
  };
};

const schemaFor = (type: string): PropsSchema | undefined =>
  Object.hasOwn(PRIMITIVE_PROPS_SCHEMAS, type)
    ? PRIMITIVE_PROPS_SCHEMAS[type as keyof typeof PRIMITIVE_PROPS_SCHEMAS]
    : undefined;

/** O(props) True when the primitive's own props schema accepts `tone` set to this value. */
function toneFits(
  schema: PropsSchema,
  props: Readonly<Record<string, unknown>>,
  tone: string,
): boolean {
  const issues = schema.safeParse({ ...props, tone }).error?.issues ?? [];
  return !issues.some((issue) => issue.path[0] === "tone" || (issue.keys ?? []).includes("tone"));
}

const INSTANCE = new Set(["type", "id", "revealAfter", "toneWhen"]);

/** `toneWhen.then` / `toneWhen.else` must be tones the primitive's own `tone` prop accepts. */
export const toneWhenTones: Rule = {
  id: "tone-when-tones",
  check: (spec) =>
    indexed(spec).flatMap(({ p, path }) => {
      const rule = toneWhenOf(p);
      const schema = schemaFor(p.type);
      if (!rule || !schema) return [];
      const props = Object.fromEntries(Object.entries(p).filter(([key]) => !INSTANCE.has(key)));
      const tones = [rule.then, ...(rule.else === undefined ? [] : [rule.else])];
      return tones
        .filter((tone) => !toneFits(schema, props, tone))
        .map((tone) =>
          violation(
            "tone-when-tones",
            `${path}.toneWhen`,
            `${p.type} has no tone '${tone}'; use one its \`tone\` prop accepts`,
          ),
        );
    }),
};
