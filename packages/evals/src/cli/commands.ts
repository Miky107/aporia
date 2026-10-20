import { join } from "node:path";
import { CONTRACTS_DIR } from "../paths";
import type { ResultSink } from "../report/sink";
import type { RunReport } from "../report/types";
import { runL0 } from "../runners/l0/run";
import { runL1 } from "../runners/l1/index";
import { runL2 } from "../runners/l2/run-l2";
import { schedulerFromEnv } from "../scheduler/config";
import type { CliOptions } from "./args";
import { buildSessionDriver, buildTaskExecutor } from "./executors";

type Env = Readonly<Record<string, string | undefined>>;

/** Runs the level named by `--level`; L1 streams results into `sink` as they complete. */
export async function runCommand(options: CliOptions, env: Env, sink: ResultSink): Promise<RunReport> {
  const contractsDir = options.contractsDir ?? CONTRACTS_DIR;
  const scheduler = schedulerFromEnv(env);
  switch (options.level) {
    case "l0":
      return runL0(contractsDir);
    case "l1":
      return runL1({
        contractsDir,
        evalsDir: join(contractsDir, "evals"),
        executor: buildTaskExecutor(options.executor, env),
        selection: { suites: options.suites, tags: options.tags, tasks: options.tasks },
        scheduler,
        sink,
      });
    case "l2":
      return runL2({
        contractsDir,
        sessionsDir: join(contractsDir, "evals", "sessions"),
        driver: buildSessionDriver(options.executor, env),
        only: options.sessions,
        scheduler,
      });
  }
}
