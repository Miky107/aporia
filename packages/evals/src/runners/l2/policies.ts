import { join } from "node:path";
import { z } from "zod";
import { readYamlAs } from "../../contracts/yaml-io";
import { checkFromErrors } from "../../report/check-result";
import type { CheckResult } from "../../report/types";
import type { GoldenSession } from "./session-schema";

const PoliciesFileSchema = z.looseObject({
  policies: z.array(z.looseObject({ id: z.string().min(1) })),
});

/** Policy ids declared in `contracts/policies.yaml`. */
export async function loadPolicyIds(contractsDir: string): Promise<ReadonlySet<string>> {
  const file = await readYamlAs(join(contractsDir, "policies.yaml"), PoliciesFileSchema);
  return new Set(file.policies.map((policy) => policy.id));
}

/** A session passes when every policy it names exists in the contract. */
export function checkSessionPolicies(session: GoldenSession, known: ReadonlySet<string>): CheckResult {
  const unknown = session.policies.filter((id) => !known.has(id));
  return checkFromErrors(`${session.id}#policies`, unknown.map((id) => `unknown policy ${id}`));
}
