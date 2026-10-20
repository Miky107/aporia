import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../../paths";
import { GoldenSessionSchema, type GoldenSession } from "./session-schema";
import { checkSessionPolicies, loadPolicyIds } from "./policies";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "policies-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function sessionWith(policies: string[]): GoldenSession {
  return GoldenSessionSchema.parse({ id: "s1", policies, turns: [{ user: "hello" }] });
}

describe("loadPolicyIds", () => {
  it("reads the policy ids from the real contracts", async () => {
    const ids = await loadPolicyIds(CONTRACTS_DIR);
    expect(ids.size).toBeGreaterThan(0);
  });

  it("reads ids from a policies file", async () => {
    await writeFile(join(dir, "policies.yaml"), "policies:\n  - id: no-diagnosis\n    text: x\n  - id: hedge\n");
    expect([...(await loadPolicyIds(dir))]).toEqual(["no-diagnosis", "hedge"]);
  });
});

describe("checkSessionPolicies", () => {
  const known = new Set(["hedge", "no-diagnosis"]);

  it("passes when every named policy exists", () => {
    expect(checkSessionPolicies(sessionWith(["hedge"]), known)).toEqual({
      id: "s1#policies",
      pass: true,
      score: 1,
      details: "ok",
    });
  });

  it("passes a session that names no policies", () => {
    expect(checkSessionPolicies(sessionWith([]), known).pass).toBe(true);
  });

  it("fails and names each unknown policy", () => {
    const result = checkSessionPolicies(sessionWith(["hedge", "ghost", "phantom"]), known);
    expect(result.pass).toBe(false);
    expect(result.details).toBe("unknown policy ghost; unknown policy phantom");
  });
});
