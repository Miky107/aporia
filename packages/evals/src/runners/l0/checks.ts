import { z } from "zod";
import { checkFromErrors } from "../../report/check-result";
import type { CheckResult } from "../../report/types";
import { schemaErrors } from "../../validation/json-schema";
import { type PrimitiveDef } from "./catalog";
import { fillHoles, missingHoles } from "./holes";
import { type TemplateDef } from "./templates";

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

/** A template passes when every hole has a value, the filled spec validates against SceneSpec, and its primitives are valid. */
export function checkTemplate(
  template: TemplateDef,
  catalog: ReadonlyMap<string, PrimitiveDef>,
  sceneSpecSchema: Readonly<Record<string, unknown>>,
): CheckResult {
  const id = `template:${template.id}`;
  const missing = missingHoles(template.spec, template.holes).map((name) => `no value for hole {{${name}}}`);
  if (missing.length > 0) {
    return checkFromErrors(id, missing);
  }
  const spec = fillHoles(template.spec, template.holes);
  const errors = [...schemaErrors(sceneSpecSchema, spec), ...primitiveInstanceErrors(spec, catalog)];
  return checkFromErrors(id, errors);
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
