import { basename } from "node:path";
import type { CaseFile } from "../../cases/load";
import { checkFromErrors } from "../../report/check-result";
import type { CheckResult } from "../../report/types";

/** Case schema v2: one result per case file; an invalid file reports its schema issues as rule ids. */
export function checkCaseFiles(files: readonly CaseFile[]): CheckResult[] {
  return files.map((entry) => {
    if (entry.ok) {
      return checkFromErrors(`case-schema:${entry.evalCase.id}`, []);
    }
    const result = checkFromErrors(`case-schema:${basename(entry.file)}`, [entry.error]);
    return { ...result, ruleIds: ["case.schema"] };
  });
}
