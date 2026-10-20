import { parseArgs } from "node:util";

export type Level = "l0" | "l1" | "l2";
export type Format = "markdown" | "json";
export type ExecutorName = "fixture" | "replay" | "runtime";

export const LEVELS: readonly Level[] = ["l0", "l1", "l2"];
export const EXECUTOR_NAMES: readonly ExecutorName[] = ["fixture", "replay", "runtime"];
const FORMATS: readonly Format[] = ["markdown", "json"];

export interface CliOptions {
  readonly level: Level;
  readonly executor: ExecutorName;
  readonly suites: readonly string[];
  readonly tags: readonly string[];
  readonly tasks: readonly string[];
  readonly sessions: readonly string[];
  /** Minimum overall pass rate; absent means "the suite gates decide" (or 1 when the level has none). */
  readonly threshold: number | undefined;
  readonly format: Format;
  readonly contractsDir: string | undefined;
  /** Directory receiving `results.jsonl`, `summary.json` and `report.md`. */
  readonly out: string | undefined;
}

export type ParseResult = { readonly ok: true; readonly options: CliOptions } | { readonly ok: false; readonly error: string };

type Values = Record<string, string | string[] | boolean | undefined>;

const OPTIONS = {
  level: { type: "string" },
  executor: { type: "string" },
  suite: { type: "string", multiple: true },
  tags: { type: "string", multiple: true },
  task: { type: "string", multiple: true },
  session: { type: "string", multiple: true },
  threshold: { type: "string" },
  format: { type: "string" },
  contracts: { type: "string" },
  out: { type: "string" },
} as const;

const asString = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

/** Repeatable and comma-separated flags both work: `--suite a --suite b` and `--suite a,b`. */
const listOf = (value: unknown): string[] =>
  (Array.isArray(value) ? (value as unknown[]) : [])
    .filter((item): item is string => typeof item === "string")
    .flatMap((item) => item.split(","))
    .map((item) => item.trim())
    .filter((item) => item !== "");

const oneOf = <T extends string>(allowed: readonly T[], value: string): value is T => (allowed as readonly string[]).includes(value);

function parseThreshold(raw: string | undefined): { readonly ok: true; readonly value: number | undefined } | { readonly ok: false } {
  if (raw === undefined) return { ok: true, value: undefined };
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? { ok: true, value } : { ok: false };
}

function parseValues(argv: readonly string[]): { readonly ok: true; readonly values: Values } | { readonly ok: false; readonly error: string } {
  try {
    const { values } = parseArgs({ args: [...argv], allowPositionals: false, strict: true, options: OPTIONS });
    return { ok: true, values };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function checkCombination(options: CliOptions): string | undefined {
  if (options.level === "l0" && options.executor !== "fixture") return "--executor does not apply to l0";
  if (options.level === "l2" && options.suites.length + options.tags.length + options.tasks.length > 0) {
    return "l2 selects sessions with --session; --suite, --tags and --task apply to l0/l1";
  }
  if (options.level !== "l2" && options.sessions.length > 0) return "--session applies to l2 only";
  return undefined;
}

/** `pnpm run eval -- --level l1` forwards a bare `--`; it is not an option. */
const withoutSeparator = (argv: readonly string[]): readonly string[] => (argv[0] === "--" ? argv.slice(1) : argv);

function parseChoices(values: Values): { readonly ok: true; readonly level: Level; readonly executor: ExecutorName; readonly format: Format } | { readonly ok: false; readonly error: string } {
  const level = asString(values["level"]);
  if (level === undefined || !oneOf(LEVELS, level)) return { ok: false, error: `--level must be one of: ${LEVELS.join(", ")} (got ${level ?? "none"})` };
  const executor = asString(values["executor"]) ?? "fixture";
  if (!oneOf(EXECUTOR_NAMES, executor)) return { ok: false, error: `--executor must be one of: ${EXECUTOR_NAMES.join(", ")} (got ${executor})` };
  const format = asString(values["format"]) ?? "markdown";
  if (!oneOf(FORMATS, format)) return { ok: false, error: `--format must be markdown or json, got ${format}` };
  return { ok: true, level, executor, format };
}

/** Parses `--level l0|l1|l2 [--executor fixture|replay|runtime] [--suite id] [--tags t] [--task id] [--session id] [--threshold n] [--format markdown|json] [--contracts dir] [--out dir]`. */
export function parseCommandLine(argv: readonly string[]): ParseResult {
  const parsed = parseValues(withoutSeparator(argv));
  if (!parsed.ok) return parsed;
  const { values } = parsed;
  const choices = parseChoices(values);
  if (!choices.ok) return choices;
  const threshold = parseThreshold(asString(values["threshold"]));
  if (!threshold.ok) return { ok: false, error: `--threshold must be a number between 0 and 1, got ${asString(values["threshold"]) ?? ""}` };
  const options: CliOptions = {
    level: choices.level,
    executor: choices.executor,
    suites: listOf(values["suite"]),
    tags: listOf(values["tags"]),
    tasks: listOf(values["task"]),
    sessions: listOf(values["session"]),
    threshold: threshold.value,
    format: choices.format,
    contractsDir: asString(values["contracts"]),
    out: asString(values["out"]),
  };
  const conflict = checkCombination(options);
  return conflict === undefined ? { ok: true, options } : { ok: false, error: conflict };
}
