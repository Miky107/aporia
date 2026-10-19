import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../../paths";
import type { SessionDriver } from "./session-driver";
import type { GoldenSession } from "./session-schema";
import { runL2 } from "./run-l2";

const SESSION_YAML = [
  "id: hedge-voice",
  "policies: [hedge]",
  "turns:",
  "  - user: creo que sube",
  "    expect: { intent: prediction }",
  "    graders: [field-match]",
  "  - user: y si duplico n",
  "",
].join("\n");

function fakeDriver(execute: (session: GoldenSession) => Promise<readonly unknown[]>): SessionDriver {
  return { name: "fake", runSession: execute };
}

let dir: string;
let contractsDir: string;
let sessionsDir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "l2-"));
  contractsDir = join(dir, "contracts");
  sessionsDir = join(contractsDir, "evals", "sessions");
  await mkdir(sessionsDir, { recursive: true });
  await writeFile(join(contractsDir, "policies.yaml"), "policies:\n  - id: hedge\n");
  await writeFile(join(sessionsDir, "hedge.yaml"), SESSION_YAML);
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("runL2 without a driver", () => {
  it("loads and policy-checks sessions but plays none", async () => {
    const report = await runL2({ contractsDir, sessionsDir });
    expect(report.level).toBe("l2");
    expect(report.results).toEqual([{ id: "hedge-voice#policies", pass: true, score: 1, details: "ok" }]);
    expect(report.notes).toEqual(["no SessionDriver configured: 1 golden sessions found, 0 played"]);
  });

  it("fails a session that names an unknown policy", async () => {
    await writeFile(join(sessionsDir, "hedge.yaml"), SESSION_YAML.replace("[hedge]", "[ghost]"));
    const report = await runL2({ contractsDir, sessionsDir });
    expect(report.results[0]?.pass).toBe(false);
  });

  it("reports zero sessions when the folder does not exist", async () => {
    const report = await runL2({ contractsDir, sessionsDir: join(dir, "absent") });
    expect(report.results).toEqual([]);
    expect(report.notes).toEqual(["no SessionDriver configured: 0 golden sessions found, 0 played"]);
  });

  it("runs against the real contracts folder without error", async () => {
    const report = await runL2({ contractsDir: CONTRACTS_DIR, sessionsDir: join(CONTRACTS_DIR, "evals", "sessions") });
    expect(report.level).toBe("l2");
  });
});

describe("runL2 with a driver", () => {
  it("grades every turn of every played session", async () => {
    const driver = fakeDriver(() => Promise.resolve([{ intent: "prediction" }, {}]));
    const report = await runL2({ contractsDir, sessionsDir, driver });
    expect(report.results.map((result) => result.id)).toEqual([
      "hedge-voice#policies",
      "hedge-voice#turn-1",
      "hedge-voice#turn-2",
    ]);
    expect(report.results[1]?.pass).toBe(true);
    expect(report.notes).toEqual(["driver: fake", "1 golden sessions played"]);
  });

  it("fails the turn whose output does not match", async () => {
    const driver = fakeDriver(() => Promise.resolve([{ intent: "question" }, {}]));
    const report = await runL2({ contractsDir, sessionsDir, driver });
    expect(report.results[1]?.pass).toBe(false);
  });

  it("fails the session when the driver returns the wrong number of outputs", async () => {
    const driver = fakeDriver(() => Promise.resolve([{ intent: "prediction" }]));
    const report = await runL2({ contractsDir, sessionsDir, driver });
    expect(report.results.at(-1)).toEqual({
      id: "hedge-voice",
      pass: false,
      score: 0,
      details: "driver returned 1 outputs for 2 turns",
    });
  });

  it("turns a driver error into a failing check", async () => {
    const driver = fakeDriver(() => Promise.reject(new Error("socket closed")));
    const report = await runL2({ contractsDir, sessionsDir, driver });
    expect(report.results.at(-1)?.details).toBe("driver failed: socket closed");
  });
});
