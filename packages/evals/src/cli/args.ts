import { parseArgs } from "node:util";

export type Command = "l0" | "l1" | "l2";
export type Format = "markdown" | "json";

export const EXECUTOR_NAMES = ["fixture"] as const;

export interface CliOptions {
  readonly command: Command;
  readonly executor: string | undefined;
  readonly threshold: number;
  readonly format: Format;
  readonly contractsDir: string | undefined;
}

export type ParseResult = { readonly ok: true; readonly options: CliOptions } | { readonly ok: false; readonly error: string };

const COMMANDS: ReadonlySet<string> = new Set<Command>(["l0", "l1", "l2"]);
const FORMATS: ReadonlySet<string> = new Set<Format>(["markdown", "json"]);

/** Parses `evals <command> [--executor x] [--threshold n] [--format markdown|json] [--contracts dir]`. */
export function parseCommandLine(argv: readonly string[]): ParseResult {
  const parsed = safeParseArgs(argv);
  if (!parsed.ok) {
    return parsed;
  }
  const { values, positionals } = parsed.value;
  const command = positionals[0];
  if (command === undefined || !COMMANDS.has(command)) {
    return { ok: false, error: `unknown or missing command: ${command ?? "(none)"}` };
  }
  return validateOptions({
    command: command as Command,
    executor: asString(values.executor),
    threshold: asString(values.threshold),
    format: asString(values.format),
    contractsDir: asString(values.contracts),
  });
}

function safeParseArgs(argv: readonly string[]): { ok: true; value: ReturnType<typeof parseArgs> } | { ok: false; error: string } {
  try {
    const value = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        executor: { type: "string" },
        threshold: { type: "string" },
        format: { type: "string" },
        contracts: { type: "string" },
      },
    });
    return { ok: true, value };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function validateOptions(raw: {
  readonly command: Command;
  readonly executor: string | undefined;
  readonly threshold: string | undefined;
  readonly format: string | undefined;
  readonly contractsDir: string | undefined;
}): ParseResult {
  const format = raw.format ?? "markdown";
  if (!FORMATS.has(format)) {
    return { ok: false, error: `--format must be markdown or json, got ${format}` };
  }
  const threshold = parseThreshold(raw.threshold);
  if (threshold === undefined) {
    return { ok: false, error: `--threshold must be a number between 0 and 1, got ${raw.threshold ?? ""}` };
  }
  return checkCommandFlags({
    command: raw.command,
    executor: raw.executor,
    threshold: threshold.value,
    thresholdGiven: raw.threshold !== undefined,
    format: format as Format,
    contractsDir: raw.contractsDir,
  });
}

function checkCommandFlags(input: {
  readonly command: Command;
  readonly executor: string | undefined;
  readonly threshold: number;
  readonly thresholdGiven: boolean;
  readonly format: Format;
  readonly contractsDir: string | undefined;
}): ParseResult {
  if (input.command === "l1" && (input.executor === undefined || !isExecutorName(input.executor))) {
    return { ok: false, error: `l1 requires --executor, one of: ${EXECUTOR_NAMES.join(", ")}` };
  }
  if (input.command !== "l1" && (input.executor !== undefined || input.thresholdGiven)) {
    return { ok: false, error: "--executor and --threshold apply to l1 only" };
  }
  return {
    ok: true,
    options: {
      command: input.command,
      executor: input.executor,
      threshold: input.threshold,
      format: input.format,
      contractsDir: input.contractsDir,
    },
  };
}

function parseThreshold(raw: string | undefined): { readonly value: number } | undefined {
  if (raw === undefined) {
    return { value: 1 };
  }
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? { value } : undefined;
}

function isExecutorName(name: string): boolean {
  return (EXECUTOR_NAMES as readonly string[]).includes(name);
}

/** `parseArgs` types every value as a wide union; flags declared as strings are always strings or absent. */
function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
