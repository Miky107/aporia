import { join } from "node:path";
import { z } from "zod";
import { readYamlAs } from "../../contracts/yaml-io";
import type { RunReport } from "../../report/types";
import { readCaseFiles } from "../../cases/load";
import { deprecationNotes } from "../../cases/deprecations";
import { readSuiteFiles } from "../../suites/load";
import { loadPrimitiveCatalog } from "./catalog";
import { checkPrimitiveExamples, checkSceneSpecExample } from "./checks";
import { FIXTURES_DIR } from "../../paths";
import { checkCaseFiles } from "./case-files";
import { checkPromptsWithCodegen } from "./prompt-validation";
import { readPromptHeaders } from "./prompts";
import { checkSceneFixtures } from "./scene-fixtures";
import { readSiblingSchemas } from "./siblings";
import { checkSuites } from "./suites";

const SceneSpecSchema = z.looseObject({ examples: z.array(z.unknown()).default([]) });

/**
 * L0 (ADR-021): every primitive example validates against its props, and every
 * SceneSpec example validates against the SceneSpec schema (examples are fixtures; nothing composes from them).
 * Eval governance runs too: suites, prompt `evalSuite` links and orphan cases are checked (see suites.ts),
 * and deprecated `max`/`min` operators in cases are reported as notes.
 * Malformed props definitions are contract findings: reported as notes, not failures.
 */
export async function runL0(contractsDir: string, fixturesDir: string = FIXTURES_DIR): Promise<RunReport> {
  const schemasDir = join(contractsDir, "schemas");
  const [catalog, sceneSpec, caseFiles, suites, prompts, siblings] = await Promise.all([
    loadPrimitiveCatalog(schemasDir),
    readYamlAs(join(schemasDir, "scene-spec.schema.yaml"), SceneSpecSchema),
    readCaseFiles(join(contractsDir, "evals")),
    readSuiteFiles(contractsDir),
    readPromptHeaders(contractsDir),
    readSiblingSchemas(schemasDir),
  ]);
  const cases = caseFiles.flatMap((entry) => (entry.ok ? [entry.evalCase] : []));
  const governance = checkSuites({ suites, cases, prompts });
  const byType = new Map(catalog.map((def) => [def.type, def]));
  const results = [
    ...catalog.flatMap((def) => checkPrimitiveExamples(def)),
    ...sceneSpec.examples.map((example, index) => checkSceneSpecExample(index, example, byType, { sceneSpec, siblings })),
    ...checkCaseFiles(caseFiles),
    ...(await checkSceneFixtures(cases, fixturesDir)),
    ...checkPromptsWithCodegen(contractsDir),
    ...governance.results,
  ];
  const notes = [...catalog.flatMap((def) => def.propFindings), ...deprecationNotes(cases), ...governance.notes];
  return { level: "l0", results, notes };
}
