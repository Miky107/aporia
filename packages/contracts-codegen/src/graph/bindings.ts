import type { GeneratorContext } from "../generators/types.js";
import { loadDomainSchemas } from "../schema/domain.js";
import type { SchemaNode } from "../schema/types.js";
import type { GraphKinds } from "./schema.js";

/** Where a schema repeats a vocabulary of kinds.yaml: [schema file, property path, vocabulary]. */
type Binding = readonly [file: string, path: readonly string[], values: (kinds: GraphKinds) => readonly string[]];

const ofRecord = (record: Readonly<Record<string, unknown>>): readonly string[] => Object.keys(record);

const BINDINGS: readonly Binding[] = [
  ["graph-node.schema.yaml", ["kind"], (k) => ofRecord(k.nodes)],
  ["graph-node.schema.yaml", ["origin"], (k) => ofRecord(k.origins)],
  ["graph-edge.schema.yaml", ["kind"], (k) => ofRecord(k.edges)],
  ["graph-edge.schema.yaml", ["origin"], (k) => ofRecord(k.origins)],
  ["progression.schema.yaml", ["state"], (k) => k.masteryStates],
  ["progression.schema.yaml", ["counts"], (k) => k.evidenceKinds],
];

function enumAt(schema: SchemaNode, path: readonly string[]): readonly unknown[] | undefined {
  const node = path.reduce<SchemaNode | undefined>((current, key) => current?.properties?.[key], schema);
  return node?.enum ?? node?.propertyNames?.enum ?? Object.keys(node?.properties ?? {});
}

/** Schemas that repeat a kinds.yaml vocabulary must list exactly the same values (no drift between the two). */
export function bindingProblems(ctx: GeneratorContext, kinds: GraphKinds): readonly string[] {
  const domain = loadDomainSchemas(ctx);
  return BINDINGS.flatMap(([file, path, values]) => {
    const entry = domain.find((d) => d.file === file);
    if (entry === undefined) return [`schemas/${file}: missing (required by graph/kinds.yaml)`];
    const actual = [...(enumAt(entry.schema, path) ?? [])].map(String).sort();
    const expected = [...values(kinds)].sort();
    return actual.join("|") === expected.join("|")
      ? []
      : [`schemas/${file} ${path.join(".")}: [${actual.join(", ")}] differs from graph/kinds.yaml [${expected.join(", ")}]`];
  });
}
