import { z } from "zod";
import { checkFromErrors } from "../../report/check-result";
import type { CheckResult } from "../../report/types";
import { schemaErrors, type SiblingSchemas } from "../../validation/json-schema";
import { type PrimitiveDef } from "./catalog";
import { gradeSceneOffline } from "./scene-fixtures";

const PrimitiveInstancesSchema = z.looseObject({
  primitives: z.array(z.looseObject({ type: z.string(), id: z.string() })),
});

/** Every example of a primitive must carry its own type and validate against its props. */
export function checkPrimitiveExamples(def: PrimitiveDef): CheckResult[] {
  const id = `primitive:${def.type}`;
  if (def.examples.length === 0) {
    return [checkFromErrors(id, [`${def.file} has no examples`])];
  }
  return def.examples.map((example, index) => {
    const errors = [...typeErrors(def, example), ...schemaErrors(def.propsSchema, example, "lenient")];
    return checkFromErrors(`${id}#example-${String(index)}`, errors);
  });
}

/** The SceneSpec schema plus the sibling contract schemas its relative `$ref`s point to. */
export interface SceneSpecSchemas {
  readonly sceneSpec: Readonly<Record<string, unknown>>;
  readonly siblings?: SiblingSchemas;
}

/** A SceneSpec example passes when it validates against the SceneSpec schema and its primitives are valid. */
export function checkSceneSpecExample(
  index: number,
  spec: unknown,
  catalog: ReadonlyMap<string, PrimitiveDef>,
  schemas: SceneSpecSchemas,
): CheckResult {
  const id = `scene-spec#example-${String(index)}`;
  const errors = [...schemaErrors(schemas.sceneSpec, spec, "strict", schemas.siblings), ...primitiveInstanceErrors(spec, catalog)];
  const structural = checkFromErrors(id, errors);
  const engines = gradeSceneOffline(id, { spec }, {});
  return errors.length > 0 ? structural : engines;
}

function typeErrors(def: PrimitiveDef, example: Record<string, unknown>): string[] {
  return example["type"] === def.type
    ? []
    : [`example type ${JSON.stringify(example["type"])} does not match ${def.type}`];
}

function primitiveInstanceErrors(spec: unknown, catalog: ReadonlyMap<string, PrimitiveDef>): string[] {
  const parsed = PrimitiveInstancesSchema.safeParse(spec);
  if (!parsed.success) {
    return [];
  }
  const ids = parsed.data.primitives.map((instance) => instance.id);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  const duplicateErrors = duplicates.map((id) => `primitive id ${id} is used more than once`);
  return [...duplicateErrors, ...parsed.data.primitives.flatMap((instance) => instanceErrors(instance, catalog))];
}

function instanceErrors(
  instance: { readonly type: string; readonly id: string },
  catalog: ReadonlyMap<string, PrimitiveDef>,
): string[] {
  const def = catalog.get(instance.type);
  if (def === undefined) {
    return [`${instance.id}: unknown primitive type ${instance.type}`];
  }
  return schemaErrors(def.propsSchema, instance, "lenient").map((error) => `${instance.id}: ${error}`);
}
