import { join } from "node:path";
import { z } from "zod";
import { readYamlAs } from "../../contracts/yaml-io";
import type { RunReport } from "../../report/types";
import { loadPrimitiveCatalog } from "./catalog";
import { checkPrimitiveExamples, checkTemplate } from "./checks";
import { loadTemplates } from "./templates";

const SceneSpecSchema = z.record(z.string(), z.unknown());

/**
 * L0 (ADR-021): every primitive example validates against its props, and every
 * template renders to a SceneSpec that validates against the SceneSpec schema.
 * Malformed props definitions are contract findings: reported as notes, not failures.
 */
export async function runL0(contractsDir: string): Promise<RunReport> {
  const schemasDir = join(contractsDir, "schemas");
  const [catalog, templates, sceneSpec] = await Promise.all([
    loadPrimitiveCatalog(schemasDir),
    loadTemplates(join(contractsDir, "templates")),
    readYamlAs(join(schemasDir, "scene-spec.schema.yaml"), SceneSpecSchema),
  ]);
  const byType = new Map(catalog.map((def) => [def.type, def]));
  const results = [
    ...catalog.flatMap((def) => checkPrimitiveExamples(def)),
    ...templates.map((template) => checkTemplate(template, byType, sceneSpec)),
  ];
  const notes = catalog.flatMap((def) => def.propFindings);
  return { level: "l0", results, notes };
}
