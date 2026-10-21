import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CONTRACTS_DIR, PACKAGE_DIR } from "../paths";
import { createJsonlSink, passesGate, toJson, toMarkdown, type ResultSink } from "../report/index";
import type { CheckResult, RunReport } from "../report/types";
import { parseSimulateArgs, SIMULATE_USAGE, type SimulateOptions } from "./args";
import { gradeRun } from "./graders";
import { loadGoals, goalFor, type Goal } from "./goals";
import { localEnv, scriptedEnv, type SimEnv } from "./harness";
import { personasOf, type Persona } from "./persona";
import { errorCheck, personaCheck, simulationReport } from "./report";
import { runSession } from "./session";

const EXIT_PASS = 0;
const EXIT_FAIL = 1;
const EXIT_USAGE = 2;

/** The parametric input the default run reads; `--goals <file>` replaces it. */
export const DEFAULT_GOALS = join(CONTRACTS_DIR, "evals", "simulator", "goals.yaml");

export interface SimulatePlan {
  readonly personas: number;
  readonly turns: number;
  readonly seed: number;
  readonly goals: readonly Goal[];
  readonly goalsSource: string;
  readonly profile: SimulateOptions["profile"];
}

type Env = Readonly<Record<string, string | undefined>>;

function notesOf(plan: SimulatePlan): string[] {
  const goals =
    plan.goals.length === 0 ? "placeholder goal per persona" : `${String(plan.goals.length)} goals`;
  return [
    `seed ${String(plan.seed)}, profile ${plan.profile}`,
    `${String(plan.personas)} personas, ${String(plan.turns)} turns each`,
    `goals from ${plan.goalsSource} (${goals})`,
  ];
}

async function simulatePersona({
  persona,
  plan,
  env,
}: {
  readonly persona: Persona;
  readonly plan: SimulatePlan;
  readonly env: SimEnv;
}): Promise<CheckResult> {
  try {
    const goal = goalFor({ goals: plan.goals, persona });
    const run = await runSession({ persona, goal, turns: plan.turns, env });
    return personaCheck({ run, grades: gradeRun({ run, maxTurns: plan.turns }) });
  } catch (error) {
    return errorCheck({ persona, error });
  }
}

/** Runs the personas one after another, streaming each result to the sink as it completes. */
export async function runSimulation({
  plan,
  env,
  sink,
}: {
  readonly plan: SimulatePlan;
  readonly env: SimEnv;
  readonly sink: ResultSink;
}): Promise<RunReport> {
  const results: CheckResult[] = [];
  for (const persona of personasOf({ count: plan.personas, seed: plan.seed })) {
    const result = await simulatePersona({ persona, plan, env });
    results.push(result);
    await sink.write(result);
  }
  return simulationReport({ results, notes: notesOf(plan) });
}

async function planOf(options: SimulateOptions): Promise<SimulatePlan> {
  const goalsSource = options.goals ?? DEFAULT_GOALS;
  return {
    personas: options.personas,
    turns: options.turns,
    seed: options.seed,
    goals: await loadGoals(goalsSource),
    goalsSource,
    profile: options.profile,
  };
}

/** The default output directory: `reports/simulate/<timestamp>` under the package. */
export function defaultOutDir(now: Date): string {
  return join(PACKAGE_DIR, "reports", "simulate", now.toISOString().replace(/[:.]/g, "-"));
}

async function writeReports(out: string, report: RunReport): Promise<void> {
  await mkdir(out, { recursive: true });
  await Promise.all([
    writeFile(join(out, "report.json"), toJson(report), "utf8"),
    writeFile(join(out, "summary.md"), toMarkdown(report), "utf8"),
  ]);
}

/** The `simulate` subcommand. Returns the exit code: 0 every persona passed, 1 any failed, 2 usage or setup error. */
export async function simulateCommand(
  argv: readonly string[],
  print: (text: string) => void,
  env: Env,
): Promise<number> {
  const parsed = parseSimulateArgs(argv);
  if (!parsed.ok) {
    print(`${parsed.error}\n${SIMULATE_USAGE}\n`);
    return EXIT_USAGE;
  }
  const { options } = parsed;
  if (options.profile === "local" && env.APORIA_PROFILE !== "local") {
    print("the local profile calls real models: set APORIA_PROFILE=local to run it\n");
    return EXIT_USAGE;
  }
  try {
    const plan = await planOf(options);
    const out = options.out ?? defaultOutDir(new Date());
    const sink = createJsonlSink(join(out, "results.jsonl"));
    const simEnv = options.profile === "local" ? localEnv(env) : scriptedEnv();
    const report = await runSimulation({ plan, env: simEnv, sink });
    await sink.close();
    await writeReports(out, report);
    print(`${toMarkdown(report)}\nwrote ${out}\n`);
    return passesGate(report, 1) ? EXIT_PASS : EXIT_FAIL;
  } catch (error) {
    print(`simulate failed: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_USAGE;
  }
}
