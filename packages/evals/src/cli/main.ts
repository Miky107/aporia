import { passesGate, toJson, toMarkdown } from "../report/index";
import type { RunReport } from "../report/types";
import { simulateCommand } from "../simulator/run";
import { parseCommandLine, type CliOptions } from "./args";
import { runCommand } from "./commands";
import { createRunOutput } from "./output";

/** Exit codes: 0 gate passed, 1 gate failed, 2 usage or setup error. */
export const EXIT_PASS = 0;
export const EXIT_FAIL = 1;
export const EXIT_USAGE = 2;

const USAGE =
  "usage: eval --level <l0|l1|l2> [--executor fixture|replay|runtime] [--suite id[,id]] [--tags t[,t]] [--task id] [--session id] [--threshold 0..1] [--format markdown|json] [--contracts dir] [--out dir]\n" +
  "       eval simulate --personas N --turns M [--seed S] [--profile scripted|local] [--goals file] [--out dir]";

type Env = Readonly<Record<string, string | undefined>>;

/** A level with suite gates is decided by them; without gates the overall pass rate must reach the threshold (default 1). */
function passes(report: RunReport, options: CliOptions): boolean {
  const fallback = report.gates === undefined ? 1 : 0;
  return passesGate(report, options.threshold ?? fallback);
}

const render = (report: RunReport, options: CliOptions): string =>
  options.format === "json" ? toJson(report) : toMarkdown(report);

/** Runs one CLI invocation and returns its exit code. `print` receives the rendered report or the error. */
export async function main(
  argv: readonly string[],
  print: (text: string) => void,
  env: Env = process.env,
): Promise<number> {
  if (argv[0] === "simulate") return simulateCommand(argv.slice(1), print, env);
  const parsed = parseCommandLine(argv);
  if (!parsed.ok) {
    print(`${parsed.error}\n${USAGE}\n`);
    return EXIT_USAGE;
  }
  const { options } = parsed;
  const output = createRunOutput(options.out, options.level);
  try {
    const report = await runCommand(options, env, output.sink);
    await output.finish(report);
    print(render(report, options));
    return passes(report, options) ? EXIT_PASS : EXIT_FAIL;
  } catch (error) {
    print(`evals failed: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_USAGE;
  }
}
