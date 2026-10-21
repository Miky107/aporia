import { parseArgs } from "node:util";

export const PROFILES = ["scripted", "local"] as const;
export type SimulateProfile = (typeof PROFILES)[number];

export interface SimulateOptions {
  readonly personas: number;
  readonly turns: number;
  readonly seed: number;
  readonly profile: SimulateProfile;
  readonly goals: string | undefined;
  readonly out: string | undefined;
}

export type SimulateParse =
  | { readonly ok: true; readonly options: SimulateOptions }
  | { readonly ok: false; readonly error: string };

export const SIMULATE_USAGE =
  "usage: pnpm --filter @aporia/evals simulate --personas N --turns M [--seed S] [--profile scripted|local] [--goals file] [--out dir]";

const OPTIONS = {
  personas: { type: "string" },
  turns: { type: "string" },
  seed: { type: "string" },
  profile: { type: "string" },
  goals: { type: "string" },
  out: { type: "string" },
} as const;

/** Reads a whole number from a flag; records a problem instead of throwing so every bad flag is reported at once. */
function numberOf(
  {
    flag,
    raw,
    min,
    fallback,
  }: {
    readonly flag: string;
    readonly raw: string | undefined;
    readonly min: number;
    readonly fallback?: number;
  },
  problems: string[],
): number {
  if (raw === undefined) {
    if (fallback === undefined) problems.push(`${flag} is required`);
    return fallback ?? 0;
  }
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < min) {
    problems.push(`${flag} must be a whole number of at least ${String(min)}`);
    return 0;
  }
  return value;
}

/** Parses the `simulate` flags. A leading `--` (from `pnpm ... simulate -- --personas 2`) is ignored. */
export function parseSimulateArgs(argv: readonly string[]): SimulateParse {
  let values: Partial<Record<keyof typeof OPTIONS, string | undefined>>;
  try {
    values = parseArgs({
      args: argv[0] === "--" ? argv.slice(1) : [...argv],
      options: OPTIONS,
      strict: true,
      allowPositionals: false,
    }).values;
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  const problems: string[] = [];
  const personas = numberOf({ flag: "--personas", raw: values.personas, min: 1 }, problems);
  const turns = numberOf({ flag: "--turns", raw: values.turns, min: 1 }, problems);
  const seed = numberOf({ flag: "--seed", raw: values.seed, min: 0, fallback: 1 }, problems);
  const profile = values.profile ?? "scripted";
  if (!(PROFILES as readonly string[]).includes(profile))
    problems.push(`--profile must be one of ${PROFILES.join(", ")}`);
  if (problems.length > 0) return { ok: false, error: problems.join("; ") };
  return {
    ok: true,
    options: {
      personas,
      turns,
      seed,
      profile: profile as SimulateProfile,
      goals: values.goals,
      out: values.out,
    },
  };
}
