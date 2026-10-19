import { join } from "node:path";
import { CONTRACTS_DIR, FIXTURES_DIR } from "../paths";
import type { RunReport } from "../report/types";
import { runL0 } from "../runners/l0/run";
import { createFixtureExecutor, runL1 } from "../runners/l1/index";
import type { TaskExecutor } from "../runners/l1/task-executor";
import { runL2 } from "../runners/l2/run-l2";
import type { CliOptions } from "./args";

const EXECUTOR_FACTORIES: Readonly<Record<string, () => TaskExecutor>> = {
  fixture: () => createFixtureExecutor(FIXTURES_DIR),
};

/** Runs the level named by the command, with contract paths taken from `--contracts` or the repo default. */
export async function runCommand(options: CliOptions): Promise<RunReport> {
  const contractsDir = options.contractsDir ?? CONTRACTS_DIR;
  switch (options.command) {
    case "l0":
      return runL0(contractsDir);
    case "l1":
      return runL1({ contractsDir, evalsDir: join(contractsDir, "evals"), executor: buildExecutor(options.executor) });
    case "l2":
      return runL2({ contractsDir, sessionsDir: join(contractsDir, "evals", "sessions") });
  }
}

function buildExecutor(name: string | undefined): TaskExecutor {
  const factory = name === undefined ? undefined : EXECUTOR_FACTORIES[name];
  if (factory === undefined) {
    throw new Error(`unknown executor ${name ?? "(none)"}`);
  }
  return factory();
}
