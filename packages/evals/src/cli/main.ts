import { passesGate, toJson, toMarkdown } from "../report/index";
import type { RunReport } from "../report/types";
import { parseCommandLine, type CliOptions } from "./args";
import { runCommand } from "./commands";

/** Exit codes: 0 gate passed, 1 gate failed, 2 usage or setup error. */
export const EXIT_PASS = 0;
export const EXIT_FAIL = 1;
export const EXIT_USAGE = 2;

const USAGE = [
  "usage: evals <l0|l1|l2> [--executor fixture] [--threshold 0..1] [--format markdown|json] [--contracts dir]",
].join("\n");

/** Runs one CLI invocation and returns its exit code. `print` receives the rendered report or the error. */
export async function main(argv: readonly string[], print: (text: string) => void): Promise<number> {
  const parsed = parseCommandLine(argv);
  if (!parsed.ok) {
    print(`${parsed.error}\n${USAGE}\n`);
    return EXIT_USAGE;
  }
  try {
    const report = await runCommand(parsed.options);
    print(render(report, parsed.options));
    return passesGate(report, parsed.options.threshold) ? EXIT_PASS : EXIT_FAIL;
  } catch (error) {
    print(`evals failed: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_USAGE;
  }
}

function render(report: RunReport, options: CliOptions): string {
  return options.format === "json" ? toJson(report) : toMarkdown(report);
}
