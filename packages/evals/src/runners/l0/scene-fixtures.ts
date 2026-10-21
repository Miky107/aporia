import { readFile } from "node:fs/promises";
import type { EvalCase } from "../../cases/schema";
import { gradeSceneChecks } from "../../graders/scene/scene-checks";
import { gradeSceneDisplay } from "../../graders/scene/scene-display";
import { gradeSceneValid } from "../../graders/scene/scene-valid";
import type { GradeContext, GradeResult } from "../../graders/types";
import type { CheckResult } from "../../report/types";
import { caseSnapshotPath } from "../l1/snapshot-path";

const SCENE_TASK = "compose.scene";

type Graded = readonly [string, GradeResult];

async function readFixture(root: string, caseId: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(caseSnapshotPath(root, caseId), "utf8")) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Both core engines on one scene: `validateScene` (composition rules) and `runChecks` (model checks). A case that lists
 * `scene-display` among its graders also goes through the display gate, which renders and sweeps the figure.
 */
export function gradeSceneOffline(
  id: string,
  scene: unknown,
  context: GradeContext,
  graders: readonly string[] = [],
): CheckResult {
  const graded: readonly Graded[] = [
    ["scene-valid", gradeSceneValid(undefined, scene, context)],
    ["scene-checks", gradeSceneChecks(undefined, scene, context)],
    ...(graders.includes("scene-display")
      ? [["scene-display", gradeSceneDisplay(undefined, scene, context)] satisfies Graded]
      : []),
  ];
  const failed = graded.filter(([, result]) => !result.pass);
  return {
    id,
    pass: failed.length === 0,
    score: (graded.length - failed.length) / graded.length,
    details:
      failed.length === 0
        ? "ok"
        : failed.map(([name, result]) => `${name}: ${result.details}`).join("; "),
    graders: graded.map(([name, result]) => ({
      id: name,
      pass: result.pass,
      score: result.score,
      ...(result.ruleIds === undefined ? {} : { ruleIds: result.ruleIds }),
    })),
    ruleIds: [...new Set(graded.flatMap(([, result]) => result.ruleIds ?? []))],
  };
}

/** Every compose.scene fixture goes through validateScene and runChecks; a case without a fixture is skipped (L1 reports it). */
export async function checkSceneFixtures(
  cases: readonly EvalCase[],
  fixturesDir: string,
): Promise<CheckResult[]> {
  const scenes = cases.filter((evalCase) => evalCase.task === SCENE_TASK);
  const results = await Promise.all(
    scenes.map(async (evalCase) => {
      const fixture = await readFixture(fixturesDir, evalCase.id);
      return fixture === undefined
        ? undefined
        : gradeSceneOffline(
            `scene-fixture:${evalCase.id}`,
            fixture,
            {
              ...(evalCase.oracle === undefined ? {} : { oracle: evalCase.oracle }),
              input: evalCase.input,
            },
            evalCase.graders,
          );
    }),
  );
  return results.filter((result): result is CheckResult => result !== undefined);
}
